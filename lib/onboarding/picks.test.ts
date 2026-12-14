import { describe, expect, it } from "vitest";
import { FIRST_WEEK_PICKS_COUNT, pickFirstWeek } from "./picks";
import type { ScoredFeedEvent } from "@/lib/feed/types";

function event(id: string): ScoredFeedEvent {
  return {
    id,
    type: "casual_meetup",
    title: id,
    startAt: "2026-12-20T19:00:00Z",
    maxPeople: 10,
    locationType: "in_person",
    zone: null,
    hostId: "host",
    hostDisplayName: null,
    goingCount: 0,
    tags: [],
    score: 0,
    reason: "popular esta semana",
  };
}

describe("pickFirstWeek", () => {
  it("takes the top 3 by default", () => {
    const events = ["a", "b", "c", "d", "e"].map(event);
    expect(pickFirstWeek(events)).toEqual(events.slice(0, 3));
    expect(FIRST_WEEK_PICKS_COUNT).toBe(3);
  });

  it("returns fewer than 3 when the feed has fewer plans", () => {
    const events = [event("only-one")];
    expect(pickFirstWeek(events)).toEqual(events);
  });

  it("returns an empty list for an empty feed", () => {
    expect(pickFirstWeek([])).toEqual([]);
  });

  it("honors a custom limit", () => {
    const events = ["a", "b", "c", "d"].map(event);
    expect(pickFirstWeek(events, 1)).toEqual([events[0]]);
  });
});
