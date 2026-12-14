import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type SeriesStatus = "pending_approval" | "published" | "rejected" | "cancelled";

export type SeriesDate = { id: string; startAt: string; status: SeriesStatus };

/** Statuses a plan can still be cancelled from (mirrors EDITABLE_STATUSES on the plan page). */
const CANCELLABLE_STATUSES: ReadonlySet<SeriesStatus> = new Set(["pending_approval", "published"]);

/**
 * Every date of a weekly series, oldest first (the rows share a repeat_group_id).
 * Plain RLS read: guests only get the published dates, whoever manages the plan gets all of them.
 */
export async function listSeriesDates(supabase: SupabaseServerClient, communityId: string, repeatGroupId: string): Promise<SeriesDate[]> {
  const { data, error } = await supabase
    .from("events")
    .select("id, start_at, status")
    .eq("community_id", communityId)
    .eq("repeat_group_id", repeatGroupId)
    .order("start_at", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; start_at: string; status: SeriesStatus }[]).map((row) => ({
    id: row.id,
    startAt: row.start_at,
    status: row.status,
  }));
}

/** The dates "cancelar toda la serie" acts on: still to come and not already cancelled or rejected. Past dates stay as they were. */
export function cancellableSeriesDates(dates: SeriesDate[], now: Date): SeriesDate[] {
  return dates.filter((date) => CANCELLABLE_STATUSES.has(date.status) && new Date(date.startAt).getTime() >= now.getTime());
}
