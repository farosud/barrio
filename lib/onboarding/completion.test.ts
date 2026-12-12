import { describe, expect, it } from "vitest";
import { computeProfileCompletion, missingSocialNetworks, shouldShowSocialsNudge } from "./completion";

describe("computeProfileCompletion", () => {
  it("is 0 of 6 for a brand-new profile", () => {
    expect(
      computeProfileCompletion({ interests: [], city: null, availability: {}, handles: {} }),
    ).toEqual({ done: 0, total: 6, percent: 0 });
  });

  it("counts interests, city and availability as one item each", () => {
    expect(
      computeProfileCompletion({
        interests: ["correr"],
        city: "Mendoza capital",
        availability: { "noches entre semana": true },
        handles: {},
      }),
    ).toEqual({ done: 3, total: 6, percent: 50 });
  });

  it("counts the three handles separately and rounds the percentage", () => {
    expect(
      computeProfileCompletion({
        interests: ["correr"],
        city: null,
        availability: {},
        handles: { x: "sofil", github: null, linkedin: "sofi-ledesma" },
      }),
    ).toEqual({ done: 3, total: 6, percent: 50 });
  });

  it("is 100% with every item filled", () => {
    expect(
      computeProfileCompletion({
        interests: ["correr"],
        city: "Mendoza capital",
        availability: { "sábados de día": true },
        handles: { x: "sofil", github: "sofi-ledesma", linkedin: "sofi-ledesma" },
      }),
    ).toEqual({ done: 6, total: 6, percent: 100 });
  });
});

describe("missingSocialNetworks", () => {
  it("lists only the networks without a saved handle", () => {
    expect(missingSocialNetworks({ x: "sofil" })).toEqual(["github", "linkedin"]);
    expect(missingSocialNetworks({ x: "sofil", github: "sofi-ledesma", linkedin: "sofi-ledesma" })).toEqual([]);
  });
});

describe("shouldShowSocialsNudge", () => {
  it("shows while fewer than three handles are saved and it was never dismissed", () => {
    expect(shouldShowSocialsNudge({}, null)).toBe(true);
    expect(shouldShowSocialsNudge({ x: "sofil" }, null)).toBe(true);
  });

  it("hides once all three handles are saved", () => {
    expect(shouldShowSocialsNudge({ x: "sofil", github: "sofi-ledesma", linkedin: "sofi-ledesma" }, null)).toBe(
      false,
    );
  });

  it("hides once dismissed, even with handles still missing", () => {
    expect(shouldShowSocialsNudge({}, "2026-12-12T00:00:00.000Z")).toBe(false);
  });
});
