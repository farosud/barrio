-- Ticket 019: join requests for communities whose access_mode is 'request'.
--
-- Schema only: a status enum, the community's optional question, and the
-- join_requests table. Every write goes through the security definer
-- functions in the next two migrations (request_to_join, decide_join_request,
-- set_join_question) - there is deliberately no INSERT/UPDATE/DELETE policy
-- on join_requests, same pattern as events/approvals (ticket 006) and
-- communities (ticket 017).
create type public.join_request_status as enum ('pending', 'approved', 'declined');

alter table public.communities
  add column join_question text,
  add constraint communities_join_question_length check (join_question is null or char_length(join_question) <= 200);

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  -- The person's answer to the community's own question (communities.join_question), if it has one.
  answer text,
  -- A free note to the organizers.
  note text,
  status public.join_request_status not null default 'pending',
  decided_by uuid references public.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint join_requests_answer_length check (answer is null or char_length(answer) <= 500),
  constraint join_requests_note_length check (note is null or char_length(note) <= 500)
);

-- At most one pending request per person per community: the duplicate guard
-- request_to_join() relies on (it also catches the unique_violation, so two
-- simultaneous taps can't both insert).
create unique index join_requests_one_pending_idx
  on public.join_requests (community_id, user_id)
  where status = 'pending';

create index join_requests_community_status_idx on public.join_requests (community_id, status);
create index join_requests_user_id_idx on public.join_requests (user_id);

alter table public.join_requests enable row level security;

-- A person reads only their own requests. Organizers and admins read the
-- queue through list_join_requests(), which also hides the requests of
-- anyone the caller has a block with - a plain "organizers can select"
-- policy here would bypass that.
create policy "join_requests read own"
  on public.join_requests for select
  to authenticated
  using (user_id = auth.uid());
