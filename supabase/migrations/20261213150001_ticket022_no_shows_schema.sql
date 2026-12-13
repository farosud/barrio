-- Ticket 022: attendance outcomes feed a private reliability score.
--
-- Attendance itself already lives on rsvps.checked_in_at (ticket 020). The
-- only new stored fact is "this going RSVP did not show up", kept in its
-- own table, not as more columns on rsvps, for two reasons: it can carry a
-- tombstone (a host clearing an automatic no-show must not be undone the
-- next time the job runs), and its RLS is narrower than rsvps' own (see
-- below). There is deliberately no stored score: reliability is computed
-- on demand from rsvps + this table (get_my_reliability_outcomes), so
-- there is no per-member aggregate sitting in a table that a policy
-- mistake could expose.
--
-- Semantics (docs/STATUS.md, ticket 022 entry):
--   - source 'auto': mark_due_no_shows() - the check-in window is closed,
--     the RSVP is still 'going' with no check-in, and the host actually ran
--     check-in for the event (at least one RSVP has checked_in_at).
--   - source 'host': a host/co-host/organizer/admin marked the person
--     (mark_no_show), from the moment check-in closes until 24 hours after
--     the plan ends.
--   - cleared_at set: a host said "sí vino". The row stays (tombstone) so
--     the job never re-marks it, and it counts as attended.
create table if not exists public.rsvp_no_shows (
  rsvp_id uuid primary key references public.rsvps (id) on delete cascade,
  source text not null check (source in ('auto', 'host')),
  marked_by uuid references public.users (id),
  marked_at timestamptz not null default now(),
  cleared_at timestamptz,
  cleared_by uuid references public.users (id),
  constraint rsvp_no_shows_marked_by_consistency check ((source = 'host') = (marked_by is not null)),
  constraint rsvp_no_shows_cleared_consistency check ((cleared_at is null) = (cleared_by is null))
);

create index if not exists rsvp_no_shows_active_idx
  on public.rsvp_no_shows (rsvp_id)
  where cleared_at is null;

alter table public.rsvp_no_shows enable row level security;

-- Readable by the member it is about (so "te marcaron como ausente" is
-- never a secret from them) and by whoever manages the event (the host's
-- guest list). Nobody else - not other attendees, not other organizers.
-- No insert/update/delete policies at all: every write goes through the
-- security definer functions in the next migration.
drop policy if exists "rsvp_no_shows read own or managed event" on public.rsvp_no_shows;
create policy "rsvp_no_shows read own or managed event"
  on public.rsvp_no_shows for select
  to authenticated
  using (
    exists (
      select 1 from public.rsvps r
      where r.id = rsvp_no_shows.rsvp_id
        and (r.user_id = auth.uid() or public.manages_event(r.event_id, auth.uid()))
    )
  );
