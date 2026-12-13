-- P0 gap: link-import re-sync every 6 hours (spec 3.6).
--
-- The job (app/api/cron/link-resync, lib/events/resync-job.ts) re-reads the
-- public page of every upcoming imported plan. It only acts when the SOURCE
-- changed since the last sync (the stored startDate/endDate in
-- event_sources.raw_data differ from what the page says now), so a time the
-- host edited by hand is not overwritten by a page that hasn't moved.
--
-- resync_imported_event() is job-only: service_role executes it, nobody
-- else (revoked from public, anon and authenticated).

alter table public.event_sources
  add column synced_at timestamptz,
  add column sync_error text;

create function public.resync_imported_event(
  p_event_id uuid,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_raw jsonb,
  p_now timestamptz default now()
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  ev public.events;
  src public.event_sources;
  source_changed boolean;
  new_end timestamptz;
  time_changed boolean;
begin
  select * into ev from public.events where id = p_event_id for update;
  select * into src from public.event_sources where event_id = p_event_id;
  if ev.id is null or src.event_id is null or ev.status <> 'published' or ev.start_at <= p_now then
    return false;
  end if;

  source_changed :=
    coalesce(p_raw ->> 'startDate', '') is distinct from coalesce(src.raw_data ->> 'startDate', '')
    or coalesce(p_raw ->> 'endDate', '') is distinct from coalesce(src.raw_data ->> 'endDate', '');

  if not source_changed then
    update public.event_sources set synced_at = p_now, sync_error = null where event_id = p_event_id;
    return false;
  end if;

  new_end := case when p_end_at is not null and p_end_at > p_start_at then p_end_at else null end;
  time_changed := p_start_at is distinct from ev.start_at or new_end is distinct from ev.end_at;

  if time_changed then
    update public.events
      set start_at = p_start_at,
          end_at = new_end,
          ics_sequence = ics_sequence + 1,
          updated_at = p_now
      where id = p_event_id
      returning * into ev;

    insert into public.notifications (user_id, type, payload, dedupe_key)
    select r.user_id, 'event_changed',
           jsonb_build_object('event_id', p_event_id, 'title', ev.title, 'start_at', ev.start_at),
           'event_changed:' || r.id || ':' || ev.ics_sequence
    from public.rsvps r
    where r.event_id = p_event_id and r.status = 'going'
    on conflict (dedupe_key) do nothing;
  end if;

  update public.event_sources
    set raw_data = p_raw, synced_at = p_now, sync_error = null
    where event_id = p_event_id;

  return time_changed;
end;
$$;

revoke all on function public.resync_imported_event(uuid, timestamptz, timestamptz, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.resync_imported_event(uuid, timestamptz, timestamptz, jsonb, timestamptz) to service_role;
