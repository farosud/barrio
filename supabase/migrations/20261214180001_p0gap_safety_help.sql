-- P0 gap: "necesito ayuda" during a plan (spec 3.16, in-event help), minimum
-- P0 version, in-app only.
--
-- A member who is going to an in-person or hybrid plan can, while the plan is
-- happening (the same window as check-in: 2 hours before the start to 3 hours
-- after the end), tap "necesito ayuda". The screen shows 911 first (spec:
-- "shows 911"); the button also tells the people who run the plan, in the app
-- and by push when push is on. Nothing is sent by SMS, email or phone call.
--
-- Who is told: the host, the co-hosts and every organizer and admin of the
-- community (manages_event()). The spec says "organizers on call", but
-- there is no on-call roster in the spec or the product, so for now it is
-- all of them - open question for Emi in the ticket.
--
-- What is shared: the plan's address (or zone) as the host entered it, never
-- the member's live position - the app does not read GPS. The notice names
-- the member so the organizers know who to look for.
--
-- Quiet hours do not hold it: the push job already lets notice types that
-- start with "safety" through (lib/push/quiet-hours.ts), and the type here is
-- "safety_help_request". It has no preference switch (always shown), like the
-- other no-switch notices; and since no email preference exists for it, the
-- email job skips it.
--
-- One request per member per plan per 10 minutes: a second tap inside that
-- window returns the first answer and notifies nobody again.

create table public.event_help_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  -- Set null, not cascade, when the account is hard-deleted: it is a safety record.
  user_id uuid references public.users (id) on delete set null,
  notified_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index event_help_requests_event_user_created_idx
  on public.event_help_requests (event_id, user_id, created_at desc);

alter table public.event_help_requests enable row level security;

-- No insert/update/delete policy: only request_event_help() writes here.
create policy "event help requests read own or managed"
  on public.event_help_requests for select
  to authenticated
  using (user_id = auth.uid() or public.manages_event(event_id, auth.uid()));

-- Returns how many people were told (0 when nobody else runs the plan).
create function public.request_event_help(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  ev public.events;
  requester_name text;
  place text;
  recent public.event_help_requests;
  new_request_id uuid;
  recipient uuid;
  notified integer := 0;
begin
  if caller is null then
    raise exception 'request_event_help requires an authenticated caller';
  end if;

  select * into ev from public.events e where e.id = p_event_id;
  if ev.id is null or ev.status <> 'published' then
    raise exception 'event_help_not_found';
  end if;

  if not public.is_member_of(ev.community_id, caller) then
    raise exception 'event_help_not_member';
  end if;

  if ev.location_type = 'online' then
    raise exception 'event_help_online';
  end if;

  if not exists (
    select 1 from public.rsvps r
    where r.event_id = ev.id and r.user_id = caller and r.status = 'going'
  ) then
    raise exception 'event_help_not_going';
  end if;

  if not (now() <@ public.checkin_window(ev.start_at, ev.end_at)) then
    raise exception 'event_help_outside_window';
  end if;

  select * into recent
  from public.event_help_requests h
  where h.event_id = ev.id and h.user_id = caller and h.created_at > now() - interval '10 minutes'
  order by h.created_at desc
  limit 1;
  if recent.id is not null then
    return recent.notified_count;
  end if;

  insert into public.event_help_requests (event_id, user_id)
  values (ev.id, caller)
  returning id into new_request_id;

  select p.display_name into requester_name from public.profiles p where p.user_id = caller;
  place := coalesce(nullif(btrim(ev.address), ''), nullif(btrim(ev.zone), ''), 'sin dirección cargada');

  for recipient in
    select distinct u.uid
    from (
      select ev.host_id as uid
      union
      select ec.user_id from public.event_cohosts ec where ec.event_id = ev.id
      union
      select m.user_id from public.memberships m
      where m.community_id = ev.community_id and m.role in ('organizer', 'admin')
    ) u
    where u.uid is not null
      and u.uid <> caller
      and public.manages_event(ev.id, u.uid)
      and not public.is_pending_deletion(u.uid)
  loop
    insert into public.notifications (user_id, type, payload, dedupe_key)
    values (
      recipient, 'safety_help_request',
      jsonb_build_object(
        'event_id', ev.id,
        'title', ev.title,
        'requester_name', coalesce(nullif(btrim(requester_name), ''), 'alguien'),
        'place', place
      ),
      'safety_help_request:' || new_request_id || ':' || recipient
    )
    on conflict (dedupe_key) do nothing;
    notified := notified + 1;
  end loop;

  update public.event_help_requests set notified_count = notified where id = new_request_id;
  return notified;
end;
$$;

revoke execute on function public.request_event_help(uuid) from public, anon;
grant execute on function public.request_event_help(uuid) to authenticated;
