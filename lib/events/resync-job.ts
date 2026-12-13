// Link-import re-sync (spec 3.6): every ~6 hours, until the plan starts,
// re-read the public page an imported plan came from and pull in a changed
// start or end time. Same shape as the other jobs: a service-role client in,
// idempotent (resync_imported_event() writes nothing when the page hasn't
// moved), and the fetch is injectable so tests never touch a real site.
import type { SupabaseClient } from "@supabase/supabase-js";
import { importEventFromUrl, type FetchLike } from "./link-import";

/** Slightly under 6h so the hourly runner reaches each plan every 6th run instead of drifting to 7. */
export const RESYNC_INTERVAL_MS = 5.5 * 60 * 60 * 1000;
export const RESYNC_BATCH = 20;
const CONCURRENCY = 5;
const FETCH_TIMEOUT_MS = 6000;

export type ResyncSummary = { checked: number; changed: number; unchanged: number; failed: number };

type SourceRow = {
  event_id: string;
  events: { source_url: string | null; status: string; start_at: string } | { source_url: string | null; status: string; start_at: string }[] | null;
};

const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

/** An ISO instant, or null when the page gave no time zone (never guess one: it would shift the plan). */
export function toInstant(value: string | null): string | null {
  if (!value || !HAS_OFFSET.test(value.trim())) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const timeboxedFetch: FetchLike = (url) => fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "follow" });

async function resyncOne(supabase: SupabaseClient, eventId: string, sourceUrl: string, now: Date, fetchImpl: FetchLike): Promise<"changed" | "unchanged" | "failed"> {
  const imported = await importEventFromUrl(sourceUrl, fetchImpl);
  const start = imported.ok ? toInstant(imported.data.startAt) : null;
  if (!imported.ok || !start) {
    const reason = imported.ok ? "la página no informa la zona horaria" : imported.reason;
    const { error } = await supabase.from("event_sources").update({ synced_at: now.toISOString(), sync_error: reason }).eq("event_id", eventId);
    if (error) throw new Error(error.message);
    return "failed";
  }
  const { data, error } = await supabase.rpc("resync_imported_event", {
    p_event_id: eventId,
    p_start_at: start,
    p_end_at: toInstant(imported.data.endAt),
    p_raw: imported.data.raw,
    p_now: now.toISOString(),
  });
  if (error) throw new Error(error.message);
  return data === true ? "changed" : "unchanged";
}

export async function resyncImportedEvents(
  supabase: SupabaseClient,
  now: Date = new Date(),
  fetchImpl: FetchLike = timeboxedFetch,
): Promise<ResyncSummary> {
  const dueBefore = new Date(now.getTime() - RESYNC_INTERVAL_MS).toISOString();
  const { data, error } = await supabase
    .from("event_sources")
    .select("event_id, events!inner(source_url, status, start_at)")
    .not("events.source_url", "is", null)
    .eq("events.status", "published")
    .gt("events.start_at", now.toISOString())
    .or("synced_at.is.null,synced_at.lt." + dueBefore)
    .order("synced_at", { ascending: true, nullsFirst: true })
    .limit(RESYNC_BATCH);
  if (error) throw new Error(error.message);

  const rows = ((data ?? []) as unknown as SourceRow[]).flatMap((row) => {
    const event = Array.isArray(row.events) ? row.events[0] : row.events;
    return event?.source_url ? [{ eventId: row.event_id, url: event.source_url }] : [];
  });

  const summary: ResyncSummary = { checked: rows.length, changed: 0, unchanged: 0, failed: 0 };
  for (let i = 0; i < rows.length; i += CONCURRENCY) {
    const results = await Promise.all(rows.slice(i, i + CONCURRENCY).map((row) => resyncOne(supabase, row.eventId, row.url, now, fetchImpl)));
    for (const result of results) summary[result] += 1;
  }
  return summary;
}
