import type { createClient } from "@/lib/supabase/server";
import { EVENT_TYPE_LABELS } from "@/lib/events/labels";
import type { EventType } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export function isEventType(value: string): value is EventType {
  return Object.prototype.hasOwnProperty.call(EVENT_TYPE_LABELS, value);
}

/** The event types the member asked to see less of ("menos de esto"). */
export async function getLessTypes(supabase: SupabaseServerClient, userId: string): Promise<Set<EventType>> {
  const { data, error } = await supabase.from("feed_less_types").select("event_type").eq("user_id", userId);
  if (error) throw new Error(error.message);
  return new Set(((data ?? []) as { event_type: string }[]).map((row) => row.event_type).filter(isEventType));
}

export async function lessOfType(supabase: SupabaseServerClient, userId: string, type: EventType): Promise<void> {
  const { error } = await supabase.from("feed_less_types").upsert({ user_id: userId, event_type: type }, { ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function restoreType(supabase: SupabaseServerClient, userId: string, type: EventType): Promise<void> {
  const { error } = await supabase.from("feed_less_types").delete().eq("user_id", userId).eq("event_type", type);
  if (error) throw new Error(error.message);
}
