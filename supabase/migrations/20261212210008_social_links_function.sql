-- Ticket 002: exposing social handles that a member has chosen to make
-- visible. Handles always live in profile_private, which no one but the
-- owner can select directly (see 20261212210007_rls_policies.sql). This
-- function is the only path another member has to a handle, and it only
-- returns one when its own visibility toggle is on.

create function public.get_visible_social_links(target_user_id uuid)
returns table (x_handle text, github_handle text, linkedin_handle text)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when p.x_visible then p.x_handle else null end,
    case when p.github_visible then p.github_handle else null end,
    case when p.linkedin_visible then p.linkedin_handle else null end
  from public.profile_private p
  where p.user_id = target_user_id
    and (
      target_user_id = auth.uid()
      or (
        public.shares_community_with(auth.uid(), target_user_id)
        and not public.has_block_between(auth.uid(), target_user_id)
      )
    );
$$;

grant execute on function public.get_visible_social_links(uuid) to authenticated;
