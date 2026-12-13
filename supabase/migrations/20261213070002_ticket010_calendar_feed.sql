-- Ticket 010: the private per-member ICS feed's read path. The route
-- (app/calendar/[token]/route.ts) has no session at all - it authenticates
-- by token only - so this is the one place ticket 010 needs a security
-- definer function granted to `anon`. lib/calendar/tokens.ts hashes the raw
-- token from the URL before it ever reaches Postgres; both functions take
-- the hash, never the plaintext, and never return it either.
--
-- Split in two (valid? / events) rather than one function, so the route can
-- tell "bad or rotated token" (404) apart from "valid token, nothing to
-- show yet" (200, empty calendar) - a single table-returning function can't
-- express that distinction through its row shape alone.

create function public.is_calendar_feed_token_valid(p_token_hash text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.calendar_feed_tokens t
    where t.token_hash = p_token_hash and t.revoked_at is null
  );
$$;

revoke execute on function public.is_calendar_feed_token_valid(text) from public;
grant execute on function public.is_calendar_feed_token_valid(text) to anon, authenticated;

-- The member's own "going"/"maybe" RSVPs (never waitlist/cancelled/not_going -
-- ticket 010: "private ICS feed of the member's RSVPs (going/maybe)"),
-- across every community they're in. address/online_url follow the exact
-- same going-only rule as everywhere else (lib/policy/visibility.ts's
-- canReadOnlineUrl) - a "maybe" RSVP sees the plan's time and title, not
-- the exact place. Blocks are respected both ways via has_block_between,
-- same as the events RLS policy a session-based read would already get.
create function public.get_calendar_feed_events(p_token_hash text)
returns table (
  event_id uuid,
  title text,
  description text,
  location_type public.location_type,
  address text,
  zone text,
  online_url text,
  start_at timestamptz,
  end_at timestamptz,
  status public.event_status,
  ics_sequence integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.id,
    e.title,
    e.description,
    e.location_type,
    case when r.status = 'going' and e.location_type <> 'online' then e.address else null end,
    e.zone,
    case when r.status = 'going' then l.online_url else null end,
    e.start_at,
    coalesce(e.end_at, e.start_at + interval '3 hours'),
    e.status,
    e.ics_sequence
  from public.calendar_feed_tokens t
  join public.rsvps r on r.user_id = t.user_id
  join public.events e on e.id = r.event_id
  left join public.event_online_links l on l.event_id = e.id
  where t.token_hash = p_token_hash
    and t.revoked_at is null
    and r.status in ('going', 'maybe')
    and not public.has_block_between(t.user_id, e.host_id);
$$;

revoke execute on function public.get_calendar_feed_events(text) from public;
grant execute on function public.get_calendar_feed_events(text) to anon, authenticated;

-- The caller's own blocked list, by name - for /profile/blocks. Deliberately
-- bypasses the profiles RLS policy's own has_block_between check: the
-- blocker already knows exactly who they blocked (they clicked the
-- button), so showing their first name back to the blocker here isn't a
-- new leak, it's what lets them find the "desbloquear" button again.
create function public.get_my_blocks()
returns table (user_id uuid, first_name text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.blocked_id, split_part(coalesce(p.display_name, ''), ' ', 1), b.created_at
  from public.blocks b
  join public.profiles p on p.user_id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

grant execute on function public.get_my_blocks() to authenticated;
