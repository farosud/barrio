-- Ticket 006: basic report entry point on an event. Reports stay
-- reporter-only to read (ticket 002's existing select policy); this adds
-- the insert side so a member can file one. No moderation queue yet
-- (reports queue and moderation actions beyond removing an event are
-- P0b basic admin, per docs/tickets/007-approval-queue.md's out of scope).
create policy "reports insert own report"
  on public.reports for insert
  to authenticated
  with check (reporter_id = auth.uid());
