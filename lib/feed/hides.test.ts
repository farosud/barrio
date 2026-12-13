import { describe, expect, it } from "vitest";
import { isHidden, type FeedHides } from "./hides";

const hides: FeedHides = { events: new Set(["e1"]), hosts: new Set(["h1"]) };

describe("isHidden", () => {
  it("hides a plan the member marked 'no me interesa'", () => {
    expect(isHidden(hides, { id: "e1", hostId: "h2" })).toBe(true);
  });
  it("hides every plan from a hidden host", () => {
    expect(isHidden(hides, { id: "e9", hostId: "h1" })).toBe(true);
  });
  it("keeps everything else", () => {
    expect(isHidden(hides, { id: "e2", hostId: "h2" })).toBe(false);
  });
});
