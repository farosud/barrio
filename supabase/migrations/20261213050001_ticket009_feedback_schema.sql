-- Ticket 009: post-event feedback schema. Ticket 002's `feedback` table
-- only had a single 1-5 `rating` and an optional `comment` - this adds a
-- separate host rating and tags, and a new `see_again_picks` table for
-- the private "see again" picks (ticket 009: "private see-again picks ...
-- visible to the other person only when mutual" - a pick is about a
-- specific other attendee, not the event as a whole, so it can't live as
-- a column on `feedback`).
--
-- Ticket 002's own "feedback read own or managed event" policy let a
-- host read every individual feedback row for their event directly - the
-- opposite of ticket 009's "hosts never see individual responses, only
-- aggregates". That policy is replaced here (new migration, not an edit
-- to 20261212210007_rls_policies.sql) with an owner-only one; hosts get
-- aggregates through get_feedback_aggregate() instead
-- (20261213050004_ticket009_feedback_aggregate.sql).

alter table public.feedback
  add column host_rating integer,
  add column tags text[] not null default '{}',
  add constraint feedback_host_rating_range check (host_rating between 1 and 5);

create table public.see_again_picks (
  event_id uuid not null references public.events (id) on delete cascade,
  rater_id uuid not null references public.users (id) on delete cascade,
  ratee_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, rater_id, ratee_id),
  constraint see_again_picks_not_self check (rater_id <> ratee_id)
);

create index see_again_picks_ratee_idx on public.see_again_picks (ratee_id);

alter table public.see_again_picks enable row level security;

-- A pick is private by default - only the person who made it can read it
-- directly. The other person only ever learns about it when it's mutual,
-- through get_mutual_see_again() (security definer, bypasses this).
create policy "see_again_picks read own picks"
  on public.see_again_picks for select
  to authenticated
  using (rater_id = auth.uid());

drop policy "feedback read own or managed event" on public.feedback;

create policy "feedback read own only"
  on public.feedback for select
  to authenticated
  using (user_id = auth.uid());

-- Ticket 009's feedback window: a plan has no definite end if the host
-- never set one (end_at is optional, ticket 006), so a default 3-hour
-- duration stands in - mirrored by FEEDBACK_DEFAULT_DURATION_HOURS in
-- lib/feedback/window.ts, which also mirrors the two constants below
-- (FEEDBACK_WINDOW_HOURS, FEEDBACK_AGGREGATE_DELAY_HOURS). Keep all three
-- pairs in sync.
create function public.event_effective_end_at(p_event_id uuid)
returns timestamptz
language sql
stable
as $$
  select coalesce(e.end_at, e.start_at + interval '3 hours')
  from public.events e
  where e.id = p_event_id;
$$;

-- "Prompt after the event ends, open for 48 hours."
create function public.feedback_window_is_open(p_event_id uuid)
returns boolean
language sql
stable
as $$
  select now() >= public.event_effective_end_at(p_event_id)
     and now() <= public.event_effective_end_at(p_event_id) + interval '48 hours';
$$;
