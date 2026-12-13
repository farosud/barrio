-- Ticket 012: event_invites gets a visibility status, independent from the
-- event's own approval. "Invites for events that need approval become
-- visible only after approval" (ticket 012 scope) - an invitee's own
-- event_invites row starts 'pending' and only flips to 'visible' once the
-- event is actually published (either immediately, at creation, or later
-- via ticket 007's decide_approval()). A rejected proposal's invites flip to
-- 'revoked' instead, so they never become visible.
--
-- This also tightens the "event_invites read own invite or managed" policy
-- from 20261212210007_rls_policies.sql: the invitee only gets their own row
-- back once it is 'visible'. Whoever manages the event (the host picked the
-- list) can always read it, same as before.

create type public.event_invite_status as enum ('pending', 'visible', 'revoked');

alter table public.event_invites
  add column status public.event_invite_status not null default 'pending';

create index event_invites_user_status_created_idx
  on public.event_invites (user_id, created_at);

drop policy "event_invites read own invite or managed" on public.event_invites;

create policy "event_invites read own visible invite or managed"
  on public.event_invites for select
  to authenticated
  using (
    (user_id = auth.uid() and status = 'visible')
    or public.manages_event(event_id, auth.uid())
  );

-- The weekly cap on scouted invites a member can receive, start at 2
-- (ticket 012, "open: weekly cap per member, start at 2"). The one place
-- this number lives in SQL - mirrored in TypeScript by
-- SCOUT_WEEKLY_INVITE_CAP (lib/scout/constants.ts). Keep both at 2.
create function public.scout_weekly_invite_cap()
returns integer
language sql
immutable
as $$
  select 2;
$$;

-- Flips an event's own event_invites rows from 'pending' to 'visible' (or
-- to 'revoked') when ticket 007's decide_approval() approves or rejects it.
-- decide_approval() itself is never edited - this trigger on `approvals`
-- (the table it updates) is the only hook ticket 012 needs.
create function public.sync_scout_invite_visibility()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    update public.event_invites
      set status = 'visible'
      where event_id = new.event_id and status = 'pending';
  elsif new.status = 'rejected' and old.status is distinct from new.status then
    update public.event_invites
      set status = 'revoked'
      where event_id = new.event_id and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger approvals_sync_scout_invite_visibility
  after update on public.approvals
  for each row execute function public.sync_scout_invite_visibility();

-- events: a published 'scout' audience event is only visible to the people
-- it was actually sent to (host, co-hosts, organizers/admins - who manage
-- it regardless of status - or a member with a 'visible' invite), on top
-- of the existing community/block/status rules from
-- 20261212210007_rls_policies.sql. 'everyone' audience events are
-- unaffected: this is the whole point of scout (ticket 012 scope).
drop policy "events read within community, status aware" on public.events;

create policy "events read within community, status and scout aware"
  on public.events for select
  to authenticated
  using (
    public.is_member_of(events.community_id, auth.uid())
    and not public.has_block_between(host_id, auth.uid())
    and (
      host_id = auth.uid()
      or public.manages_event(id, auth.uid())
      or (
        status = 'published'
        and (
          audience = 'everyone'
          or exists (
            select 1 from public.event_invites ei
            where ei.event_id = events.id
              and ei.user_id = auth.uid()
              and ei.status = 'visible'
          )
        )
      )
    )
  );
