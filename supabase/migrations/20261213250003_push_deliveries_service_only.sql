-- Security advisor (sec-01c): notification_push_deliveries is service role only.
--
-- The advisor reports "RLS enabled, no policy" (INFO) on this table. That is
-- the intent: the push job (pnpm job:push) is the only reader and writer, it
-- runs as service_role, and service_role bypasses row level security. Members
-- and anon must never see which devices were notified.
--
-- Already true since ticket 024: RLS on, no table grants for anon or
-- authenticated. This migration re-states the grants (safe to run twice),
-- adds an explicit deny-all policy so the intent is visible and the advisor's
-- "no policy" finding clears, and documents the table.

alter table public.notification_push_deliveries enable row level security;
revoke all on table public.notification_push_deliveries from public, anon, authenticated;

drop policy if exists "push deliveries are service role only" on public.notification_push_deliveries;
create policy "push deliveries are service role only"
  on public.notification_push_deliveries
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.notification_push_deliveries is
  'Push delivery ledger. Service role only (pnpm job:push): no grants for anon or authenticated, and a deny-all policy. See docs/tickets/sec-01-function-grants.md.';
