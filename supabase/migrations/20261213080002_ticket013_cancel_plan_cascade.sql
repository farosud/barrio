-- Ticket 013: cancel_plan_cascade(), the only path to cancel a proposed
-- event. Security definer, same shape as every other P0a write path - no
-- raw UPDATE policy on events/rsvps/event_invites for this, so a direct
-- table write from a client is rejected by RLS by default.
--
-- Named cancel_plan_cascade(), not cancel_event(): ticket 010
-- (reminders/ICS, a parallel branch) already defines its own
-- public.cancel_event(p_event_id uuid) that reschedules/cancels for its
-- own notification flow. This function is unrelated to that one and does
-- not redefine set_rsvp(), add events.ics_sequence, or rely on
-- notifications.dedupe_key (all ticket 010's) - plain user_id/type/payload
-- notification rows only. Documented in docs/STATUS.md.
--
-- Only the host, a co-host, or a community organizer/admin may call this
-- (manages_event(), mirrored in lib/policy's canManageEvent()). Cancelling
-- an already-cancelled event is rejected with a clear message rather than
-- silently no-op'ing, so the UI never has to guess whether its own
-- "cancelar plan" click actually did anything.
--
-- "cascade": cancelling the event also (a) cancels every going/maybe/
-- waitlist RSVP, with no waitlist promotion on a cancelled event, and (b)
-- revokes every pending or visible scout invite so none of them ever show
-- (ticket 013 acceptance). Approval rows are left untouched - they still
-- reflect whatever review decision was made, which stays accurate even
-- once the event itself is cancelled.
--
-- Notifications go out only to members who already knew about the plan:
-- every going/maybe/waitlist RSVP holder, and every invitee whose scout
-- invite was already 'visible' to them - never someone whose invite was
-- still 'pending' (never shown this event at all), who is silently
-- revoked instead. Collected before the cascading updates below change
-- those same rows' statuses.
create function public.cancel_plan_cascade(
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

  insert into public.notifications (user_id, type, payload)
  select distinct user_id, 'event_cancelled', jsonb_build_object('event_id', p_event_id, 'title', event_row.title, 'note', p_note)
  from (
    select user_id from public.rsvps where event_id = p_event_id and status in ('going', 'maybe', 'waitlist')
    union
    select user_id from public.event_invites where event_id = p_event_id and status = 'visible'
  ) notify_targets;

  update public.events set status = 'cancelled', updated_at = now() where id = p_event_id returning * into event_row;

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
