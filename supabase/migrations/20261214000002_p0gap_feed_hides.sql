-- P0 gap: feed controls (spec 3.7, "no me interesa" and "ocultar host",
-- all reversible in perfil). One owner-only table, plain RLS, no functions.
create table public.feed_hides (
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('event', 'host')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id),
  constraint feed_hides_not_self check (kind <> 'host' or target_id <> user_id)
);

alter table public.feed_hides enable row level security;

create policy "feed_hides read own rows"
  on public.feed_hides for select
  to authenticated
  using (user_id = auth.uid());

create policy "feed_hides insert own rows"
  on public.feed_hides for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "feed_hides delete own rows"
  on public.feed_hides for delete
  to authenticated
  using (user_id = auth.uid());

revoke all on public.feed_hides from anon;
