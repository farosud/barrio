-- Ticket 010: enqueue_due_reminders(), the one function `pnpm job:reminders`
-- calls. In-app first (AGENTS.md/the ticket: notifications are in-app
-- records, produced by a local job) - every row lands in `notifications`;
-- a separate, optional step (lib/notifications/mailer.ts) reads rows with
-- emailed_at is null afterwards and may send over local SMTP.
--
-- Idempotent by construction: each insert's dedupe_key is unique per
-- (rsvp, reminder kind) (the 20261213070001 partial unique index), so
-- running this twice - or a hundred times - for the same `p_now` only ever
-- inserts each reminder once; `on conflict (dedupe_key) do nothing` makes a
-- repeat run a no-op instead of an error. `p_now` is a parameter rather
-- than a bare `now()` call so tests (pgTAP and the job's own integration
-- test) can pass a fixed instant instead of racing the real clock.
--
-- Waitlisted (and maybe/not_going/cancelled) RSVPs never match
-- `r.status = 'going'` in any of the three queries below, so they get no
-- reminder and no feedback request - ticket 010's "waitlisted RSVPs do not
-- get reminders".
--
-- Security definer, but deliberately NOT granted to authenticated/anon:
-- this iterates every member's RSVPs, which a member calling it directly
-- could use to spam notifications for other people's RSVPs. Only
-- `pnpm job:reminders` (the service role key) is meant to call it - see
-- AGENTS.md ("the service role is only for seeds, migrations and
-- background jobs").
create function public.enqueue_due_reminders(p_now timestamptz default now())
returns table (kind text, inserted_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  c24 integer;
  c2 integer;
  cfeedback integer;
begin
  insert into public.notifications (user_id, type, payload, dedupe_key)
  select r.user_id, 'reminder_24h',
         jsonb_build_object('event_id', e.id, 'rsvp_id', r.id, 'start_at', e.start_at),
         'reminder_24h:' || r.id
  from public.rsvps r
  join public.events e on e.id = r.event_id
  where r.status = 'going'
    and e.status = 'published'
    and e.start_at > p_now
    and e.start_at <= p_now + interval '24 hours'
  on conflict (dedupe_key) do nothing;
  get diagnostics c24 = row_count;

  insert into public.notifications (user_id, type, payload, dedupe_key)
  select r.user_id, 'reminder_2h',
         jsonb_build_object('event_id', e.id, 'rsvp_id', r.id, 'start_at', e.start_at),
         'reminder_2h:' || r.id
  from public.rsvps r
  join public.events e on e.id = r.event_id
  where r.status = 'going'
    and e.status = 'published'
    and e.start_at > p_now
    and e.start_at <= p_now + interval '2 hours'
  on conflict (dedupe_key) do nothing;
  get diagnostics c2 = row_count;

  -- Reuses ticket 009's event_effective_end_at() rather than re-deriving
  -- "when did this plan end" a second time - fires the moment the
  -- feedback window opens, not 48h later when it closes.
  insert into public.notifications (user_id, type, payload, dedupe_key)
  select r.user_id, 'feedback_request',
         jsonb_build_object('event_id', e.id, 'rsvp_id', r.id),
         'feedback_request:' || r.id
  from public.rsvps r
  join public.events e on e.id = r.event_id
  where r.status = 'going'
    and e.status = 'published'
    and public.event_effective_end_at(e.id) <= p_now
  on conflict (dedupe_key) do nothing;
  get diagnostics cfeedback = row_count;

  return query
    select 'reminder_24h', c24
    union all
    select 'reminder_2h', c2
    union all
    select 'feedback_request', cfeedback;
end;
$$;

revoke execute on function public.enqueue_due_reminders(timestamptz) from public;
grant execute on function public.enqueue_due_reminders(timestamptz) to service_role;

-- The unsubscribe link in every email: no session, so the secret the
-- Next.js route read from UNSUBSCRIBE_TOKEN_SECRET (env, never committed -
-- see .env.example) travels as a plain call argument instead of living in
-- Postgres - it is never written to disk or stored anywhere by this
-- function, only hashed-and-compared in memory for the duration of the
-- call. Re-verifies the HMAC itself rather than trusting the route handler,
-- since this is also reachable directly over PostgREST by anyone who
-- already has a valid (user_id, type, token) triple - which requires the
-- secret anyway, so there's nothing extra to gain by calling it directly.
create function public.unsubscribe_via_token(p_user_id uuid, p_type text, p_secret text, p_token text)
returns boolean
language plpgsql
security definer
-- pgcrypto's hmac()/digest() live in `extensions`, not `public` (confirmed
-- via pg_proc - this project's local stack installs pgcrypto there), so
-- this function's own search_path needs it too, unlike every other
-- security definer function in this repo (which only ever calls plain
-- public.* functions or built-ins like gen_random_uuid()).
set search_path = public, extensions
as $$
declare
  expected text;
begin
  if p_type not in ('reminder', 'rsvp_confirmation', 'event_changed', 'event_cancelled', 'feedback_request') then
    raise exception 'unknown notification preference type';
  end if;

  -- pgcrypto's hmac() only has a bytea/bytea overload, not a text one (unlike digest()) - explicit casts needed.
  expected := encode(hmac((p_user_id::text || ':' || p_type)::bytea, p_secret::bytea, 'sha256'::text), 'hex');
  if expected is distinct from p_token then
    return false;
  end if;

  insert into public.notification_preferences (user_id, type, email_enabled, updated_at)
  values (p_user_id, p_type, false, now())
  on conflict (user_id, type) do update set email_enabled = false, updated_at = now();

  return true;
end;
$$;

revoke execute on function public.unsubscribe_via_token(uuid, text, text, text) from public;
grant execute on function public.unsubscribe_via_token(uuid, text, text, text) to anon, authenticated;

-- The optional email step (lib/notifications/job.ts, only when
-- EMAIL_TO_LOCAL_MAILPIT=true) needs the recipient's address, which lives
-- in auth.users, not public.users - not exposed over PostgREST at all, so
-- this is the one place that reads it, joined with just enough event
-- context to write the email. service_role only, same reasoning as
-- enqueue_due_reminders: this reads across every member, never scoped to
-- a single caller.
create function public.get_pending_notification_emails()
returns table (
  notification_id uuid,
  user_id uuid,
  email text,
  type text,
  event_title text,
  start_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    n.id,
    n.user_id,
    u.email,
    n.type,
    e.title,
    coalesce((n.payload ->> 'start_at')::timestamptz, e.start_at)
  from public.notifications n
  join auth.users u on u.id = n.user_id
  left join public.events e on e.id = (n.payload ->> 'event_id')::uuid
  where n.emailed_at is null
  order by n.created_at asc;
$$;

revoke execute on function public.get_pending_notification_emails() from public;
grant execute on function public.get_pending_notification_emails() to service_role;
