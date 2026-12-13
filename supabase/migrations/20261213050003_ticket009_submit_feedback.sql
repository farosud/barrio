-- Ticket 009: submit_feedback(), the only path a member has to leave
-- feedback. Security definer, same shape as every other P0a write
-- (propose_event, decide_approval, set_rsvp, create_scout_invites) - no
-- raw INSERT policy on feedback/see_again_picks, every rule enforced
-- here: only a "going" attendee (no check-in in P0a, so that's the whole
-- attendance signal, per the ticket's own "once check-in exists" aside),
-- only within the 48-hour window after the plan ends, and only once.
create function public.submit_feedback(
  p_event_id uuid,
  p_rating integer,
  p_host_rating integer,
  p_tags text[] default '{}',
  p_comment text default null,
  p_see_again_user_ids uuid[] default '{}'
)
returns public.feedback
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  result_row public.feedback;
  pick_ratee_id uuid;
begin
  if caller is null then
    raise exception 'submit_feedback requires an authenticated caller';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'rating must be between 1 and 5';
  end if;

  if p_host_rating is null or p_host_rating < 1 or p_host_rating > 5 then
    raise exception 'host_rating must be between 1 and 5';
  end if;

  if not exists (
    select 1 from public.rsvps where event_id = p_event_id and user_id = caller and status = 'going'
  ) then
    raise exception 'only members who went to this plan can leave feedback';
  end if;

  if not public.feedback_window_is_open(p_event_id) then
    raise exception 'feedback for this plan is not open right now';
  end if;

  if exists (select 1 from public.feedback where event_id = p_event_id and user_id = caller) then
    raise exception 'you already left feedback for this plan';
  end if;

  insert into public.feedback (event_id, user_id, rating, host_rating, tags, comment)
    values (p_event_id, caller, p_rating, p_host_rating, coalesce(p_tags, '{}'), nullif(btrim(coalesce(p_comment, '')), ''))
    returning * into result_row;

  if p_see_again_user_ids is not null then
    foreach pick_ratee_id in array p_see_again_user_ids loop
      if pick_ratee_id = caller then
        continue;
      end if;
      -- Can only pick someone who was actually there too - skip anyone else silently.
      if not exists (
        select 1 from public.rsvps where event_id = p_event_id and user_id = pick_ratee_id and status = 'going'
      ) then
        continue;
      end if;
      insert into public.see_again_picks (event_id, rater_id, ratee_id)
        values (p_event_id, caller, pick_ratee_id)
        on conflict (event_id, rater_id, ratee_id) do nothing;
    end loop;
  end if;

  return result_row;
end;
$$;

grant execute on function public.submit_feedback(uuid, integer, integer, text[], text, uuid[]) to authenticated;
