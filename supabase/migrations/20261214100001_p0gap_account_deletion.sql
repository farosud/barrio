-- P0 gap: account deletion with a 14-day grace period (spec 3.1, and the
-- retention table in spec section 6).
--
-- Shape:
--   - `users.deletion_requested_at`: set by `request_account_deletion()`,
--     cleared by `cancel_account_deletion()` (used both by the explicit
--     "cancelar eliminación" button and by the auto-restore-on-sign-in path
--     in lib/auth/service.ts). While it is set the account still exists in
--     full - nothing is hidden from the owner themself, only from others.
--   - `is_pending_deletion()`: the one predicate every surface that shows a
--     member's profile to someone else must respect. Folded into the
--     `profiles` RLS policy (covers every plain-RLS read: the weekly feed's
--     host join, the approval queue, the co-hosts list, the member profile
--     page, the MCP server) and added explicitly to the SECURITY DEFINER
--     functions that bypass RLS on purpose (get_event_attendees,
--     get_checkin_guest_list, get_mutual_see_again, get_panel_members) -
--     RLS alone can't reach those, same reason their own migrations give
--     for being security definer in the first place.
--
--     Deliberately NOT touched: get_report_queue, get_panel_history,
--     get_removed_members, search_cohost_candidates and the scout
--     candidate functions. Reports and the admin audit log are safety and
--     accountability records (5-year retention, spec section 6) read only
--     by organizers/admins, not a general "other members see this
--     profile" surface, so identity stays intact there; cohost/scout
--     candidate search is a narrower, already-filtered list where the
--     practical odds of a pending-deletion member turning up are low. Left
--     as a flagged follow-up rather than guessed at.
--
--   - Hard delete (14 days later, app/api/cron/account-deletion):
--     `hard_delete_due_accounts()` is service_role only (same family as
--     resync_imported_event - a job function the TS job calls over RPC,
--     not a member-facing RPC). It nulls feedback's free-text `comment`
--     (ratings and tags stay, so get_feedback_aggregate() keeps working),
--     deletes profile_private (onboarding answers, agent summary/
--     preferences, the scout switch, raw social handles - all of ticket
--     002's "owner-only" table in one row), profiles, agent_tokens and
--     push_subscriptions, and returns the list of user ids that are now
--     ready for `supabase.auth.admin.deleteUser()` (lib/account/hard-
--     delete-job.ts) - the one step that must happen outside SQL, since
--     it's a GoTrue admin API call, not a table write. Deleting
--     `auth.users` cascades to `public.users` (ticket 002:
--     `on delete cascade`), which in turn cascades away everything else
--     still linked there (preferences, memberships, notifications,
--     calendar feed tokens, feed_less_types/feed_hides, see_again_picks,
--     scout invites...) - this function only has to handle the handful of
--     tables the ticket calls out by name, because the rest is already
--     `on delete cascade` from `public.users`.
--
--     Three FKs get changed from their ticket-002 default so that cascade
--     doesn't delete data the spec says must survive, anonymized:
--     `events.host_id`, `rsvps.user_id` and `feedback.user_id` all become
--     nullable with `on delete set null` (were `on delete cascade` for
--     rsvps/feedback, plain NOT NULL/no action for host_id, which would
--     have blocked the delete outright). `get_event_going_counts()` never
--     selected `user_id` to begin with, so counts are unaffected; the
--     attendee-listing functions above inner-join `profiles`, so a
--     hard-deleted attendee simply stops appearing once their profile row
--     is gone, same effect as the pending-deletion filter had a moment
--     earlier. The event page falls back to "alguien que ya no está en
--     barrio" for a null host name (lib/events/service.ts), matching the
--     spec's "host que ya no está en barrio" edge case.
--
--     Known, documented gap: a handful of other FKs into `public.users`
--     (role_changes, invites.created_by, approvals.decided_by,
--     reports.reporter_id, waves.created_by, panel removed_by/actor_id,
--     join_requests.decided_by, rsvps.checked_in_by...) are still plain
--     references with no action, so hard-deleting an account that ever
--     created an invite, decided an approval, changed someone's role, or
--     checked someone in would fail at the database level. Out of scope
--     here (would mean touching most of the schema); flagged in
--     docs/tickets/p0g-11-account-deletion.md for a follow-up ticket.

alter table public.users add column if not exists deletion_requested_at timestamptz;

create index if not exists users_deletion_requested_at_idx
  on public.users (deletion_requested_at)
  where deletion_requested_at is not null;

create function public.is_pending_deletion(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.id = p_user_id and u.deletion_requested_at is not null
  );
$$;

revoke all on function public.is_pending_deletion(uuid) from public, anon;
grant execute on function public.is_pending_deletion(uuid) to authenticated;

-- "eliminar mi cuenta" (app/profile/eliminar-cuenta): idempotent (a second
-- call while already pending changes nothing).
create function public.request_account_deletion()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'request_account_deletion requires an authenticated caller';
  end if;

  update public.users
    set deletion_requested_at = now()
    where id = auth.uid() and deletion_requested_at is null;
end;
$$;

revoke all on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

-- Used by both the explicit "cancelar eliminación" button and the silent
-- auto-restore-on-sign-in path (lib/auth/service.ts). Returns whether it
-- actually restored something, so the sign-in flow knows whether to show
-- the "¡ey! recuperamos tu cuenta" screen.
create function public.cancel_account_deletion()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  affected integer;
begin
  if auth.uid() is null then
    raise exception 'cancel_account_deletion requires an authenticated caller';
  end if;

  update public.users
    set deletion_requested_at = null
    where id = auth.uid() and deletion_requested_at is not null;
  get diagnostics affected = row_count;

  return affected > 0;
end;
$$;

revoke all on function public.cancel_account_deletion() from public, anon;
grant execute on function public.cancel_account_deletion() to authenticated;

-- profiles: hide a pending-deletion member from everyone but themself.
-- Same shape as the has_block_between/shares_community_with branch it
-- joins, so every plain-RLS reader of `profiles` (lib/feed/service.ts's
-- host join, lib/approvals/service.ts, lib/events/cohosts.ts, the member
-- profile page, the MCP server's get_week/get_event) gets this for free.
drop policy "profiles read own or shared community" on public.profiles;

create policy "profiles read own or shared community"
  on public.profiles for select
  to authenticated
  using (
    user_id = auth.uid()
    or (
      public.shares_community_with(auth.uid(), user_id)
      and not public.has_block_between(auth.uid(), user_id)
      and not public.is_pending_deletion(user_id)
    )
  );

-- get_event_attendees / get_checkin_guest_list / get_mutual_see_again all
-- bypass RLS on purpose (security definer); each gets the same filter
-- added. create or replace, not an edit to the migrations that defined
-- them, same convention the cancelled-event visibility and cohost-block
-- migrations already followed.

create or replace function public.get_event_attendees(p_event_id uuid)
returns table (user_id uuid, first_name text)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, split_part(coalesce(p.display_name, ''), ' ', 1)
  from public.rsvps r
  join public.profiles p on p.user_id = r.user_id
  where r.event_id = p_event_id
    and r.status = 'going'
    and r.user_id <> auth.uid()
    and not public.has_block_between(auth.uid(), r.user_id)
    and not public.is_pending_deletion(r.user_id)
    and exists (
      select 1 from public.rsvps caller_r
      where caller_r.event_id = p_event_id and caller_r.user_id = auth.uid() and caller_r.status = 'going'
    );
$$;

grant execute on function public.get_event_attendees(uuid) to authenticated;

create or replace function public.get_mutual_see_again(p_event_id uuid)
returns table (user_id uuid, first_name text)
language sql
stable
security definer
set search_path = public
as $$
  select mine.ratee_id, split_part(coalesce(p.display_name, ''), ' ', 1)
  from public.see_again_picks mine
  join public.see_again_picks theirs
    on theirs.event_id = mine.event_id
   and theirs.rater_id = mine.ratee_id
   and theirs.ratee_id = mine.rater_id
  join public.profiles p on p.user_id = mine.ratee_id
  where mine.event_id = p_event_id
    and mine.rater_id = auth.uid()
    and not public.is_pending_deletion(mine.ratee_id);
$$;

grant execute on function public.get_mutual_see_again(uuid) to authenticated;

create or replace function public.get_checkin_guest_list(p_event_id uuid)
returns table (
  rsvp_id uuid,
  user_id uuid,
  display_name text,
  checked_in_at timestamptz,
  check_in_method text,
  no_show boolean,
  no_show_source text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés ver la lista de este plan';
  end if;

  return query
    select
      r.id,
      r.user_id,
      coalesce(p.display_name, ''),
      r.checked_in_at,
      r.check_in_method,
      (ns.rsvp_id is not null and ns.cleared_at is null),
      case when ns.rsvp_id is not null and ns.cleared_at is null then ns.source else null end
    from public.rsvps r
    join public.profiles p on p.user_id = r.user_id
    left join public.rsvp_no_shows ns on ns.rsvp_id = r.id
    where r.event_id = p_event_id
      and r.status = 'going'
      and not public.has_block_between(caller, r.user_id)
      and not public.is_pending_deletion(r.user_id)
    order by p.display_name nulls last;
end;
$$;

revoke execute on function public.get_checkin_guest_list(uuid) from public, anon;
grant execute on function public.get_checkin_guest_list(uuid) to authenticated;

create or replace function public.get_panel_members(p_community_id uuid, p_search text default null, p_limit integer default 100)
returns table (user_id uuid, display_name text, role public.member_role, joined_at timestamptz, suspended_until timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not public.is_organizer_or_admin(p_community_id, caller) then
    raise exception 'el panel es solo para organizadores y admins';
  end if;

  return query
    select m.user_id, coalesce(p.display_name, ''), m.role, m.created_at,
           case when m.suspended_until > now() then m.suspended_until else null end
    from public.memberships m
    left join public.profiles p on p.user_id = m.user_id
    where m.community_id = p_community_id
      and not public.is_pending_deletion(m.user_id)
      and (nullif(btrim(coalesce(p_search, '')), '') is null
           or p.display_name ilike '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    order by (m.role = 'admin') desc, (m.role = 'organizer') desc, p.display_name nulls last
    limit least(greatest(coalesce(p_limit, 100), 1), 200);
end;
$$;

revoke execute on function public.get_panel_members(uuid, text, integer) from public, anon;
grant execute on function public.get_panel_members(uuid, text, integer) to authenticated;

-- FK changes: anonymize-but-keep for RSVPs/attendance and feedback, and let
-- a hosted event outlive its host. Each was `not null` - dropped so the
-- `on delete set null` action has somewhere to put the null.
alter table public.events alter column host_id drop not null;
alter table public.events drop constraint events_host_id_fkey;
alter table public.events add constraint events_host_id_fkey
  foreign key (host_id) references public.users (id) on delete set null;

alter table public.rsvps alter column user_id drop not null;
alter table public.rsvps drop constraint rsvps_user_id_fkey;
alter table public.rsvps add constraint rsvps_user_id_fkey
  foreign key (user_id) references public.users (id) on delete set null;

alter table public.feedback alter column user_id drop not null;
alter table public.feedback drop constraint feedback_user_id_fkey;
alter table public.feedback add constraint feedback_user_id_fkey
  foreign key (user_id) references public.users (id) on delete set null;

-- The hard-delete job. service_role only, like resync_imported_event();
-- idempotent by construction, since the `due` set is recomputed from
-- `deletion_requested_at` each call and a user who was already fully
-- deleted (auth.users gone, cascaded away public.users) can never match it
-- again. A partial failure (e.g. the TS layer's admin.deleteUser() call
-- fails after this function already ran) is also safe to retry: every
-- statement below is itself a no-op on a row that is already gone.
create function public.hard_delete_due_accounts(p_now timestamptz default now())
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  due_ids uuid[];
begin
  select coalesce(array_agg(id), '{}'::uuid[]) into due_ids
  from public.users
  where deletion_requested_at is not null
    and deletion_requested_at <= p_now - interval '14 days';

  if array_length(due_ids, 1) is null then
    return '{}'::uuid[];
  end if;

  -- Feedback text only; rating/host_rating/tags stay so
  -- get_feedback_aggregate() keeps working for the people who ran the plan.
  update public.feedback
    set comment = null
    where user_id = any(due_ids) and comment is not null;

  -- Owner-only account data (ticket 002): zones, availability, agent
  -- summary/preferences, the scout switch, raw social handles.
  delete from public.profile_private where user_id = any(due_ids);
  delete from public.profiles where user_id = any(due_ids);
  delete from public.agent_tokens where user_id = any(due_ids);
  delete from public.push_subscriptions where user_id = any(due_ids);

  return due_ids;
end;
$$;

revoke all on function public.hard_delete_due_accounts(timestamptz) from public, anon, authenticated;
grant execute on function public.hard_delete_due_accounts(timestamptz) to service_role;
