import type { createClient } from "@/lib/supabase/server";
import { generateCalendarToken, hashCalendarToken } from "./tokens";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type CalendarFeedStatus = {
  hasToken: boolean;
  createdAt: string | null;
  revokedAt: string | null;
};

/** For /profile/calendar: whether a token exists and its state - never the hash, and never the plaintext (which isn't stored anywhere after creation). */
export async function getCalendarFeedStatus(supabase: SupabaseServerClient, userId: string): Promise<CalendarFeedStatus> {
  const { data } = await supabase
    .from("calendar_feed_tokens")
    .select("created_at, revoked_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return { hasToken: false, createdAt: null, revokedAt: null };
  return { hasToken: true, createdAt: data.created_at as string, revokedAt: data.revoked_at as string | null };
}

/**
 * Generates a fresh token, stores only its hash (direct RLS insert/update -
 * own row, no extra invariant, see the 20261213070001 migration), and
 * returns the plaintext once. The old plaintext (if any) stops matching
 * immediately: the feed route only ever looks up the current hash.
 */
export async function rotateCalendarFeedToken(supabase: SupabaseServerClient, userId: string): Promise<string> {
  const token = generateCalendarToken();
  const tokenHash = hashCalendarToken(token);
  const { error } = await supabase
    .from("calendar_feed_tokens")
    .upsert({ user_id: userId, token_hash: tokenHash, created_at: new Date().toISOString(), revoked_at: null }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return token;
}

/** Stamps revoked_at - the feed route checks this and stops serving the old token immediately, with no rotation needed. */
export async function revokeCalendarFeedToken(supabase: SupabaseServerClient, userId: string): Promise<void> {
  const { error } = await supabase
    .from("calendar_feed_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}
