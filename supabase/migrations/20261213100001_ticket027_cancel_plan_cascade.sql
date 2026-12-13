-- Ticket 027: one cancel path. cancel_plan_cascade() (ticket 013) now also
-- does what ticket 010's cancel_event() did: it bumps events.ics_sequence and
-- writes its notices with a dedupe_key. Same signature, so create or replace.
-- Notices still go to going/maybe/waitlist RSVPs and visible scout invitees
-- (ticket 013's wider audience), in-app only - nothing is sent outside.
create or replace function public.cancel_plan_cascade(
  p_event_id uuid,
  p_note text default null
)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
begin
  if caller is null then
    raise exception 'cancel_plan_cascade requires an authenticated caller';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    raise exception 'event not found';
  end if;

  if event_row.status = 'cancelled' then
    raise exception 'this event is already cancelled';
  end if;

  if not public.manages_event(p_event_id, caller) then
    raise exception 'only the host, a co-host, or an organizer/admin can cancel this event';
  end if;

  -- Bump ics_sequence so a calendar app that already has the plan applies the
  -- cancellation (ticket 010's ICS export reads this column).
  update public.events
    set status = 'cancelled', ics_sequence = ics_sequence + 1, updated_at = now()
    where id = p_event_id
    returning * into event_row;

  -- Collected before the cascade below changes those same rows' statuses.
  -- dedupe_key makes a repeated call for the same sequence a no-op instead of
  -- a second notice (ticket 010's notifications_dedupe_key_idx).
  insert into public.notifications (user_id, type, payload, dedupe_key)
  select distinct user_id, 'event_cancelled',
         jsonb_build_object('event_id', p_event_id, 'title', event_row.title, 'note', p_note),
         'event_cancelled:' || user_id || ':' || event_row.ics_sequence
  from (
    select user_id from public.rsvps where event_id = p_event_id and status in ('going', 'maybe', 'waitlist')
    union
    select user_id from public.event_invites where event_id = p_event_id and status = 'visible'
  ) notify_targets
  on conflict (dedupe_key) do nothing;

  -- RSVPs become cancelled too - no waitlist promotion on a cancelled event.
  update public.rsvps set status = 'cancelled', waitlist_position = null, updated_at = now()
    where event_id = p_event_id and status in ('going', 'maybe', 'waitlist');

  -- Pending/visible scout invites are revoked so they never show.
  update public.event_invites set status = 'revoked'
    where event_id = p_event_id and status in ('pending', 'visible');

  return event_row;
end;
$$;

grant execute on function public.cancel_plan_cascade(uuid, text) to authenticated;
