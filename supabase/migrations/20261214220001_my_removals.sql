-- A removed person cannot read their own removal (community_removals is
-- readable by the community's admins only), so a removed person who opens the
-- community link used to land on the normal join page, with a "sumarme"
-- button, and no word about why. This is the removal twin of
-- get_my_suspensions(): it tells the app which communities removed the caller,
-- so the join page can say so.
create or replace function public.get_my_removals()
returns table (community_id uuid, community_slug text, community_name text, removed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select cr.community_id, c.slug, c.name, cr.created_at
  from public.community_removals cr
  join public.communities c on c.id = cr.community_id
  where cr.user_id = auth.uid();
$$;

revoke execute on function public.get_my_removals() from public, anon;
grant execute on function public.get_my_removals() to authenticated;
