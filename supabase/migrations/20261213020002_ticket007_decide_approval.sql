-- Ticket 007: decide_approval(), the only path for an organizer/admin to
-- act on a pending proposal. Security definer, same shape as ticket 006's
-- propose_event() - every rule enforced inside, no raw UPDATE policy on
-- approvals/events for this, so a direct table write from a client is
-- rejected by RLS by default.
--
-- Deliberately uses is_organizer_or_admin(), not ticket 006's
-- manages_event() - manages_event() also returns true for the event's own
-- host/co-hosts (who need to read their own event's approval status, see
-- the "approvals read when managing the event" RLS policy), but ticket
-- 007 is explicit that only organizers and admins may decide, never the
-- proposer reviewing their own proposal.
--
-- approve publishes the event; decline marks it rejected; request_changes
-- leaves the event pending_approval (still shown as a draft back with the
-- proposer) but records the reviewer's note - lib/policy's canApprove()
-- gates the UI the same way.
create function public.decide_approval(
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

  return result_row;
end;
$$;

grant execute on function public.decide_approval(uuid, text, text) to authenticated;
