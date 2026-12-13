-- Ticket 027: one cancel path. Ticket 010's cancel_event(uuid) stays callable
-- (same name, same return type) but is now only a redirect to
-- cancel_plan_cascade(), which does the RSVP/invite cascade, the notices and the
-- ics_sequence bump. reschedule_event() is dropped: update_plan() is the single
-- edit path and bumps ics_sequence itself; nothing in the app calls it anymore.
create or replace function public.cancel_event(p_event_id uuid)
returns public.events
language sql
security invoker
set search_path = public
as $$
  select public.cancel_plan_cascade(p_event_id, null);
$$;

grant execute on function public.cancel_event(uuid) to authenticated;

drop function public.reschedule_event(uuid, timestamptz, timestamptz, text, text);
