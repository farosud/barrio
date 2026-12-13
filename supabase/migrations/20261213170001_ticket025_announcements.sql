-- Ticket 025: host announcements to guests ("avisar a los invitados").
--
-- A host, a co-host or an organizer/admin of the community writes a short
-- text (up to 500 characters) to the guests of one plan. It is stored once
-- in public.event_announcements and delivered as one in-app notice
-- (notifications.type = 'announcement') per going or maybe RSVP.
--
-- Decisions (also in docs/STATUS.md, ticket 025):
--   - The notice payload carries the announcement id, never the text. The
--     inbox and the event page both read the text from event_announcements
--     through row level security, so a block or a changed RSVP hides it
--     everywhere at once.
--   - In-app only. No email exists for this kind: ticket 010's mailer and
--     unsubscribe_via_token() keep their own five-type list.
--   - 3 announcements per event per rolling 24 hours, whoever writes them.
--   - Only on a published plan that has not ended yet.
--
-- Nothing existing is re-created here: get_inbox_notifications() and
-- notification_preference_type() (ticket 021) already handle a new kind
-- ('announcement' maps to itself). The only shared object touched is the
-- notification_preferences type check, which keeps every existing type.

create table if not exists public.event_announcements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  author_id uuid not null references public.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint event_announcements_body_length check (char_length(body) between 1 and 500),
  constraint event_announcements_body_not_blank check (body ~ '\S')
);

create index if not exists event_announcements_event_created_idx
  on public.event_announcements (event_id, created_at desc);

-- The limit lives in one place: post_event_announcement() and
-- event_announcements_remaining() both read it. Mirrored in TypeScript by
-- ANNOUNCEMENTS_PER_EVENT_PER_DAY (lib/announcements/validation.ts).
create or replace function public.event_announcement_daily_limit()
returns integer
language sql
immutable
as $$
  select 3;
$$;

-- Who may read one announcement. Security definer for the same reason
-- is_member_of() and manages_event() are: the policy below must not depend
-- on what the reader can see of events, rsvps or blocks.
--   - a member of the event's community, and
--   - no block either way with the author, and none with the host (the
--     event itself is hidden from them in that case, ticket 010/014), and
--   - the author, someone who manages the event (host, co-host,
--     organizer/admin), or a guest whose RSVP is going or maybe right now.
create or replace function public.can_read_event_announcement(p_event_id uuid, p_author_id uuid, p_user_id uuid)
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
      and not public.has_block_between(p_user_id, p_author_id)
      and not public.has_block_between(p_user_id, e.host_id)
      and (
        p_author_id = p_user_id
        or public.manages_event(p_event_id, p_user_id)
        or exists (
          select 1
          from public.rsvps r
          where r.event_id = p_event_id
            and r.user_id = p_user_id
            and r.status in ('going', 'maybe')
        )
      )
  );
$$;

alter table public.event_announcements enable row level security;

-- Read only. Deliberately no insert/update/delete policy for anyone:
-- post_event_announcement() (security definer) is the only way in, and an
-- announcement is never edited or deleted by a client.
drop policy if exists "event_announcements read for guests and managers" on public.event_announcements;
create policy "event_announcements read for guests and managers"
  on public.event_announcements for select
  to authenticated
  using (public.can_read_event_announcement(event_id, author_id, auth.uid()));

-- One more preference type, in-app only, next to ticket 021's two. Every
-- existing type stays valid.
alter table public.notification_preferences
  drop constraint if exists notification_preferences_type_check;

alter table public.notification_preferences
  add constraint notification_preferences_type_check
    check (type in (
      'reminder', 'rsvp_confirmation', 'event_changed', 'event_cancelled', 'feedback_request',
      'scout_invite', 'plan_decision',
      'announcement'
    ));

