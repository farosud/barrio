-- Ticket 020: QR check-in and attendance - schema.
--
-- Attendance lives directly on rsvps rather than a new rsvp_status value:
-- a checked-in "going" RSVP stays 'going'. Ticket 022 (reliability) reads
-- checked_in_at.
--
-- Members cannot write these columns themselves: public.rsvps has no
-- insert/update row level security policy for `authenticated` at all (see
-- 20261212210007_rls_policies.sql - only a "select own or managed event"
-- policy exists). Every write to this table goes through a security
-- definer function (set_rsvp(), update_plan(), cancel_plan_cascade(), and
-- now check_in_rsvp()/check_in_by_token()/undo_check_in() below), all of
-- which run as the table owner and bypass RLS entirely. So there is
-- already no RLS gap to close here for checked_in_at/checked_in_by/
-- check_in_method - verified by this ticket's own pgTAP test
-- (checkin_test.sql) rather than adding a redundant policy or trigger.

alter table public.rsvps
  add column checked_in_at timestamptz,
  add column checked_in_by uuid references public.users (id),
  add column check_in_method text check (check_in_method in ('qr', 'manual'));

alter table public.rsvps
  add constraint rsvps_check_in_method_consistency
  check ((checked_in_at is null) = (check_in_method is null));

create index if not exists rsvps_checked_in_event_idx
  on public.rsvps (event_id)
  where checked_in_at is not null;

-- Per-RSVP unguessable secret for "mi entrada"'s QR (>= 192 bits from
-- pgcrypto's CSPRNG - see get_or_create_my_checkin_token() in the next
-- migration). Lazily created, never inserted directly by a client.
create table if not exists public.rsvp_checkin_tokens (
  rsvp_id uuid primary key references public.rsvps (id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now(),
  rotated_at timestamptz
);

alter table public.rsvp_checkin_tokens enable row level security;

-- Only the RSVP's own user may ever read their token row. Deliberately no
-- insert/update/delete policy for anyone - get_or_create_my_checkin_token()
-- (security definer, owned by the table owner) is the only path in, so a
-- direct client insert/update/delete is rejected by RLS by default.
drop policy if exists "rsvp_checkin_tokens read own" on public.rsvp_checkin_tokens;
create policy "rsvp_checkin_tokens read own"
  on public.rsvp_checkin_tokens for select
  to authenticated
  using (
    exists (
      select 1 from public.rsvps r
      where r.id = rsvp_checkin_tokens.rsvp_id
        and r.user_id = auth.uid()
    )
  );
