-- Ticket 012: create_scout_invites(), the only path for the host of a
-- 'scout' audience event to store the final invite list (ticket 012:
-- "submitting stores only the remaining member ids"). Same shape as
-- tickets 006-008's write functions - security definer, every rule
-- enforced inside, no raw INSERT policy on event_invites for this.
--
-- Deliberately takes only ids, not client-supplied reasons: the reason
-- text stored for each invite is always recomputed here from
-- _scout_signal_row()/build_scout_reason() (20261213040002), so a client
-- can never persist a reason that names a private field or that isn't
-- true any more by the time the host submits the form. The same opt-out
-- and weekly-cap checks the preview applies are re-checked here too, since
-- time passed between the preview and the submit.
create function public.create_scout_invites(
  p_event_id uuid,
  p_user_ids uuid[]
)
returns setof public.event_invites
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  invite_status public.event_invite_status;
  candidate_id uuid;
  sig record;
  reason_text text;
  inserted_row public.event_invites;
begin
  if caller is null then
    raise exception 'create_scout_invites requires an authenticated caller';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    raise exception 'event not found';
  end if;

  if event_row.host_id <> caller then
    raise exception 'only the host can scout invite for this event';
  end if;

  if event_row.audience <> 'scout' then
    raise exception 'this event does not use the scout audience';
  end if;

  invite_status := case when event_row.status = 'published' then 'visible'::public.event_invite_status
                         else 'pending'::public.event_invite_status end;

  if p_user_ids is null then
    return;
  end if;

  foreach candidate_id in array p_user_ids loop
    if candidate_id = caller
      or public.has_block_between(caller, candidate_id)
      or not public.is_member_of(event_row.community_id, candidate_id)
    then
      continue;
    end if;

    select * into sig from public._scout_signal_row(candidate_id, event_row.community_id, event_row.type, event_row.start_at);

    if sig.scout_enabled is not true or sig.recent_invite_count >= public.scout_weekly_invite_cap() then
      continue;
    end if;

    reason_text := public.build_scout_reason(sig.interests, sig.attended_type_count, sig.availability_fit, event_row.type);
    if reason_text is null then
      continue;
    end if;

    insert into public.event_invites (event_id, user_id, reason, status)
      values (p_event_id, candidate_id, reason_text, invite_status)
      on conflict (event_id, user_id) do nothing
      returning * into inserted_row;

    if inserted_row.event_id is not null then
      insert into public.notifications (user_id, type, payload)
        values (candidate_id, 'scout_invite', jsonb_build_object('event_id', p_event_id, 'reason', reason_text));
      return next inserted_row;
    end if;
  end loop;

  return;
end;
$$;

grant execute on function public.create_scout_invites(uuid, uuid[]) to authenticated;
