import { describe, expect, it } from "vitest";
import {
  GOING_CONFIRMATION_WINDOW_MS,
  WAITLIST_OFFER_WINDOW_MS,
  goingConfirmationDeadline,
  goingConfirmationTimeoutOutcome,
  isDueForGoingConfirmation,
  isPastDeadline,
  nextWaitlistCandidate,
  offersToCreate,
  runWaitlistSyncPass,
  waitlistOfferDeadline,
  type WaitlistSyncState,
} from "./rules";

describe("nextWaitlistCandidate", () => {
  it("picks the lowest waitlist_position with no pending offer", () => {
    const queue = [
      { rsvpId: "c", waitlistPosition: 3, hasPendingOffer: false },
      { rsvpId: "a", waitlistPosition: 1, hasPendingOffer: true },
      { rsvpId: "b", waitlistPosition: 2, hasPendingOffer: false },
    ];
    expect(nextWaitlistCandidate(queue)?.rsvpId).toBe("b");
  });

  it("returns null when the queue is empty or everyone already has a pending offer", () => {
    expect(nextWaitlistCandidate([])).toBeNull();
    expect(nextWaitlistCandidate([{ rsvpId: "a", waitlistPosition: 1, hasPendingOffer: true }])).toBeNull();
  });
});

describe("offersToCreate", () => {
  it("is the free capacity after going seats and pending offers", () => {
    expect(offersToCreate(10, 7, 1)).toBe(2);
  });

  it("never goes negative", () => {
    expect(offersToCreate(10, 10, 2)).toBe(0);
    expect(offersToCreate(10, 12, 0)).toBe(0);
  });
});

describe("isPastDeadline / waitlistOfferDeadline / goingConfirmationDeadline", () => {
  it("is exactly 6h for an offer and 4h for a confirmation", () => {
    const offeredAt = new Date("2026-12-14T10:00:00Z");
    expect(waitlistOfferDeadline(offeredAt).toISOString()).toBe("2026-12-14T16:00:00.000Z");
    expect(waitlistOfferDeadline(offeredAt).getTime() - offeredAt.getTime()).toBe(WAITLIST_OFFER_WINDOW_MS);

    const sentAt = new Date("2026-12-14T10:00:00Z");
    expect(goingConfirmationDeadline(sentAt).toISOString()).toBe("2026-12-14T14:00:00.000Z");
    expect(goingConfirmationDeadline(sentAt).getTime() - sentAt.getTime()).toBe(GOING_CONFIRMATION_WINDOW_MS);
  });

  it("is past only at or after the deadline, never strictly before", () => {
    const deadline = "2026-12-14T16:00:00.000Z";
    expect(isPastDeadline(deadline, new Date("2026-12-14T15:59:59.999Z"))).toBe(false);
    expect(isPastDeadline(deadline, new Date("2026-12-14T16:00:00.000Z"))).toBe(true);
    expect(isPastDeadline(deadline, new Date("2026-12-14T16:00:00.001Z"))).toBe(true);
  });
});

describe("isDueForGoingConfirmation", () => {
  const now = new Date("2026-12-14T10:00:00Z");

  it("is due only inside the 24h window before start, with a waitlist, and only once", () => {
    expect(isDueForGoingConfirmation({ startAtIso: "2026-12-15T09:59:00Z", now, hasWaitlist: true, alreadyPrompted: false })).toBe(true);
    expect(isDueForGoingConfirmation({ startAtIso: "2026-12-15T10:01:00Z", now, hasWaitlist: true, alreadyPrompted: false })).toBe(false);
  });

  it("is never due with no waitlist (spec 3.9: no seat pressure, don't bother anyone)", () => {
    expect(isDueForGoingConfirmation({ startAtIso: "2026-12-15T09:00:00Z", now, hasWaitlist: false, alreadyPrompted: false })).toBe(false);
  });

  it("is never due twice for the same rsvp", () => {
    expect(isDueForGoingConfirmation({ startAtIso: "2026-12-15T09:00:00Z", now, hasWaitlist: true, alreadyPrompted: true })).toBe(false);
  });

  it("is never due for a plan that has already started", () => {
    expect(isDueForGoingConfirmation({ startAtIso: "2026-12-14T09:00:00Z", now, hasWaitlist: true, alreadyPrompted: false })).toBe(false);
  });
});

describe("goingConfirmationTimeoutOutcome", () => {
  it("demotes to maybe only when the plan still has a waitlist at that exact moment", () => {
    expect(goingConfirmationTimeoutOutcome(true)).toBe("expired_to_maybe");
    expect(goingConfirmationTimeoutOutcome(false)).toBe("expired_kept");
  });
});

describe("runWaitlistSyncPass", () => {
  const baseState: WaitlistSyncState = {
    maxPeople: 2,
    goingCount: 1,
    seats: [
      { rsvpId: "a", waitlistPosition: 1 },
      { rsvpId: "b", waitlistPosition: 2 },
    ],
    offers: [],
  };

  it("offers the one free seat to the earliest-queued person", () => {
    const result = runWaitlistSyncPass(baseState, 1000);
    expect(result.offersCreated).toEqual(["a"]);
    expect(result.offersExpired).toEqual([]);
    expect(result.state.offers).toHaveLength(1);
    expect(result.state.offers[0]).toMatchObject({ rsvpId: "a", status: "pending" });
  });

  it("creates nothing when every free seat already has a pending offer (one sync pass)", () => {
    const first = runWaitlistSyncPass(baseState, 1000);
    const second = runWaitlistSyncPass(first.state, 1000 + 1000);
    expect(second.offersCreated).toEqual([]);
    expect(second.offersExpired).toEqual([]);
    expect(second.state).toEqual(first.state);
  });

  it("is idempotent: running the exact same pass twice in a row changes nothing the second time", () => {
    const once = runWaitlistSyncPass(baseState, 5000);
    const twice = runWaitlistSyncPass(once.state, 5000);
    expect(twice).toEqual({ state: once.state, offersCreated: [], offersExpired: [] });
  });

  it("expires an overdue offer, demotes that person to the back, and offers the next one", () => {
    const withOffer = runWaitlistSyncPass(baseState, 0);
    expect(withOffer.offersCreated).toEqual(["a"]);

    const afterExpiry = runWaitlistSyncPass(withOffer.state, WAITLIST_OFFER_WINDOW_MS + 1);
    expect(afterExpiry.offersExpired).toEqual(["a"]);
    // "a" was sent to the back - "b" is now first in line and gets the fresh offer.
    expect(afterExpiry.offersCreated).toEqual(["b"]);
    const aSeat = afterExpiry.state.seats.find((s) => s.rsvpId === "a");
    const bSeat = afterExpiry.state.seats.find((s) => s.rsvpId === "b");
    expect(aSeat!.waitlistPosition).toBeGreaterThan(bSeat!.waitlistPosition);
  });

  it("never creates more offers than there are free seats, even with a longer queue", () => {
    const state: WaitlistSyncState = {
      maxPeople: 5,
      goingCount: 4,
      seats: [
        { rsvpId: "a", waitlistPosition: 1 },
        { rsvpId: "b", waitlistPosition: 2 },
        { rsvpId: "c", waitlistPosition: 3 },
      ],
      offers: [],
    };
    const result = runWaitlistSyncPass(state, 0);
    expect(result.offersCreated).toEqual(["a"]);
    expect(result.state.offers.filter((o) => o.status === "pending")).toHaveLength(1);
  });
});
