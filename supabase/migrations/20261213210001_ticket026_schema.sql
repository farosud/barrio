-- Ticket 026: automatic trusted-host promotion - schema.
--
-- 1. communities.trusted_host_promotion: 'auto' (spec 3.5: runs nightly) or
--    'manual' (nobody is promoted automatically). Default 'auto', as in the spec.
-- 2. role_changes can now record a change made by the system: actor_user_id
--    is nullable and `automatic` says so. A row must have an actor or be
--    automatic, so a person-made change is still always attributed.
-- 3. reports.upheld: whether the organizer who resolved a report confirmed it
--    ("no upheld reports" blocks promotion; an upheld safety report demotes).
--    null until resolved.

alter table public.communities
  add column trusted_host_promotion text not null default 'auto',
  add constraint communities_trusted_host_promotion_check check (trusted_host_promotion in ('auto', 'manual'));

alter table public.role_changes
  alter column actor_user_id drop not null,
  add column automatic boolean not null default false,
  add constraint role_changes_actor_or_automatic check (actor_user_id is not null or automatic);

alter table public.reports
  add column upheld boolean;
