import type { createClient } from "@/lib/supabase/server";
import { memberLabel } from "@/lib/profile/labels";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type HideKind = "event" | "host";
export type FeedHides = { events: Set<string>; hosts: Set<string> };
export type HiddenItem = { kind: HideKind; targetId: string; label: string };

export async function getFeedHides(supabase: SupabaseServerClient, userId: string): Promise<FeedHides> {
  const { data, error } = await supabase.from("feed_hides").select("kind, target_id").eq("user_id", userId);
  if (error) throw new Error(error.message);
  const hides: FeedHides = { events: new Set(), hosts: new Set() };
  for (const row of (data ?? []) as { kind: HideKind; target_id: string }[]) {
    (row.kind === "event" ? hides.events : hides.hosts).add(row.target_id);
  }
  return hides;
}

/** True when the plan should stay out of the member's feed. */
export function isHidden(hides: FeedHides, event: { id: string; hostId: string }): boolean {
  return hides.events.has(event.id) || hides.hosts.has(event.hostId);
}

export async function hideFromFeed(supabase: SupabaseServerClient, userId: string, kind: HideKind, targetId: string): Promise<void> {
  const { error } = await supabase.from("feed_hides").upsert({ user_id: userId, kind, target_id: targetId }, { ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function unhideFromFeed(supabase: SupabaseServerClient, userId: string, kind: HideKind, targetId: string): Promise<void> {
  const { error } = await supabase.from("feed_hides").delete().eq("user_id", userId).eq("kind", kind).eq("target_id", targetId);
  if (error) throw new Error(error.message);
}

/** For /profile/ocultos: what the member hid, with a plan title or host name. */
export async function listHiddenItems(supabase: SupabaseServerClient, userId: string): Promise<HiddenItem[]> {
  const hides = await getFeedHides(supabase, userId);
  const eventIds = [...hides.events];
  const hostIds = [...hides.hosts];
  const [{ data: events }, { data: hosts }] = await Promise.all([
    eventIds.length ? supabase.from("events").select("id, title").in("id", eventIds) : Promise.resolve({ data: [] }),
    hostIds.length ? supabase.from("profiles").select("user_id, display_name").in("user_id", hostIds) : Promise.resolve({ data: [] }),
  ]);
  const titles = new Map(((events ?? []) as { id: string; title: string }[]).map((e) => [e.id, e.title]));
  const names = new Map(((hosts ?? []) as { user_id: string; display_name: string | null }[]).map((p) => [p.user_id, p.display_name]));
  return [
    ...hostIds.map((id) => ({ kind: "host" as const, targetId: id, label: "planes de " + memberLabel(names.get(id)) })),
    ...eventIds.map((id) => ({ kind: "event" as const, targetId: id, label: titles.get(id) ?? "un plan que ya no ves" })),
  ];
}
