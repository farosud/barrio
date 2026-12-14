// Pure mirror of the decision rules inside
// supabase/migrations/20261214160001_p0g14_waitlist_claims.sql's
// sync_event_waitlist() and run_waitlist_cron() - same role as lib/policy
// mirroring the SQL permission functions (e.g. canManageEvent() next to
// manages_event()). The SQL is the authoritative, transactional version
// (pgTAP tests it end to end); this file exists so the queue-order and
// timeout rules themselves can be unit tested without a database.
//
// Windows (mirrored as `interval '6 hours'` / `interval '4 hours'` /
// `interval '24 hours'` in the SQL):
export const WAITLIST_OFFER_WINDOW_MS = 6 * 60 * 60 * 1000;
export const GOING_CONFIRMATION_WINDOW_MS = 4 * 60 * 60 * 1000;
export const GOING_CONFIRMATION_LEAD_MS = 24 * 60 * 60 * 1000;

export type WaitlistQueueEntry = {
  rsvpId: string;
  /** Lower is earlier - rsvps.waitlist_position. */
  waitlistPosition: number;
  hasPendingOffer: boolean;
};

/**
 * The earliest-queued waitlisted member with no pending offer right now,
 * or null if everyone already has one (or the queue is empty). Mirrors
 * sync_event_waitlist()'s candidate select (`... and not exists (pending
 * offer) order by waitlist_position asc`).
 */
export function nextWaitlistCandidate(queue: readonly WaitlistQueueEntry[]): WaitlistQueueEntry | null {
  const eligible = queue.filter((entry) => !entry.hasPendingOffer);
  if (eligible.length === 0) return null;
  return [...eligible].sort((a, b) => a.waitlistPosition - b.waitlistPosition)[0];
}

/**
 * How many new offers a sync pass should create right now. Never negative -
 * a plan already fully covered (going + pending offers >= max_people) needs
 * none. Mirrors sync_event_waitlist()'s `to_create`.
 */
export function offersToCreate(maxPeople: number, goingCount: number, pendingOfferCount: number): number {
  return Math.max(0, maxPeople - goingCount - pendingOfferCount);
}

/** True once `deadlineIso` is at or before `now` - used for both a 6h offer and a 4h confirmation window. */
export function isPastDeadline(deadlineIso: string, now: Date): boolean {
  return new Date(deadlineIso).getTime() <= now.getTime();
}

export function waitlistOfferDeadline(offeredAt: Date): Date {
  return new Date(offeredAt.getTime() + WAITLIST_OFFER_WINDOW_MS);
}

export function goingConfirmationDeadline(sentAt: Date): Date {
  return new Date(sentAt.getTime() + GOING_CONFIRMATION_WINDOW_MS);
}

/**
 * Whether a going RSVP should be asked "¿seguís yendo?" right now - 24h (or
 * less, given hourly cron granularity - see docs/tickets/p0g-14-waitlist-
 * claims.md) before the plan starts, only when it has a nonempty waitlist
 * (spec 3.9: no seat pressure, don't bother anyone), and only once ever per
 * rsvp. Mirrors run_waitlist_cron()'s prompt-creation query.
 */
export function isDueForGoingConfirmation(args: {
  startAtIso: string;
  now: Date;
  hasWaitlist: boolean;
  alreadyPrompted: boolean;
}): boolean {
  if (args.alreadyPrompted || !args.hasWaitlist) return false;
  const msUntilStart = new Date(args.startAtIso).getTime() - args.now.getTime();
  return msUntilStart > 0 && msUntilStart <= GOING_CONFIRMATION_LEAD_MS;
}

/**
 * What an unanswered "¿seguís yendo?" becomes once its 4h window passes.
 * Spec 3.9: only demotes "going" to "maybe" if the plan still has a
 * waitlist at that exact moment; otherwise there is no seat pressure and
 * nothing changes. Mirrors run_waitlist_cron()'s expiry step.
 */
export function goingConfirmationTimeoutOutcome(hasWaitlistNow: boolean): "expired_to_maybe" | "expired_kept" {
  return hasWaitlistNow ? "expired_to_maybe" : "expired_kept";
}

// --- A small pure simulation, for idempotency tests --------------------
//
// The two pieces above (nextWaitlistCandidate, offersToCreate) are composed
// here into one pass over a plan's queue, in-memory, with the exact same
// two steps sync_event_waitlist() runs in SQL: expire anything overdue
// (sending it to the back of the line) then top up. Calling this twice in
// a row with the same `now` must be a no-op the second time - see
// lib/waitlist/rules.test.ts.

export type SimulatedOffer = { rsvpId: string; status: "pending" | "expired" | "cancelled" | "claimed"; expiresAtMs: number };
export type SimulatedSeat = { rsvpId: string; waitlistPosition: number };

export type WaitlistSyncState = {
  maxPeople: number;
  goingCount: number;
  /** Waitlisted RSVPs, in their current queue order. */
  seats: SimulatedSeat[];
  offers: SimulatedOffer[];
};

export type WaitlistSyncOutcome = { state: WaitlistSyncState; offersCreated: string[]; offersExpired: string[] };

/** One sync_event_waitlist() pass, purely in memory. */
export function runWaitlistSyncPass(state: WaitlistSyncState, nowMs: number): WaitlistSyncOutcome {
  let seats = state.seats.map((seat) => ({ ...seat }));
  const offers = state.offers.map((offer) => ({ ...offer }));
  const offersExpired: string[] = [];
  const offersCreated: string[] = [];

  // Step 1: expire anything overdue, demote to the back of the queue.
  for (const offer of offers) {
    if (offer.status === "pending" && offer.expiresAtMs <= nowMs) {
      offer.status = "expired";
      offersExpired.push(offer.rsvpId);
      const backPosition = Math.max(0, ...seats.map((s) => s.waitlistPosition)) + 1;
      seats = seats.map((seat) => (seat.rsvpId === offer.rsvpId ? { ...seat, waitlistPosition: backPosition } : seat));
    }
  }

  // Step 2: top up for any free seat.
  const pendingCount = offers.filter((o) => o.status === "pending").length;
  const toCreate = offersToCreate(state.maxPeople, state.goingCount, pendingCount);
  const queue: WaitlistQueueEntry[] = seats.map((seat) => ({
    rsvpId: seat.rsvpId,
    waitlistPosition: seat.waitlistPosition,
    hasPendingOffer: offers.some((o) => o.rsvpId === seat.rsvpId && o.status === "pending"),
  }));

  let remaining = toCreate;
  let candidates = queue;
  while (remaining > 0) {
    const next = nextWaitlistCandidate(candidates);
    if (!next) break;
    offers.push({ rsvpId: next.rsvpId, status: "pending", expiresAtMs: nowMs + WAITLIST_OFFER_WINDOW_MS });
    offersCreated.push(next.rsvpId);
    candidates = candidates.map((entry) => (entry.rsvpId === next.rsvpId ? { ...entry, hasPendingOffer: true } : entry));
    remaining -= 1;
  }

  return { state: { ...state, seats, offers }, offersCreated, offersExpired };
}
