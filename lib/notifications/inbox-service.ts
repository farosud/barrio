// Reads and the one write behind the in-app inbox (ticket 021). Everything
// runs as the signed-in member (anon key + session cookie, never the
// service role): get_inbox_notifications() / get_unread_notification_count()
// only ever return the caller's own notices, already minus the kinds they
// switched off, and mark_notifications_read() only ever sets read_at on the
// caller's own rows (supabase/migrations/20261213140001_ticket021_inbox.sql).
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { announcementIdFromNotice, eventIdFromPayload, type InboxNotice, type NoticeEvent } from "./inbox";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const INBOX_PAGE_SIZE = 50;

export type InboxEntry = {
  notice: InboxNotice;
  event: NoticeEvent | null;
  /** Only for an 'announcement' notice whose text the member can still read (ticket 025). */
  announcementBody: string | null;
};

/** The member's notices, newest first, each with its related event when they can still read it. */
export async function listInbox(supabase: SupabaseServerClient, limit: number = INBOX_PAGE_SIZE): Promise<InboxEntry[]> {
  const { data, error } = await supabase.rpc("get_inbox_notifications", { p_limit: limit });
  if (error) throw new Error(error.message);

  const notices: InboxNotice[] = ((data ?? []) as {
    id: string;
    type: string;
    payload: Record<string, unknown> | null;
    read_at: string | null;
    created_at: string;
  }[]).map((row) => ({
    id: row.id,
    type: row.type,
    payload: row.payload ?? {},
    readAt: row.read_at,
    createdAt: row.created_at,
  }));

  const eventIds = [...new Set(notices.map((n) => eventIdFromPayload(n.payload)).filter((id): id is string => id !== null))];
  const eventsById = new Map<string, NoticeEvent>();

  if (eventIds.length > 0) {
    // Plain RLS reads: an event the member can no longer see (deleted,
    // hidden by a block, a revoked scout invite) simply isn't returned, and
    // the notice renders without a link. Two selects instead of an embedded
    // one, same call as lib/communities/service.ts (no generated DB types).
    const { data: events, error: eventsError } = await supabase
      .from("events")
      .select("id, title, status, community_id")
      .in("id", eventIds);
    if (eventsError) throw new Error(eventsError.message);

    const communityIds = [...new Set((events ?? []).map((e) => e.community_id as string))];
    const slugByCommunityId = new Map<string, string>();
    if (communityIds.length > 0) {
      const { data: communities, error: communitiesError } = await supabase
        .from("communities")
        .select("id, slug")
        .in("id", communityIds);
      if (communitiesError) throw new Error(communitiesError.message);
      for (const community of communities ?? []) {
        slugByCommunityId.set(community.id as string, community.slug as string);
      }
    }

    for (const event of events ?? []) {
      const communitySlug = slugByCommunityId.get(event.community_id as string);
      if (!communitySlug) continue;
      eventsById.set(event.id as string, {
        id: event.id as string,
        title: event.title as string,
        status: event.status as string,
        communitySlug,
      });
    }
  }

  // Ticket 025: an 'announcement' notice carries the announcement's id, not
  // its text. Plain RLS read again - a text the member may no longer read
  // (a block with the author or the host, an RSVP that is no longer
  // going/maybe) isn't returned, and the notice renders without it.
  const announcementIds = [...new Set(notices.map(announcementIdFromNotice).filter((id): id is string => id !== null))];
  const announcementBodyById = new Map<string, string>();
  if (announcementIds.length > 0) {
    const { data: announcements, error: announcementsError } = await supabase
      .from("event_announcements")
      .select("id, body")
      .in("id", announcementIds);
    if (announcementsError) throw new Error(announcementsError.message);
    for (const announcement of announcements ?? []) {
      announcementBodyById.set(announcement.id as string, announcement.body as string);
    }
  }

  return notices.map((notice) => {
    const eventId = eventIdFromPayload(notice.payload);
    const announcementId = announcementIdFromNotice(notice);
    return {
      notice,
      event: eventId ? (eventsById.get(eventId) ?? null) : null,
      announcementBody: announcementId ? (announcementBodyById.get(announcementId) ?? null) : null,
    };
  });
}

/**
 * The unread badge number for the signed-in member - THE one place every
 * page gets it from (through components/notifications/member-tab-bar.tsx
 * and the feed header's bell). Wrapped in React's cache() so a page that
 * shows it twice (bell + tab bar) still runs one query per request.
 *
 * A failed count is 0, not an error: the badge is decoration on every page
 * of the app, so a signed-out caller or a database hiccup shows no badge
 * rather than taking the whole page down with it.
 */
export const getUnreadCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_unread_notification_count");
  if (error) return 0;
  return typeof data === "number" && data > 0 ? data : 0;
});

/** Marks the given notices read, or everything unread in the inbox when `ids` is null. Returns how many changed. */
export async function markNotificationsRead(supabase: SupabaseServerClient, ids: string[] | null): Promise<number> {
  const { data, error } = await supabase.rpc("mark_notifications_read", { p_ids: ids });
  if (error) throw new Error(error.message);
  return typeof data === "number" ? data : 0;
}
