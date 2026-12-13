-- Ticket 024: the push delivery ledger and the job's three functions.
--
-- "A push is sent at most once per notice" is guaranteed here, not in the
-- job: one row per (notice, device) in notification_push_deliveries, and
-- claim_push_delivery() is the only way to get one. The job must claim a
-- pair BEFORE it sends; the claim is an insert against the primary key, so
-- of two runs at the same time exactly one gets the row and sends.
--
--   claimed  the job took it and is sending (or died while sending - a
--            claimed row is never sent again: at most once wins over at
--            least once, the notice is still in the inbox)
--   sent     the push service accepted it
--   retry    the push service said 429 or 5xx, or could not be reached;
--            a later run may claim it again, up to
--            push_delivery_max_attempts() claims in total
--   failed   any other error, or the attempts ran out
--
-- A 404/410 ("this subscription is gone") deletes the subscription, and
-- its ledger rows go with it (on delete cascade).
--
-- Everything here is service role only (the job). No policy on the ledger
-- for anyone: a member has no use for it, and it must not tell an organizer
-- who has push on.
--
-- Nothing existing is re-created. This reads, without changing them:
-- notification_preference_type() (021), can_read_event_announcement() (025),
-- is_member_of(), has_block_between(), manages_event().

create table if not exists public.notification_push_deliveries (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  status text not null default 'claimed',
  attempts integer not null default 1,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (notification_id, subscription_id),
  constraint notification_push_deliveries_status_check
    check (status in ('claimed', 'sent', 'retry', 'failed'))
);

create index if not exists notification_push_deliveries_subscription_idx
  on public.notification_push_deliveries (subscription_id);

alter table public.notification_push_deliveries enable row level security;
revoke all on table public.notification_push_deliveries from anon, authenticated;

-- How many times one (notice, device) pair may be claimed in total.
create or replace function public.push_delivery_max_attempts()
returns integer
language sql
immutable
as $$
  select 3;
$$;

-- payload ->> key as a uuid, or null when it is missing or not a uuid
-- (payload is written by trusted producers, but a bad cast here would take
-- the whole job down, so it is checked instead of trusted).
create or replace function public.push_payload_uuid(p_payload jsonb, p_key text)
returns uuid
language sql
immutable
as $$
  select case
    when p_payload ->> p_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (p_payload ->> p_key)::uuid
    else null
  end;
$$;

-- Whether p_user_id can read the event right now. The job runs as the
-- service role (no row level security), so this repeats the events select
-- policy ("events read within community, status, scout and rsvp aware",
-- ticket 013) for one member. It decides whether a push may name the plan
-- and link to it - the same way the inbox shows no link for an event the
-- member's own read does not return. If that policy changes, change this.
create or replace function public.push_can_read_event(p_event_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and public.is_member_of(e.community_id, p_user_id)
      and not public.has_block_between(e.host_id, p_user_id)
      and (
        e.host_id = p_user_id
        or public.manages_event(e.id, p_user_id)
        or exists (select 1 from public.rsvps r where r.event_id = e.id and r.user_id = p_user_id)
        or (
          e.status = 'published'
          and (
            e.audience = 'everyone'
            or exists (
              select 1 from public.event_invites ei
              where ei.event_id = e.id
                and ei.user_id = p_user_id
                and ei.status = 'visible'
            )
          )
        )
      )
  );
$$;