-- The one write path. Re-checks everything the UI and lib/policy check:
--   - caller: a member of the community with no block with the host, who
--     manages the event (host, co-host, organizer/admin).
--   - plan: published and not ended (same "ended" as ticket 009's
--     event_effective_end_at(): end_at, or start_at + 3 hours).
--   - text: trimmed, 1 to 500 characters.
--   - rate limit: 3 per event per rolling 24 hours. The event row is locked
--     first, so two calls at once cannot both pass the count.
-- Recipients: going and maybe RSVPs only (never waitlist, not_going or
-- cancelled), never the author, only current members of the community, and
-- nobody with a block either way with the author or with the host.
-- Error messages are user-facing (rioplatense), like ticket 020's.
create or replace function public.post_event_announcement(p_event_id uuid, p_body text)
returns table (announcement_id uuid, recipient_count integer, remaining integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  slug_value text;
  clean_body text := regexp_replace(coalesce(p_body, ''), '^\s+|\s+$', '', 'g');
  daily_limit integer := public.event_announcement_daily_limit();
  recent_count integer;
  new_id uuid;
  sent_count integer;
begin
  if caller is null then
    raise exception 'post_event_announcement requires an authenticated caller';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null
     or not public.is_member_of(event_row.community_id, caller)
     or public.has_block_between(caller, event_row.host_id) then
    raise exception 'no encontramos este plan';
  end if;

  if not public.manages_event(p_event_id, caller) then
    raise exception 'solo quien organiza este plan puede avisar a los invitados';
  end if;

  if event_row.status = 'cancelled' then
    raise exception 'este plan se canceló, ya no se pueden mandar avisos';
  end if;

  if event_row.status <> 'published' then
    raise exception 'este plan todavía no está publicado';
  end if;

  if now() > coalesce(event_row.end_at, event_row.start_at + interval '3 hours') then
    raise exception 'este plan ya terminó, ya no se pueden mandar avisos';
  end if;

  if clean_body = '' then
    raise exception 'el aviso no puede estar vacío';
  end if;

  if char_length(clean_body) > 500 then
    raise exception 'el aviso puede tener hasta 500 caracteres';
  end if;

  select count(*)::integer into recent_count
  from public.event_announcements a
  where a.event_id = p_event_id
    and a.created_at > now() - interval '24 hours';

  if recent_count >= daily_limit then
    raise exception 'ya se mandaron % avisos por este plan en las últimas 24 horas. probá más tarde', daily_limit;
  end if;

  insert into public.event_announcements (event_id, author_id, body)
  values (p_event_id, caller, clean_body)
  returning id into new_id;

  select c.slug into slug_value from public.communities c where c.id = event_row.community_id;

  insert into public.notifications (user_id, type, payload, dedupe_key)
  select
    r.user_id,
    'announcement',
    jsonb_build_object(
      'event_id', p_event_id,
      'title', event_row.title,
      'community_slug', slug_value,
      'announcement_id', new_id
    ),
    'announcement:' || new_id || ':' || r.user_id
  from public.rsvps r
  where r.event_id = p_event_id
    and r.status in ('going', 'maybe')
    and r.user_id <> caller
    and public.is_member_of(event_row.community_id, r.user_id)
    and not public.has_block_between(r.user_id, caller)
    and not public.has_block_between(r.user_id, event_row.host_id)
  on conflict (dedupe_key) do nothing;
  get diagnostics sent_count = row_count;

  return query select new_id, sent_count, daily_limit - recent_count - 1;
end;
$$;

revoke execute on function public.post_event_announcement(uuid, text) from public, anon;
grant execute on function public.post_event_announcement(uuid, text) to authenticated;

-- How many announcements the caller can still send for this plan right now
-- (the compose form shows it). 0 for anyone who does not manage the event.
-- Counts every announcement of the event, including one whose author the
-- caller has a block with (hidden from them by RLS, still counted here).
create or replace function public.event_announcements_remaining(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is not null and public.manages_event(p_event_id, auth.uid()) then
      greatest(
        0,
        public.event_announcement_daily_limit() - (
          select count(*)::integer
          from public.event_announcements a
          where a.event_id = p_event_id
            and a.created_at > now() - interval '24 hours'
        )
      )
    else 0
  end;
$$;

revoke execute on function public.event_announcements_remaining(uuid) from public, anon;
grant execute on function public.event_announcements_remaining(uuid) to authenticated;
