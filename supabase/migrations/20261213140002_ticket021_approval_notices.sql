-- Ticket 021: decide_approval() (ticket 007) now tells the proposer. Until
-- now a member only found out their proposal was approved, declined or sent
-- back by opening the event page again.
--
-- Same signature, so create or replace. The body is ticket 007's, unchanged,
-- plus the one insert at the end:
--   approve          -> 'plan_approved',          dedupe_key plan_approved:<event>
--   decline          -> 'plan_declined',          dedupe_key plan_declined:<event>
--   request_changes  -> 'plan_changes_requested', dedupe_key plan_changes_requested:<event>:<decided_at>
-- approvals has one row per event and a final decision can only happen once
-- ("this proposal was already decided"), so the event id is the per-approval
-- key. Changes can be requested more than once, so that key also carries
-- the decision time. Nobody is notified when the reviewer is the host.
-- In-app rows only - nothing is sent, and no email exists for these kinds.
create or replace function public.decide_approval(
  p_event_id uuid,
  p_decision text,
  p_reason text default null
)
returns public.approvals
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
  approval_row public.approvals;
  new_event_status public.event_status;
  new_approval_status public.approval_status;
  result_row public.approvals;
  notice_type text;
begin
  if caller is null then
    raise exception 'decide_approval requires an authenticated caller';
  end if;

  if p_decision not in ('approve', 'decline', 'request_changes') then
    raise exception 'decision must be approve, decline or request_changes';
  end if;

  if p_decision in ('decline', 'request_changes') and (p_reason is null or btrim(p_reason) = '') then
    raise exception 'a reason is required to decline or request changes';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    raise exception 'event not found';
  end if;

  if not public.is_organizer_or_admin(event_row.community_id, caller) then
    raise exception 'only organizers and admins can decide on a proposal';
  end if;

  select * into approval_row from public.approvals where event_id = p_event_id for update;
  if approval_row.event_id is null then
    raise exception 'this event has no approval record';
  end if;

  if approval_row.status in ('approved', 'rejected') then
    raise exception 'this proposal was already decided';
  end if;

  new_approval_status := case p_decision
    when 'approve' then 'approved'::public.approval_status
    when 'decline' then 'rejected'::public.approval_status
    else 'changes_requested'::public.approval_status
  end;

  new_event_status := case p_decision
    when 'approve' then 'published'::public.event_status
    when 'decline' then 'rejected'::public.event_status
    else event_row.status
  end;

  update public.events set status = new_event_status, updated_at = now() where id = p_event_id;

  update public.approvals
    set status = new_approval_status, decided_by = caller, decided_at = now(), reason = p_reason, updated_at = now()
    where event_id = p_event_id
    returning * into result_row;

  if event_row.host_id <> caller then
    notice_type := case p_decision
      when 'approve' then 'plan_approved'
      when 'decline' then 'plan_declined'
      else 'plan_changes_requested'
    end;

    insert into public.notifications (user_id, type, payload, dedupe_key)
    values (
      event_row.host_id,
      notice_type,
      jsonb_build_object('event_id', p_event_id, 'title', event_row.title, 'reason', p_reason),
      case p_decision
        when 'request_changes' then notice_type || ':' || p_event_id || ':' || extract(epoch from result_row.decided_at)
        else notice_type || ':' || p_event_id
      end
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return result_row;
end;
$$;

grant execute on function public.decide_approval(uuid, text, text) to authenticated;
