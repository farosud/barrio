import type { createClient } from "@/lib/supabase/server";
import type { EventType } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type HostedRole = "host" | "cohost";

export type HostedEventStatus = "pending_approval" | "published" | "rejected" | "cancelled";

export type HostedEvent = {
  id: string;
  title: string;
  type: EventType;
  startAt: string;
  status: HostedEventStatus;
  role: HostedRole;
  /** true when the plan is one of a weekly series (repeat_group_id set). */
  inSeries: boolean;
};

export type HostedPlans = {
  /** Proposed but not yet approved (future or not). */
  pending: HostedEvent[];
  /** Published and still to come, soonest first. */
  upcoming: HostedEvent[];
  /** Already happened, or cancelled / rejected; most recent first. */
  past: HostedEvent[];
};

type HostedRow = {
  id: string;
  title: string;
  type: EventType;
  start_at: string;
  status: HostedEventStatus;
  host_id: string;
  repeat_group_id: string | null;
};

/** Splits a flat list of hosted plans into the three groups "mis planes" shows. Pure so it is easy to test. */
export function splitHostedPlans(events: HostedEvent[], now: Date): HostedPlans {
  const nowMs = now.getTime();
  const pending: HostedEvent[] = [];
  const upcoming: HostedEvent[] = [];
  const past: HostedEvent[] = [];
  for (const event of events) {
    const startMs = new Date(event.startAt).getTime();
    if (event.status === "pending_approval" && startMs >= nowMs) pending.push(event);
    else if (event.status === "published" && startMs >= nowMs) upcoming.push(event);
    else past.push(event);
  }
  pending.sort((a, b) => a.startAt.localeCompare(b.startAt));
  upcoming.sort((a, b) => a.startAt.localeCompare(b.startAt));
  past.sort((a, b) => b.startAt.localeCompare(a.startAt));
  return { pending, upcoming, past };
}

/**
 * Plans the user hosts or co-hosts in one community, in every status, split
 * into pending approval / upcoming / past. Plain RLS reads: a host and a
 * co-host can see their own pending, rejected and cancelled plans.
 */
export async function listHostedPlans(
  supabase: SupabaseServerClient,
  userId: string,
  communityId: string,
  now: Date = new Date(),
): Promise<HostedPlans> {
  const columns = "id, title, type, start_at, status, host_id, repeat_group_id";
  const [hostedResult, cohostResult] = await Promise.all([
    supabase.from("events").select(columns).eq("community_id", communityId).eq("host_id", userId),
    supabase.from("event_cohosts").select("event_id").eq("user_id", userId),
  ]);
  if (hostedResult.error) throw new Error(hostedResult.error.message);
  if (cohostResult.error) throw new Error(cohostResult.error.message);

  const hostedRows = (hostedResult.data ?? []) as HostedRow[];
  const hostedIds = new Set(hostedRows.map((row) => row.id));
  const cohostIds = ((cohostResult.data ?? []) as { event_id: string }[])
    .map((row) => row.event_id)
    .filter((id) => !hostedIds.has(id));

  let cohostRows: HostedRow[] = [];
  if (cohostIds.length > 0) {
    const { data, error } = await supabase.from("events").select(columns).eq("community_id", communityId).in("id", cohostIds);
    if (error) throw new Error(error.message);
    cohostRows = (data ?? []) as HostedRow[];
  }

  const toEvent = (row: HostedRow, role: HostedRole): HostedEvent => ({
    id: row.id,
    title: row.title,
    type: row.type,
    startAt: row.start_at,
    status: row.status,
    role,
    inSeries: Boolean(row.repeat_group_id),
  });

  return splitHostedPlans(
    [...hostedRows.map((row) => toEvent(row, "host")), ...cohostRows.map((row) => toEvent(row, "cohost"))],
    now,
  );
}
