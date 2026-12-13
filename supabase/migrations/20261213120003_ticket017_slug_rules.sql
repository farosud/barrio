-- Ticket 017: community slug rules, in SQL and TypeScript (lib/communities/
-- slug.ts) - keep both lists in sync, the comment on each side says so.
--
-- Rules: 3 to 30 characters, lowercase a-z/0-9 and single hyphens, no
-- leading/trailing/double hyphen, and not one of a short reserved list of
-- route segments this app already uses at the top level.
create function public.is_valid_slug_format(p_slug text)
returns boolean
language sql
immutable
as $$
  select p_slug is not null
    and char_length(p_slug) between 3 and 30
    and p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$';
$$;

-- Mirrors lib/communities/slug.ts's RESERVED_SLUGS exactly.
create function public.is_reserved_slug(p_slug text)
returns boolean
language sql
immutable
as $$
  select p_slug = any (array[
    'nueva', 'crear', 'api', 'admin', 'c', 'invite', 'profile', 'auth', 'mcp',
    'calendar', 'onboarding', 'welcome', 'sign-in', 'sign-up', 'verify', 'unsubscribe', 'comunidades'
  ]);
$$;

-- The live availability check the wizard's first step calls on every
-- keystroke (debounced client-side). Authenticated only - not anon,
-- unlike get_invite_preview() - a slug probe has no reason to be reachable
-- without a session. Also false for a badly formatted or reserved slug,
-- not just a taken one, so the UI can show one message either way.
create function public.community_slug_available(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and public.is_valid_slug_format(p_slug)
    and not public.is_reserved_slug(p_slug)
    and not exists (select 1 from public.communities c where c.slug = p_slug);
$$;

grant execute on function public.community_slug_available(text) to authenticated;
