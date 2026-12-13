-- Ticket 019: the organizer side - list pending requests, approve or
-- decline, and set the community's join question.
--
-- Blocks: an organizer never sees, and can never decide, the request of
-- someone they have a block with (either direction, has_block_between). Any
-- other organizer or admin still can, so a blocked person is not stuck. To
-- avoid leaking who blocked whom, the "hidden" cases are indistinguishable
-- from "no such request": list_join_requests() just leaves the row out, and
-- decide_join_request() raises the same message it raises for an unknown id
-- or a caller who is not an organizer of that community. The person asking
-- is never told about a block either (request_to_join() ignores blocks).

-- Pending requests of one community, oldest first, for its organizers and
-- admins. Returns the request id (what decide_join_request takes), the
-- requester's display name and what they wrote - never their user id, email
-- or any private field.
create function public.list_join_requests(p_community_id uuid)
returns table (
  request_id uuid,
  display_name text,
  answer text,
  note text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'list_join_requests requires an authenticated caller';
  end if;

  if not public.is_organizer_or_admin(p_community_id, caller) then
    raise exception 'solo organizadores y admins ven las solicitudes';
  end if;

  return query
    select r.id, p.display_name, r.answer, r.note, r.created_at
    from public.join_requests r
    left join public.profiles p on p.user_id = r.user_id
    where r.community_id = p_community_id
      and r.status = 'pending'
      and not public.has_block_between(caller, r.user_id)
    order by r.created_at asc;
end;
$$;

grant execute on function public.list_join_requests(uuid) to authenticated;

-- Approve or decline one request. Returns 'approved', 'declined' or
-- 'already_decided'. Approving creates the membership (role member, with the
-- requester's own conduct acceptance carried over, same as redeem_invite)
-- unless they are somehow already a member; either decision writes an in-app
-- notification for the requester and never says who decided.
create function public.decide_join_request(p_request_id uuid, p_decision text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  req public.join_requests;
  community_row public.communities;
begin
  if caller is null then
    raise exception 'decide_join_request requires an authenticated caller';
  end if;

  if p_decision not in ('approved', 'declined') then
    raise exception 'decision must be approved or declined';
  end if;

  select * into req from public.join_requests r where r.id = p_request_id for update;

  -- One message for: unknown id, not an organizer/admin of that community,
  -- or a block between the caller and the requester.
  if req.id is null
     or not public.is_organizer_or_admin(req.community_id, caller)
     or public.has_block_between(caller, req.user_id) then
    raise exception 'no encontramos esa solicitud';
  end if;

  if req.status <> 'pending' then
    return 'already_decided';
  end if;

  select * into community_row from public.communities c where c.id = req.community_id;

  if p_decision = 'approved' and not public.is_member_of(req.community_id, req.user_id) then
    insert into public.memberships (community_id, user_id, role, conduct_accepted_at)
    values (
      req.community_id,
      req.user_id,
      'member',
      (select u.conduct_accepted_at from public.users u where u.id = req.user_id)
    );
  end if;

  update public.join_requests
    set status = p_decision::public.join_request_status, decided_by = caller, decided_at = now()
    where id = req.id;

  insert into public.notifications (user_id, type, payload)
  values (
    req.user_id,
    case when p_decision = 'approved' then 'join_request_approved' else 'join_request_declined' end,
    jsonb_build_object(
      'community_id', community_row.id,
      'community_slug', community_row.slug,
      'community_name', community_row.name
    )
  );

  return p_decision;
end;
$$;

grant execute on function public.decide_join_request(uuid, text) to authenticated;

-- The question shown on the request form. Admin only; empty clears it.
create function public.set_join_question(p_community_id uuid, p_question text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean text := nullif(btrim(coalesce(p_question, '')), '');
begin
  if caller is null then
    raise exception 'set_join_question requires an authenticated caller';
  end if;

  if not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo los admins cambian la pregunta';
  end if;

  if char_length(coalesce(clean, '')) > 200 then
    raise exception 'question_too_long';
  end if;

  update public.communities set join_question = clean, updated_at = now() where id = p_community_id;
end;
$$;

grant execute on function public.set_join_question(uuid, text) to authenticated;
