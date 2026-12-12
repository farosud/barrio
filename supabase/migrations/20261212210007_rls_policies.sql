-- Ticket 002: row level security on every table.
--
-- General shape: every table has RLS enabled. Policies are scoped to the
-- `authenticated` role; `anon` gets nothing from these tables, and
-- `service_role` bypasses RLS (seeds, migrations and background jobs only -
-- see AGENTS.md). Where a table's write flow belongs to a later ticket
-- (events, rsvps, approvals, invites, memberships...), that ticket adds the
-- insert/update/delete policies in its own migration; this ticket enables
-- RLS and the read policies needed to prove isolation now.

-- users --------------------------------------------------------------------

alter table public.users enable row level security;

create policy "users read own row"
  on public.users for select
  to authenticated
  using (id = auth.uid());

-- profiles -------------------------------------------------------------------
-- Display name, bio, interests, goals and archetypes are visible to the
-- owner and to members who share a community with them (and are not
-- blocked by them). Everything that must stay private lives in
-- profile_private instead.

alter table public.profiles enable row level security;

create policy "profiles read own or shared community"
  on public.profiles for select
  to authenticated
  using (
    user_id = auth.uid()
    or (
      public.shares_community_with(auth.uid(), user_id)
      and not public.has_block_between(auth.uid(), user_id)
    )
  );

create policy "profiles update own row"
  on public.profiles for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- profile_private --------------------------------------------------------
-- Zones, availability, the agent summary/preferences, the scout switch and
-- the raw social handles never leave the owner's session directly. Socials
-- are exposed to other members only through get_visible_social_links().

alter table public.profile_private enable row level security;

create policy "profile_private read own row only"
  on public.profile_private for select
  to authenticated
  using (user_id = auth.uid());

create policy "profile_private update own row"
  on public.profile_private for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- preferences ----------------------------------------------------------------

alter table public.preferences enable row level security;

create policy "preferences read own row only"
  on public.preferences for select
  to authenticated
  using (user_id = auth.uid());

create policy "preferences update own row"
  on public.preferences for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- communities ------------------------------------------------------------

alter table public.communities enable row level security;

create policy "communities read own communities"
  on public.communities for select
  to authenticated
  using (public.is_member_of(communities.id, auth.uid()));

-- memberships --------------------------------------------------------------
-- A member can see every membership row in a community they themself
-- belong to (needed to show roles and attendee overlap), but nothing from
-- a community they don't belong to. This goes through is_member_of()
-- (security definer, bypasses RLS internally) rather than a raw self-join:
-- a policy on `memberships` that queries `memberships` directly would
-- re-trigger this same policy on the inner query and recurse forever.

alter table public.memberships enable row level security;

create policy "memberships read within own communities"
  on public.memberships for select
  to authenticated
  using (public.is_member_of(memberships.community_id, auth.uid()));

-- invites --------------------------------------------------------------------
-- Codes are semi-sensitive: visible to whoever created the invite and to
-- organizers/admins of that community, not to every member.

alter table public.invites enable row level security;

create policy "invites read own or managed"
  on public.invites for select
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_organizer_or_admin(invites.community_id, auth.uid())
  );

-- events ---------------------------------------------------------------------
-- Members only see events in their own communities. Published events are
-- visible to every member of the community; pending/rejected/cancelled
-- ones are visible only to the host, a co-host, or an organizer/admin -
-- the people who also manage the event. Blocked hosts are hidden both ways.

alter table public.events enable row level security;

create policy "events read within community, status aware"
  on public.events for select
  to authenticated
  using (
    public.is_member_of(events.community_id, auth.uid())
    and not public.has_block_between(host_id, auth.uid())
    and (
      status = 'published'
      or host_id = auth.uid()
      or public.manages_event(id, auth.uid())
    )
  );

-- event_online_links -----------------------------------------------------
-- The RSVP gate: only a "going" RSVP, the host, a co-host, or an
-- organizer/admin can read the link. Nobody else, including the read-only
-- MCP server acting as any other member, gets a row back.

alter table public.event_online_links enable row level security;

create policy "event_online_links read when going or managing"
  on public.event_online_links for select
  to authenticated
  using (
    public.is_going_to_event(event_id, auth.uid())
    or public.manages_event(event_id, auth.uid())
  );

-- event_cohosts ------------------------------------------------------------

alter table public.event_cohosts enable row level security;

create policy "event_cohosts read within community"
  on public.event_cohosts for select
  to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_cohosts.event_id
        and public.is_member_of(e.community_id, auth.uid())
    )
  );

-- event_invites ----------------------------------------------------------
-- The scout list: visible to the invitee themself and to whoever manages
-- the event. Not visible to other members of the community.

alter table public.event_invites enable row level security;

create policy "event_invites read own invite or managed"
  on public.event_invites for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.manages_event(event_id, auth.uid())
  );

-- event_sources ------------------------------------------------------------

alter table public.event_sources enable row level security;

create policy "event_sources read within community"
  on public.event_sources for select
  to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_sources.event_id
        and public.is_member_of(e.community_id, auth.uid())
    )
  );

-- approvals ------------------------------------------------------------------
-- The approval queue is for hosts and organizers/admins, not every member.

alter table public.approvals enable row level security;

create policy "approvals read when managing the event"
  on public.approvals for select
  to authenticated
  using (public.manages_event(event_id, auth.uid()));

-- rsvps ------------------------------------------------------------------

alter table public.rsvps enable row level security;

create policy "rsvps read own or managed event"
  on public.rsvps for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.manages_event(event_id, auth.uid())
  );

-- feedback -------------------------------------------------------------------

alter table public.feedback enable row level security;

create policy "feedback read own or managed event"
  on public.feedback for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.manages_event(event_id, auth.uid())
  );

-- reports --------------------------------------------------------------------
-- Reports are only visible to the person who filed them in P0a; moderation
-- tooling for admins is a later ticket.

alter table public.reports enable row level security;

create policy "reports read own reports"
  on public.reports for select
  to authenticated
  using (reporter_id = auth.uid());

-- blocks -----------------------------------------------------------------

alter table public.blocks enable row level security;

create policy "blocks read own blocks"
  on public.blocks for select
  to authenticated
  using (blocker_id = auth.uid());

-- notifications ----------------------------------------------------------

alter table public.notifications enable row level security;

create policy "notifications read own notifications"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());
