import { describe, expect, it } from "vitest";
import { applyTypeDiversity } from "./diversity";
import { feedHref, matchesFormatFilter, parseFormatFilter, selectFormat } from "./filters";
import type { EventType, LocationType } from "@/lib/policy";

type Item = { id: string; type: EventType; locationType: LocationType };

describe("feed format filters (client-side chips)", () => {
  it("parses ?format= the way the feed page always did", () => {
    expect(parseFormatFilter("presencial")).toBe("presencial");
    expect(parseFormatFilter("online")).toBe("online");
    expect(parseFormatFilter("todos")).toBe("todos");
    expect(parseFormatFilter("bogus")).toBe("todos");
    expect(parseFormatFilter(undefined)).toBe("todos");
    expect(parseFormatFilter(null)).toBe("todos");
  });

  it("hybrid plans show under both presencial and online", () => {
    expect(matchesFormatFilter("hybrid", "presencial")).toBe(true);
    expect(matchesFormatFilter("hybrid", "online")).toBe(true);
    expect(matchesFormatFilter("in_person", "online")).toBe(false);
    expect(matchesFormatFilter("online", "presencial")).toBe(false);
  });

  it("gives the same order as filtering on the server before the diversity reorder", () => {
    // Ranked week with three dinners up front, so diversity pushes the third one back.
    const ranked: Item[] = [
      { id: "a", type: "dinner", locationType: "in_person" },
      { id: "b", type: "dinner", locationType: "online" },
      { id: "c", type: "dinner", locationType: "hybrid" },
      { id: "d", type: "workshop", locationType: "online" },
      { id: "e", type: "talk", locationType: "in_person" },
      { id: "f", type: "coffee", locationType: "hybrid" },
      { id: "g", type: "dinner", locationType: "online" },
    ];
    for (const filter of ["todos", "presencial", "online"] as const) {
      const serverSide = applyTypeDiversity(ranked.filter((e) => matchesFormatFilter(e.locationType, filter)));
      expect(selectFormat(ranked, filter).map((e) => e.id)).toEqual(serverSide.map((e) => e.id));
    }
    expect(selectFormat(ranked, "online").map((e) => e.id)).toEqual(["b", "c", "d", "f", "g"]);
  });

  it("builds the same URLs the feed links used", () => {
    expect(feedHref("faro", "todos", undefined)).toBe("/c/faro");
    expect(feedHref("faro", "online", undefined)).toBe("/c/faro?format=online");
    expect(feedHref("faro", "todos", "2026-12-15")).toBe("/c/faro?day=2026-12-15");
    expect(feedHref("faro", "presencial", "2026-12-15")).toBe("/c/faro?format=presencial&day=2026-12-15");
  });
});
