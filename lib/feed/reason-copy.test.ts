import { describe, expect, it } from "vitest";
import { INTERESTS } from "@/lib/onboarding/taxonomy";
import { interestLike, interestReason, stableVariant, titleMentionsInterest } from "./reason-copy";

describe("reason copy", () => {
  it("has a grammatical phrase for every interest chip, never the raw chip after 'te gusta'", () => {
    for (const interest of INTERESTS) {
      expect(interestLike(interest)).toMatch(/^te (gusta|gustan|interesa|interesan) /);
      expect(interestLike(interest)).toContain(interest);
    }
    expect(interestLike("cenas con gente nueva")).toBe("te gustan las cenas con gente nueva");
  });

  it("falls back to a phrase that fits any noun for an interest we don't know", () => {
    expect(interestLike("ajedrez")).toBe("te interesa ajedrez");
  });

  it("varies the wording across plans but keeps it stable for one plan", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `event-${i}`);
    const wordings = new Set(ids.map((id) => interestReason("libros", "tag", "workshop", id)));
    expect(wordings.size).toBe(3);
    expect(interestReason("libros", "tag", "workshop", "event-7")).toBe(interestReason("libros", "tag", "workshop", "event-7"));
    for (const wording of wordings) expect(wording).toMatch(/libros/);
  });

  it("frames a type-only match with the plan type", () => {
    expect(interestReason("correr", "type", "casual_meetup", "x")).toBe("es una juntada, y te gusta correr");
  });

  it("finds an interest in a title regardless of accents and case", () => {
    expect(titleMentionsInterest("Música en vivo en el patio", "música en vivo")).toBe(true);
    expect(titleMentionsInterest("Club de lectura", "libros")).toBe(true);
    expect(titleMentionsInterest("asado", "correr")).toBe(false);
  });

  it("picks a variant inside the range", () => {
    for (const seed of ["", "a", "uuid-1234"]) expect(stableVariant(seed, 3)).toBeLessThan(3);
  });
});
