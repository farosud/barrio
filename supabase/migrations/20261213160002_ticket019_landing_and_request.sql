-- Ticket 019: what a non-member sees on a community's landing, and the one
-- way to ask to join a 'request' community.

-- The landing a signed-in non-member (or member) sees at /c/[slug]/unirme.
-- A non-member cannot read public.communities (RLS), so this security
-- definer function is the only read, and it is deliberately narrow:
--   - public and request communities are visible to everyone signed in
--     (mode "la ven todos"); name, colors, rules, the join question.
--   - an invite_only community returns NO row to a non-member, exactly like a
--     slug that doesn't exist, so its existence is not leaked.
-- request_status is the caller's latest request for this community, if any.
create function public.get_community_landing(p_slug text)
returns table (
  community_id uuid,
  name text,
  slug text,
  access_mode text,
  accent_key text,
  cover_key text,
  rules text,
  join_question text,
  is_member boolean,
  request_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    c.name,
    c.slug,
    c.access_mode::text,
    c.accent_key,
    c.cover_key,
    c.rules,
    c.join_question,
    public.is_member_of(c.id, auth.uid()),
    (
      select r.status::text from public.join_requests r
      where r.community_id = c.id and r.user_id = auth.uid()
      order by r.created_at desc
      limit 1
    )
  from public.communities c
  where auth.uid() is not null
    and c.slug = p_slug
    and (c.access_mode <> 'invite_only' or public.is_member_of(c.id, auth.uid()));
$$;

grant execute on function public.get_community_landing(text) to authenticated;

-- Asks to join a 'request' community. Returns an outcome instead of raising
-- for every expected case so the UI can show a short message:
--   requested | already_member | already_pending | cooldown | too_many_pending
--   | not_accepting (a public community: join directly instead) | not_found
-- (not_found also covers an invite_only community, same as the landing).
-- Blocks are deliberately NOT consulted here: refusing a request because of
-- a block would tell the requester who blocked them. Blocks only act on the
-- deciding side (list_join_requests / decide_join_request).
create function public.request_to_join(p_slug text, p_answer text default null, p_note text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  found public.communities;
  clean_answer text := nullif(btrim(coalesce(p_answer, '')), '');
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if caller is null then
    raise exception 'request_to_join requires an authenticated caller';
  end if;

  if not exists (select 1 from public.users where id = caller and email_verified_at is not null) then
    raise exception 'only a verified member can ask to join a community';
  end if;

  if char_length(coalesce(clean_answer, '')) > 500 or char_length(coalesce(clean_note, '')) > 500 then
    raise exception 'answer_too_long';
  end if;

  select * into found from public.communities c where c.slug = p_slug;
  if found.id is null then
    return 'not_found';
  end if;

  if public.is_member_of(found.id, caller) then
    return 'already_member';
  end if;

  if found.access_mode = 'invite_only' then
    return 'not_found';
  end if;

  if found.access_mode = 'public' then
    return 'not_accepting';
  end if;

  if exists (
    select 1 from public.join_requests r
    where r.community_id = found.id and r.user_id = caller and r.status = 'pending'
  ) then
    return 'already_pending';
  end if;

  -- A declined request can be sent again after 7 days.
  if exists (
    select 1 from public.join_requests r
    where r.community_id = found.id and r.user_id = caller and r.status = 'declined'
      and r.decided_at > now() - interval '7 days'
  ) then
    return 'cooldown';
  end if;

  if (select count(*) from public.join_requests r where r.user_id = caller and r.status = 'pending') >= 10 then
    return 'too_many_pending';
  end if;

  begin
    insert into public.join_requests (community_id, user_id, answer, note)
    values (found.id, caller, clean_answer, clean_note);
  exception when unique_violation then
    return 'already_pending';
  end;

  return 'requested';
end;
$$;

grant execute on function public.request_to_join(text, text, text) to authenticated;
