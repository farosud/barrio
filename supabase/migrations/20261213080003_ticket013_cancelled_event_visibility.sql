-- Ticket 013: a cancelled event must still show "cancelado" on its own
-- page to whoever already RSVP'd to it (ticket 013 acceptance: "the event
-- page shows cancelado") - without this, the existing "events read within
-- community, status and scout aware" policy (20261213040001) would hide
-- it from everyone except the host/co-hosts/organizers/admins the moment
-- its status leaves 'published', since a plain member or scout invitee
-- is only let through while status = 'published'.
--
-- Fix: anyone who has (or had) an rsvps row for the event - any status,
-- including the 'cancelled' cancel_plan_cascade() just set it to - can
-- always read the event row, on top of the existing rules. This only
-- ever matters for an event that was published at some point (set_rsvp()
-- only accepts RSVPs on a published event), so it does not widen
-- visibility for pending/rejected events at all. A scout invitee whose
-- own invite was revoked on cancellation (20261213080002) is not covered
-- by this - "revoked so they never show" (ticket 013) is taken literally
-- for someone who only ever had an invite, never an actual RSVP.
drop policy "events read within community, status and scout aware" on public.events;

create policy "events read within community, status, scout and rsvp aware"
  on public.events for select
  to authenticated
  using (
    public.is_member_of(events.community_id, auth.uid())
    and not public.has_block_between(host_id, auth.uid())
    and (
      host_id = auth.uid()
      or public.manages_event(id, auth.uid())
      or exists (select 1 from public.rsvps r where r.event_id = events.id and r.user_id = auth.uid())
      or (
        status = 'published'
        and (
          audience = 'everyone'
          or exists (
            select 1 from public.event_invites ei
            where ei.event_id = events.id
              and ei.user_id = auth.uid()
              and ei.status = 'visible'
          )
        )
      )
    )
  );
