import { canManageEvent } from "./event-management";

/**
 * Who may send an announcement to a plan's guests (ticket 025, spec 3.5
 * "message guests of own event"): the host, a co-host, or a community
 * organizer/admin - the same set as canManageEvent, mirrored in SQL by
 * manages_event(), which post_event_announcement() re-checks. Its own
 * name for the same reason canCheckIn has one: "can write to the guests"
 * and "can edit the plan" are different questions that P0b happens to
 * answer the same way.
 */
export const canAnnounce = canManageEvent;
