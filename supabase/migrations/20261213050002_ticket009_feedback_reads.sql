-- Ticket 009: two small read helpers the feedback form and its results
-- need, neither of which the existing RLS policies allow directly:
--
-- - rsvps' own policy only lets a member read their own row (or the
--   event's host/managers) - a plain attendee can't select another
--   attendee's row to build a "who was there" picker for see-again picks.
-- - see_again_picks is rater-only (20261213050001) by design, so a
--   mutual match has to be computed server-side instead of read directly.
--
-- Both are security definer, both return only a user id and first name -
-- never a full profile, same minimal shape as ticket 012's scout
-- candidates.

-- Every other "going" attendee of an event the caller also attended
-- going - the pool a member picks their "see again"s from.
create function public.get_event_attendees(p_event_id uuid)
returns table (user_id uuid, first_name text)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, split_part(coalesce(p.display_name, ''), ' ', 1)
  from public.rsvps r
  join public.profiles p on p.user_id = r.user_id
  where r.event_id = p_event_id
    and r.status = 'going'
    and r.user_id <> auth.uid()
    and exists (
      select 1 from public.rsvps caller_r
      where caller_r.event_id = p_event_id and caller_r.user_id = auth.uid() and caller_r.status = 'going'
    );
$$;

grant execute on function public.get_event_attendees(uuid) to authenticated;

-- Everyone the caller picked for this event who picked the caller back.
create function public.get_mutual_see_again(p_event_id uuid)
returns table (user_id uuid, first_name text)
language sql
stable
security definer
set search_path = public
as $$
  select mine.ratee_id, split_part(coalesce(p.display_name, ''), ' ', 1)
  from public.see_again_picks mine
  join public.see_again_picks theirs
    on theirs.event_id = mine.event_id
   and theirs.rater_id = mine.ratee_id
   and theirs.ratee_id = mine.rater_id
  join public.profiles p on p.user_id = mine.ratee_id
  where mine.event_id = p_event_id
    and mine.rater_id = auth.uid();
$$;

grant execute on function public.get_mutual_see_again(uuid) to authenticated;
