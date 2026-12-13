-- Ticket 016: unify report categories (event reports and person reports
-- used two different ad hoc sets - lib/events/labels.ts's REPORT_REASONS
-- was 'spam'/'inapropiado'/'info_falsa'/'otro', ticket 016 asks for
-- exactly unsafe/harassment/misleading plan/spam/other) into one shared
-- constants module (lib/safety/report-reasons.ts) and a matching CHECK
-- constraint - safe to add: no seed data inserts a report, and the one
-- pre-existing pgTAP fixture using the old 'inapropiado' value
-- (supabase/tests/safety_test.sql) is updated to 'harassment' alongside
-- this migration. 'spam' is unchanged in both sets.
alter table public.reports
  add constraint reports_reason_check
  check (reason in ('unsafe', 'harassment', 'misleading_plan', 'spam', 'other'));

-- A status organizers/admins can move a report through - "recibido" is
-- the only one a report starts in; no queue UI reads or sets this yet
-- (that is ticket 023's organizer panel), but ticket 016 needs the column
-- and the update path to exist so "mis reportes" has something to show
-- and the write path is already locked down to the right people.
alter table public.reports
  add column status text not null default 'recibido',
  add constraint reports_status_check
  check (status in ('recibido', 'en_revision', 'resuelto'));

-- No raw UPDATE policy on `reports` for anyone - same shape as every
-- other P0a write path that needs a business rule beyond plain row
-- ownership (here: only an organizer/admin of the report's own
-- community, and only once it has one). A report with no community_id
-- (none of ticket 016's own insert paths leave it null, but ticket 006's
-- older event-report callers could) can never have its status changed by
-- anyone through this function - there is no community to check against.
create function public.set_report_status(p_report_id uuid, p_status text)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  report_row public.reports;
  result_row public.reports;
begin
  if caller is null then
    raise exception 'set_report_status requires an authenticated caller';
  end if;

  if p_status not in ('recibido', 'en_revision', 'resuelto') then
    raise exception 'invalid report status';
  end if;

  select * into report_row from public.reports where id = p_report_id;
  if report_row.id is null then
    raise exception 'report not found';
  end if;

  if report_row.community_id is null or not public.is_organizer_or_admin(report_row.community_id, caller) then
    raise exception 'only an organizer or admin of that community can update this report';
  end if;

  update public.reports set status = p_status where id = p_report_id returning * into result_row;
  return result_row;
end;
$$;

grant execute on function public.set_report_status(uuid, text) to authenticated;
