-- Ticket 014: block_user(), a security definer function that replaces a
-- direct insert into `blocks` for the one thing ticket 010's plain-RLS
-- approach couldn't do: cancelling any scout invite between the two
-- members (ticket 014 scope - "a block also removes any pending scout
-- invite between the two"). `event_invites` has no RLS policy that would
-- let a plain client-side delete/update reach the other person's side of
-- that relationship, and a client has no business deciding which invites
-- qualify anyway - this function re-derives both directions itself.
--
-- blocks_not_self (20261212210006) already rejects a raw self-insert, but
-- that surfaces as a raw constraint-violation error; this function checks
-- it first so the caller (lib/safety/blocks.ts) gets a friendly, named
-- exception instead. Idempotent: blocking someone already blocked is a
-- no-op on `blocks` (on conflict do nothing) and simply re-runs the invite
-- cleanup, which is itself idempotent (a `revoked` row matching the same
-- filter just doesn't match `status in ('pending','visible')` again).
create function public.block_user(p_target uuid)
returns public.blocks
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  result_row public.blocks;
begin
  if caller is null then
    raise exception 'block_user requires an authenticated caller';
  end if;

  if p_target is null then
    raise exception 'no encontramos a esa persona';
  end if;

  if p_target = caller then
    raise exception 'no podés bloquearte a vos mismo';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
    values (caller, p_target)
    on conflict (blocker_id, blocked_id) do nothing;

  -- Cancel any scout invite between the two, in either direction: the
  -- caller invited to the target's event, or the target invited to the
  -- caller's event. Only pending/visible rows change - an already
  -- revoked one stays revoked, and there is no "accepted" status to
  -- preserve (RSVPs are a separate table, untouched here).
  update public.event_invites ei
    set status = 'revoked'
    from public.events e
    where ei.event_id = e.id
      and ei.status in ('pending', 'visible')
      and (
        (ei.user_id = p_target and e.host_id = caller)
        or (ei.user_id = caller and e.host_id = p_target)
      );

  select * into result_row from public.blocks where blocker_id = caller and blocked_id = p_target;
  return result_row;
end;
$$;

grant execute on function public.block_user(uuid) to authenticated;
