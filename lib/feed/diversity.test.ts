import { describe, expect, it } from "vitest";
import { applyTypeDiversity } from "./diversity";
import type { EventType } from "@/lib/policy";

function item(id: string, type: EventType) {
  return { id, type };
}

describe("applyTypeDiversity", () => {
  it("keeps at most 2 of the same type in the first 5 slots", () => {
    const ranked = [
      item("a", "workshop"),
      item("b", "workshop"),
      item("c", "workshop"),
      item("d", "casual_meetup"),
      item("e", "dinner"),
      item("f", "group_call"),
    ];
    const result = applyTypeDiversity(ranked, 5, 2);
    const top5Types = result.slice(0, 5).map((r) => r.type);
    expect(top5Types.filter((t) => t === "workshop")).toHaveLength(2);
  });

  it("pushes the excess item after the window instead of dropping it", () => {
    const ranked = [item("a", "workshop"), item("b", "workshop"), item("c", "workshop")];
    const result = applyTypeDiversity(ranked, 5, 2);
    expect(result.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("does not reorder a list that already satisfies the cap", () => {
    const ranked = [item("a", "workshop"), item("b", "dinner"), item("c", "casual_meetup")];
    const result = applyTypeDiversity(ranked, 5, 2);
    expect(result.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("only enforces the cap within the window, not beyond it", () => {
    const ranked = [
      item("a", "casual_meetup"),
      item("b", "dinner"),
      item("c", "workshop"),
      item("d", "group_call"),
      item("e", "podcast_live"),
      item("f", "casual_meetup"),
      item("g", "casual_meetup"),
    ];
    const result = applyTypeDiversity(ranked, 5, 2);
    // Nothing needed to move: the window (first 5) already has only one
    // casual_meetup, so the two later ones stay right where they were.
    expect(result.map((r) => r.id)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
  });
});
