import { canManageEvent } from "./event-management";

/**
 * Who may check in a going RSVP by QR or by name (ticket 020): the exact
 * same set of people who can already edit/cancel the event
 * (canManageEvent - host, co-host, organizer, admin), mirrored in SQL by
 * manages_event(). A distinct name rather than reusing canManageEvent
 * directly at call sites, since "can check someone in" and "can edit this
 * plan" are different questions even though P0b answers them the same
 * way - ticket 022 may need to split them later (e.g. a host who can no
 * longer edit a past plan should probably still be able to check people
 * in up to the window's close).
 */
export const canCheckIn = canManageEvent;
