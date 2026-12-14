import { describe, expect, it } from "vitest";
import { splitHostedPlans, type HostedEvent } from "./hosted";

const NOW = new Date("2026-12-14T12:00:00Z");

function plan(id: string, startAt: string, status: HostedEvent["status"]): HostedEvent {
  return { id, title: id, type: "casual_meetup", startAt, status, role: "host", inSeries: false };
}

describe("splitHostedPlans", () => {
  it("separates pending approval, upcoming and past, each in the right order", () => {
    const result = splitHostedPlans(
      [
        plan("later", "2026-12-20T20:00:00Z", "published"),
        plan("soon", "2026-12-15T20:00:00Z", "published"),
        plan("pending", "2026-12-18T20:00:00Z", "pending_approval"),
        plan("old", "2026-12-01T20:00:00Z", "published"),
        plan("older", "2026-11-01T20:00:00Z", "published"),
      ],
      NOW,
    );
    expect(result.pending.map((e) => e.id)).toEqual(["pending"]);
    expect(result.upcoming.map((e) => e.id)).toEqual(["soon", "later"]);
    expect(result.past.map((e) => e.id)).toEqual(["old", "older"]);
  });

  it("puts cancelled and rejected plans in past even when they are in the future", () => {
    const result = splitHostedPlans(
      [plan("cancelled", "2026-12-20T20:00:00Z", "cancelled"), plan("rejected", "2026-12-21T20:00:00Z", "rejected")],
      NOW,
    );
    expect(result.upcoming).toEqual([]);
    expect(result.pending).toEqual([]);
    expect(result.past.map((e) => e.id)).toEqual(["rejected", "cancelled"]);
  });

  it("treats a pending plan whose start already passed as past", () => {
    const result = splitHostedPlans([plan("stale", "2026-12-01T20:00:00Z", "pending_approval")], NOW);
    expect(result.pending).toEqual([]);
    expect(result.past.map((e) => e.id)).toEqual(["stale"]);
  });
});
