import { describe, expect, it } from "vitest";
import { buildScoutReason, rankScoutSignals } from "./matching";
import { SCOUT_WEEKLY_INVITE_CAP } from "./constants";
import type { ScoutSignalRow } from "./types";

function signal(overrides: Partial<ScoutSignalRow> = {}): ScoutSignalRow {
  return {
    userId: "u1",
    firstName: "Cande",
    interests: [],
    attendedTypeCount: 0,
    availabilityFit: false,
    recentInviteCount: 0,
    scoutEnabled: true,
    ...overrides,
  };
}

describe("buildScoutReason", () => {
  it("leads with a shared interest and past attendance together", () => {
    const reason = buildScoutReason(
      { interests: ["cenas con gente nueva"], attendedTypeCount: 2, availabilityFit: true },
      "dinner",
    );
    expect(reason).toBe("le gusta cenas con gente nueva · fue a 2 planes de cena en faro");
  });

  it("falls back to the shared interest alone when there's no attendance", () => {
    const reason = buildScoutReason({ interests: ["emprender"], attendedTypeCount: 0, availabilityFit: false }, "group_call");
    expect(reason).toBe("le gusta emprender");
  });

  it("falls back to past attendance when there's no shared interest", () => {
    const reason = buildScoutReason({ interests: [], attendedTypeCount: 3, availabilityFit: false }, "workshop");
    expect(reason).toBe("fue a 3 planes de taller en faro");
  });

  it("falls back to availability fit alone as a last resort", () => {
    const reason = buildScoutReason({ interests: [], attendedTypeCount: 0, availabilityFit: true }, "casual_meetup");
    expect(reason).toBe("tiene disponibilidad para este horario");
  });

  it("returns null when there is nothing true and specific to say", () => {
    const reason = buildScoutReason({ interests: [], attendedTypeCount: 0, availabilityFit: false }, "casual_meetup");
    expect(reason).toBeNull();
  });

  it("never mentions a zone, availability detail, agent summary or handle - those fields don't exist on the input", () => {
    const reason = buildScoutReason({ interests: ["libros"], attendedTypeCount: 1, availabilityFit: true }, "podcast_live");
    expect(reason).not.toMatch(/zona|barrio|handle|@|agente|disponibilidad de|godoy|mendoza/i);
  });
});

describe("rankScoutSignals ignores no-shows (Emi, 13 Dec 2026)", () => {
  it("keeps the database's order for otherwise identical members, whatever their no-shows", () => {
    // A stale recent_no_show_count on a row (from before the column was
    // dropped) must not change the order either.
    const base = { interests: ["cenas con gente nueva"], attendedTypeCount: 2, availabilityFit: true };
    const signals = [
      { ...signal({ userId: "first", ...base }), recentNoShows: 2 },
      { ...signal({ userId: "second", ...base }), recentNoShows: 0 },
      { ...signal({ userId: "third", ...base }), recentNoShows: 1 },
    ] as unknown as ScoutSignalRow[];
    expect(rankScoutSignals(signals, "dinner").map((c) => c.userId)).toEqual(["first", "second", "third"]);
  });

  it("ranks a weaker candidate below a stronger one regardless of any no-show field", () => {
    const signals = [
      { ...signal({ userId: "weak", availabilityFit: true }), recentNoShows: 0 },
      { ...signal({ userId: "strong", interests: ["cenas con gente nueva"], attendedTypeCount: 2 }), recentNoShows: 2 },
    ] as unknown as ScoutSignalRow[];
    expect(rankScoutSignals(signals, "dinner").map((c) => c.userId)).toEqual(["strong", "weak"]);
  });

  it("no scout signal carries a no-show tier", () => {
    expect(Object.keys(signal())).not.toContain("recentNoShows");
  });
});

describe("rankScoutSignals", () => {
  it("never includes an opted-out member in the preview", () => {
    const signals = [
      signal({ userId: "opted-out", interests: ["emprender"], scoutEnabled: false }),
      signal({ userId: "opted-in", interests: ["emprender"], scoutEnabled: true }),
    ];
    const candidates = rankScoutSignals(signals, "group_call");
    expect(candidates.map((c) => c.userId)).toEqual(["opted-in"]);
  });

  it("enforces the weekly invite cap - a member already at the cap never appears", () => {
    const signals = [
      signal({ userId: "at-cap", interests: ["libros"], recentInviteCount: SCOUT_WEEKLY_INVITE_CAP }),
      signal({ userId: "under-cap", interests: ["libros"], recentInviteCount: SCOUT_WEEKLY_INVITE_CAP - 1 }),
    ];
    const candidates = rankScoutSignals(signals, "podcast_live");
    expect(candidates.map((c) => c.userId)).toEqual(["under-cap"]);
  });

  it("excludes a candidate with no true reason instead of inventing one", () => {
    const signals = [signal({ userId: "no-signal", interests: [], attendedTypeCount: 0, availabilityFit: false })];
    expect(rankScoutSignals(signals, "casual_meetup")).toEqual([]);
  });

  it("ranks a shared interest plus attendance above availability fit alone, and caps the preview size", () => {
    const strong = signal({ userId: "strong", interests: ["cenas con gente nueva"], attendedTypeCount: 2 });
    const weak = signal({ userId: "weak", availabilityFit: true });
    const candidates = rankScoutSignals([weak, strong], "dinner");
    expect(candidates[0].userId).toBe("strong");
    expect(candidates).toHaveLength(2);
  });

  it("limits the preview to about 5 members", () => {
    const signals = Array.from({ length: 8 }, (_, i) => signal({ userId: `u${i}`, interests: ["música en vivo"] }));
    expect(rankScoutSignals(signals, "casual_meetup")).toHaveLength(5);
  });
});
