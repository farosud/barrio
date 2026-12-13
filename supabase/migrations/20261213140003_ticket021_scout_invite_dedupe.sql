-- Ticket 021: create_scout_invites() (ticket 012) writes its notice with a
-- dedupe_key, like every other producer since ticket 010/027:
-- scout_invite:<event>:<user>. event_invites' own primary key already made
-- a repeat call a no-op, so this changes no behavior today - it makes
-- "one notice per invite" a database guarantee instead of a side effect.
-- scout_invite rows written before this migration keep a null key.
--
-- Same signature, so create or replace. The body is ticket 012's, unchanged
-- except for that one insert.
create or replace function public.create_scout_invites(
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
      insert into public.notifications (user_id, type, payload, dedupe_key)
        values (
          candidate_id, 'scout_invite',
          jsonb_build_object('event_id', p_event_id, 'reason', reason_text),
          'scout_invite:' || p_event_id || ':' || candidate_id
        )
        on conflict (dedupe_key) do nothing;
      return next inserted_row;
    end if;
  end loop;

  return;
end;
$$;

grant execute on function public.create_scout_invites(uuid, uuid[]) to authenticated;
