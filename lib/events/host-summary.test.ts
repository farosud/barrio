import { describe, expect, it } from "vitest";
import { countRsvpStatuses } from "./host-summary";

describe("countRsvpStatuses", () => {
  it("counts going, maybe and waitlist and ignores the rest", () => {
    expect(countRsvpStatuses(["going", "going", "maybe", "waitlist", "not_going", "cancelled"])).toEqual({
      going: 2,
      maybe: 1,
      waitlist: 1,
    });
  });

  it("is all zeros with no RSVPs", () => {
    expect(countRsvpStatuses([])).toEqual({ going: 0, maybe: 0, waitlist: 0 });
  });
});
