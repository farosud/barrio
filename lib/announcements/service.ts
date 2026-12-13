// Ticket 025: reads and the one write behind host announcements. Everything
// runs as the signed-in member (anon key + session cookie, never the
// service role): event_announcements has a read-only RLS policy (guests
// with a going/maybe RSVP and whoever manages the plan, minus blocks), and
// post_event_announcement() is the only way to write one
// (supabase/migrations/20261213170001_ticket025_announcements.sql).
import type { createClient } from "@/lib/supabase/server";
import { announcementAuthorName } from "./validation";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type EventAnnouncement = {
  id: string;
  authorId: string;
  /** First name only, or a neutral fallback when the reader can't see the author's profile. */
  authorName: string;
  /** Untrusted member text - only ever rendered as plain text. */
  body: string;
  createdAt: string;
};

export const ANNOUNCEMENTS_PAGE_SIZE = 20;

/** The plan's announcements the caller may read, newest first. Empty for anyone who is neither a going/maybe guest nor a manager. */
export async function listEventAnnouncements(
  supabase: SupabaseServerClient,
  eventId: string,
  limit: number = ANNOUNCEMENTS_PAGE_SIZE,
): Promise<EventAnnouncement[]> {
  const { data, error } = await supabase
    .from("event_announcements")
    .select("id, author_id, body, created_at")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as { id: string; author_id: string; body: string; created_at: string }[];
  if (rows.length === 0) return [];

  // Two selects instead of an embedded one, same call as
  // lib/notifications/inbox-service.ts (no generated DB types). profiles
  // RLS already limits this to people who share a community with the
  // caller and have no block with them.
  const authorIds = [...new Set(rows.map((row) => row.author_id))];
  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("user_id, display_name")
    .in("user_id", authorIds);
  if (profilesError) throw new Error(profilesError.message);

  const nameByAuthorId = new Map<string, string | null>();
  for (const profile of profiles ?? []) {
    nameByAuthorId.set(profile.user_id as string, profile.display_name as string | null);
  }

  return rows.map((row) => ({
    id: row.id,
    authorId: row.author_id,
    authorName: announcementAuthorName(nameByAuthorId.get(row.author_id)),
    body: row.body,
    createdAt: row.created_at,
  }));
}

/** How many announcements the caller can still send for this plan in the rolling 24 hours (0 for someone who doesn't manage it). */
export async function getAnnouncementsRemaining(supabase: SupabaseServerClient, eventId: string): Promise<number> {
  const { data, error } = await supabase.rpc("event_announcements_remaining", { p_event_id: eventId });
  if (error) throw new Error(error.message);
  return typeof data === "number" && data > 0 ? data : 0;
}

export type PostAnnouncementResult = { announcementId: string; recipientCount: number; remaining: number };

/** Calls post_event_announcement(); throws with that function's own message when it refuses. */
export async function postEventAnnouncement(
  supabase: SupabaseServerClient,
  eventId: string,
  body: string,
): Promise<PostAnnouncementResult> {
  const { data, error } = await supabase.rpc("post_event_announcement", { p_event_id: eventId, p_body: body }).single();
  if (error) throw new Error(error.message);
  const row = data as { announcement_id: string; recipient_count: number; remaining: number };
  return {
    announcementId: row.announcement_id,
    recipientCount: row.recipient_count,
    remaining: Math.max(0, row.remaining),
  };
}