-- What the job still has to push: one row per (notice, device).
--   - the notice is unread and at most 24 hours old (an old notice is not
--     worth a buzz, and this is also what stops a 'retry' from living on),
--   - the member has a subscription that has not expired,
--   - the kind is on both in the app and for push (a missing preference
--     row means on),
--   - the inbox would show it: same scout_invite rule as
--     get_inbox_notifications() (the invite is 'visible'), and an
--     announcement only while the member can still read its text
--     (can_read_event_announcement(): no block with the author or the
--     host, still going or maybe, still a member),
--   - no ledger row yet, or one waiting for a retry with attempts left.
-- The event columns are null when the member cannot read the event; the
-- job then writes generic copy and links to /avisos.
-- p_now is injectable for tests, like enqueue_due_reminders(p_now).
create or replace function public.get_pending_push_deliveries(
  p_limit integer default 200,
  p_now timestamptz default now()
)
returns table (
  notification_id uuid,
  subscription_id uuid,
  user_id uuid,
  type text,
  payload jsonb,
  endpoint text,
  p256dh text,
  auth text,
  event_id uuid,
  event_title text,
  event_status text,
  community_slug text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    n.id,
    s.id,
    n.user_id,
    n.type,
    n.payload,
    s.endpoint,
    s.p256dh,
    s.auth,
    e.id,
    e.title,
    e.status::text,
    c.slug
  from public.notifications n
  join public.push_subscriptions s on s.user_id = n.user_id
  left join public.notification_push_deliveries d
    on d.notification_id = n.id and d.subscription_id = s.id
  left join public.events e
    on e.id = public.push_payload_uuid(n.payload, 'event_id')
   and public.push_can_read_event(e.id, n.user_id)
  left join public.communities c on c.id = e.community_id
  where n.read_at is null
    and n.created_at > p_now - interval '24 hours'
    and (s.expires_at is null or s.expires_at > p_now)
    and (
      d.notification_id is null
      or (d.status = 'retry' and d.attempts < public.push_delivery_max_attempts())
    )
    and not exists (
      select 1
      from public.notification_preferences p
      where p.user_id = n.user_id
        and p.type = public.notification_preference_type(n.type)
        and (p.in_app_enabled = false or p.push_enabled = false)
    )
    and (
      n.type <> 'scout_invite'
      or exists (
        select 1
        from public.event_invites i
        where i.user_id = n.user_id
          and i.event_id::text = n.payload ->> 'event_id'
          and i.status = 'visible'
      )
    )
    and (
      n.type <> 'announcement'
      or exists (
        select 1
        from public.event_announcements a
        where a.id = public.push_payload_uuid(n.payload, 'announcement_id')
          and public.can_read_event_announcement(a.event_id, a.author_id, n.user_id)
      )
    )
  order by n.created_at asc, n.id asc, s.id asc
  limit p_limit;
$$;

-- Take one (notice, device) pair. True means "yours, send it now"; false
-- means someone else has it, it was already sent or failed, the attempts
-- ran out, or the pair does not exist (the subscription was just deleted,
-- or it is not that member's notice - the join makes sure a notice can
-- only ever be claimed for a device of the member it belongs to).
--
-- Two runs at once: both try the insert, one wins the primary key. The
-- other waits for that row, then sees status 'claimed' (not 'retry'), so
-- its "do update" does not apply and it gets nothing back.
create or replace function public.claim_push_delivery(p_notification_id uuid, p_subscription_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed boolean;
begin
  insert into public.notification_push_deliveries as d (notification_id, subscription_id, status, attempts, claimed_at)
  select n.id, s.id, 'claimed', 1, now()
  from public.notifications n
  join public.push_subscriptions s on s.user_id = n.user_id
  where n.id = p_notification_id
    and s.id = p_subscription_id
  on conflict (notification_id, subscription_id) do update
    set status = 'claimed',
        attempts = d.attempts + 1,
        claimed_at = now()
    where d.status = 'retry'
      and d.attempts < public.push_delivery_max_attempts()
  returning true into claimed;

  return coalesce(claimed, false);
end;
$$;

-- Record what happened to a claimed pair. Only ever moves a row that is
-- still 'claimed', so calling it twice (or for a pair that was never
-- claimed) changes nothing.
--   'sent'   -> sent, and the device's last_used_at is stamped
--   'gone'   -> the push service said 404/410: the subscription is deleted
--               (its ledger rows cascade), so it is never tried again
--   'retry'  -> retry, or failed once the attempts are used up
--   'failed' -> failed
create or replace function public.complete_push_delivery(
  p_notification_id uuid,
  p_subscription_id uuid,
  p_outcome text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_outcome = 'sent' then
    update public.notification_push_deliveries d
      set status = 'sent', sent_at = now()
      where d.notification_id = p_notification_id
        and d.subscription_id = p_subscription_id
        and d.status = 'claimed';
    if found then
      update public.push_subscriptions s
        set last_used_at = now()
        where s.id = p_subscription_id;
    end if;
  elsif p_outcome = 'gone' then
    delete from public.push_subscriptions s
      where s.id = p_subscription_id
        and exists (
          select 1
          from public.notification_push_deliveries d
          where d.notification_id = p_notification_id
            and d.subscription_id = p_subscription_id
            and d.status = 'claimed'
        );
  elsif p_outcome = 'retry' then
    update public.notification_push_deliveries d
      set status = case
        when d.attempts >= public.push_delivery_max_attempts() then 'failed'
        else 'retry'
      end
      where d.notification_id = p_notification_id
        and d.subscription_id = p_subscription_id
        and d.status = 'claimed';
  elsif p_outcome = 'failed' then
    update public.notification_push_deliveries d
      set status = 'failed'
      where d.notification_id = p_notification_id
        and d.subscription_id = p_subscription_id
        and d.status = 'claimed';
  else
    raise exception 'unknown push outcome "%"', p_outcome;
  end if;
end;
$$;

-- Service role only. Supabase's default privileges grant execute on new
-- functions to anon and authenticated by name, so revoking from public
-- alone would not be enough.
revoke execute on function public.push_can_read_event(uuid, uuid) from public, anon, authenticated;
grant execute on function public.push_can_read_event(uuid, uuid) to service_role;

revoke execute on function public.get_pending_push_deliveries(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.get_pending_push_deliveries(integer, timestamptz) to service_role;

revoke execute on function public.claim_push_delivery(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_push_delivery(uuid, uuid) to service_role;

revoke execute on function public.complete_push_delivery(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.complete_push_delivery(uuid, uuid, text) to service_role;
