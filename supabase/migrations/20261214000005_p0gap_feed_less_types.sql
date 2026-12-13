-- P0 gap: "menos de esto" (spec 3.7). A member can ask for fewer plans of one
-- event type; the feed ranks them lower (never hides them), and perfil >
-- ocultos undoes it. Owner-only table, plain RLS, no functions (so nothing
-- new for the definer allowlist).
create table public.feed_less_types (
  user_id uuid not null references public.users (id) on delete cascade,
  event_type public.event_type not null,
  created_at timestamptz not null default now(),
  primary key (user_id, event_type)
);

alter table public.feed_less_types enable row level security;

create policy "feed_less_types read own rows"
  on public.feed_less_types for select
  to authenticated
  using (user_id = auth.uid());

create policy "feed_less_types insert own rows"
  on public.feed_less_types for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "feed_less_types delete own rows"
  on public.feed_less_types for delete
  to authenticated
  using (user_id = auth.uid());

revoke all on public.feed_less_types from anon;
