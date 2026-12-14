import { describe, expect, it } from "vitest";
import { LESS_OF_TYPE_FACTOR, pickReason, reasonCandidates, scoreEvent, slotForStartAt } from "./ranking";
import type { FeedEvent, MemberSignals } from "./types";

const TZ = "America/Argentina/Mendoza";

const baseEvent: FeedEvent = {
  id: "e1",
  type: "casual_meetup",
  title: "asado de los viernes",
  startAt: "2026-12-19T20:00:00-03:00",
  maxPeople: 20,
  locationType: "in_person",
  zone: null,
  hostId: "host1",
  hostDisplayName: "Host Uno",
  goingCount: 3,
  tags: [],
};

// Fully neutral on every signal, including novelty: a member who has
// already gone to this exact event type before (so novelty isn't "this is
// their very first one" either) - see the dedicated novelty test for a
// brand-new member, who legitimately scores above neutral there.
const neutralMember: MemberSignals = {
  interests: [],
  zones: [],
  availability: {},
  modality: null,
  pastGoingTypes: new Set(["casual_meetup"]),
};

describe("menos de esto", () => {
  const event: FeedEvent = { ...baseEvent, type: "dinner" };

  it("halves the score of a type the member asked for less of, and leaves other types alone", () => {
    const base = scoreEvent(event, neutralMember, TZ).score;
    const less = scoreEvent(event, { ...neutralMember, lessTypes: new Set(["dinner"]) }, TZ).score;
    const other = scoreEvent(event, { ...neutralMember, lessTypes: new Set(["workshop"]) }, TZ).score;
    expect(less).toBeCloseTo(base * LESS_OF_TYPE_FACTOR);
    expect(other).toBe(base);
  });

  it("never takes a plan out of the feed (the score stays above zero)", () => {
    expect(scoreEvent(event, { ...neutralMember, lessTypes: new Set(["dinner"]) }, TZ).score).toBeGreaterThan(0);
  });
});

describe("slotForStartAt", () => {
  it("buckets a Saturday morning as sábados de día", () => {
    expect(slotForStartAt(new Date("2026-12-19T10:00:00-03:00"), TZ)).toBe("sábados de día");
  });

  it("buckets a Saturday night as sábados a la noche", () => {
    expect(slotForStartAt(new Date("2026-12-19T21:00:00-03:00"), TZ)).toBe("sábados a la noche");
  });

  it("buckets a Sunday morning as domingos a la mañana", () => {
    expect(slotForStartAt(new Date("2026-12-20T10:00:00-03:00"), TZ)).toBe("domingos a la mañana");
  });

  it("buckets a Sunday afternoon as domingos a la tarde", () => {
    expect(slotForStartAt(new Date("2026-12-20T16:00:00-03:00"), TZ)).toBe("domingos a la tarde");
  });

  it("buckets a weekday midday as mediodías", () => {
    expect(slotForStartAt(new Date("2026-12-16T13:00:00-03:00"), TZ)).toBe("mediodías");
  });

  it("buckets a weekday evening as noches entre semana", () => {
    expect(slotForStartAt(new Date("2026-12-16T20:00:00-03:00"), TZ)).toBe("noches entre semana");
  });

  it("reads the event's own time zone, not the server process's local one", () => {
    // 2026-12-20T01:30:00Z is Saturday night in Mendoza (UTC-3) but
    // already Sunday morning in UTC - a server running in UTC must still
    // bucket this the Mendoza way, not shift it to the wrong day.
    const instant = new Date("2026-12-20T01:30:00Z");
    expect(slotForStartAt(instant, TZ)).toBe("sábados a la noche");
    expect(slotForStartAt(instant, "UTC")).toBe("domingos a la mañana");
  });
});

describe("scoreEvent", () => {
  it("scores a member with no matching signals near neutral (novelty has no neutral state - it's 0.4 for a repeat type)", () => {
    const { score } = scoreEvent(baseEvent, neutralMember, TZ);
    expect(score).toBeCloseTo(0.495, 5);
  });

  it("rewards a matching interest for the event's type", () => {
    const member: MemberSignals = { ...neutralMember, interests: ["cenas con gente nueva"] };
    const { score: interestedScore } = scoreEvent(baseEvent, member, TZ);
    const { score: neutralScore } = scoreEvent(baseEvent, neutralMember, TZ);
    expect(interestedScore).toBeGreaterThan(neutralScore);
  });

  it("rewards a matching availability slot", () => {
    const member: MemberSignals = { ...neutralMember, availability: { "sábados a la noche": true } };
    const { score } = scoreEvent(baseEvent, member, TZ);
    expect(score).toBeGreaterThan(0.5);
  });

  it("penalizes an availability slot the member marked unavailable", () => {
    const member: MemberSignals = { ...neutralMember, availability: { "sábados a la noche": false } };
    const { score } = scoreEvent(baseEvent, member, TZ);
    expect(score).toBeLessThan(0.5);
  });

  it("rewards a matching zone", () => {
    const event: FeedEvent = { ...baseEvent, zone: "Godoy Cruz" };
    const member: MemberSignals = { ...neutralMember, zones: ["Godoy Cruz"] };
    const { score } = scoreEvent(event, member, TZ);
    expect(score).toBeGreaterThan(0.5);
  });

  it("rewards a matching format preference", () => {
    const member: MemberSignals = { ...neutralMember, modality: "presencial" };
    const { score } = scoreEvent(baseEvent, member, TZ);
    expect(score).toBeGreaterThan(0.5);
  });

  it("rewards novelty for a member who has never gone to this type of event", () => {
    const brandNewMember: MemberSignals = { ...neutralMember, pastGoingTypes: new Set() };
    const { score } = scoreEvent(baseEvent, brandNewMember, TZ);
    expect(score).toBeGreaterThan(0.5);
  });

  it("penalizes a type the member has already gone to before, relative to a brand-new member", () => {
    const brandNewMember: MemberSignals = { ...neutralMember, pastGoingTypes: new Set() };
    const { score: repeatScore } = scoreEvent(baseEvent, neutralMember, TZ);
    const { score: novelScore } = scoreEvent(baseEvent, brandNewMember, TZ);
    expect(repeatScore).toBeLessThan(novelScore);
  });
});

describe("pickReason", () => {
  it("falls back to a popularity reason when every signal is neutral", () => {
    const { breakdown } = scoreEvent(baseEvent, neutralMember, TZ);
    const reason = pickReason(baseEvent, breakdown);
    expect(reason).toBe("ya confirmaron 3 personas en la comunidad");
  });

  it("falls back to a new-plan reason when nobody has RSVP'd yet either", () => {
    const event: FeedEvent = { ...baseEvent, goingCount: 0 };
    const { breakdown } = scoreEvent(event, neutralMember, TZ);
    expect(pickReason(event, breakdown)).toBe("es un plan nuevo en la comunidad esta semana");
  });

  it("never mentions a percentage or score", () => {
    const member: MemberSignals = { ...neutralMember, interests: ["cenas con gente nueva"], zones: ["Godoy Cruz"] };
    const event: FeedEvent = { ...baseEvent, zone: "Godoy Cruz" };
    const { breakdown } = scoreEvent(event, member, TZ);
    const reason = pickReason(event, breakdown);
    expect(reason).not.toMatch(/%|\d+\s*(pts|puntos|score)/i);
  });

  it("names the matched interest in grammatical Spanish when the plan itself is about it", () => {
    const member: MemberSignals = { ...neutralMember, interests: ["cenas con gente nueva"] };
    const event: FeedEvent = { ...baseEvent, title: "cena de los jueves", type: "dinner" };
    const { breakdown } = scoreEvent(event, member, TZ);
    expect(pickReason(event, breakdown)).toMatch(/(te gustan las cenas con gente nueva|las cenas con gente nueva)/);
    expect(pickReason(event, breakdown)).not.toMatch(/te gusta cenas/);
  });

  it("says plainly that an interest was only inferred from the plan's type", () => {
    const member: MemberSignals = { ...neutralMember, interests: ["cenas con gente nueva"] };
    const { breakdown } = scoreEvent(baseEvent, member, TZ);
    expect(pickReason(baseEvent, breakdown)).toBe("es una juntada, y te gustan las cenas con gente nueva");
  });

  it("matches an interest named in the title before one guessed from the type", () => {
    const member: MemberSignals = { ...neutralMember, interests: ["cenas con gente nueva", "correr"] };
    const event: FeedEvent = { ...baseEvent, title: "Run club del sábado" };
    const { breakdown } = scoreEvent(event, member, TZ);
    expect(breakdown.interest).toMatchObject({ matchedInterest: "correr", matchedVia: "title" });
  });

  it("prefers a stronger true reason over an interest guessed only from the type", () => {
    const member: MemberSignals = { ...neutralMember, interests: ["cenas con gente nueva"], availability: { "noches entre semana": true } };
    const event: FeedEvent = { ...baseEvent, startAt: "2026-12-17T21:00:00-03:00" };
    const { breakdown } = scoreEvent(event, member, TZ);
    expect(pickReason(event, breakdown)).toBe("coincide con tu disponibilidad de noches entre semana");
    expect(reasonCandidates(event, breakdown)).toContain("es una juntada, y te gustan las cenas con gente nueva");
  });

  it("uses the singular for a single confirmed person", () => {
    const event: FeedEvent = { ...baseEvent, goingCount: 1 };
    const { breakdown } = scoreEvent(event, neutralMember, TZ);
    expect(pickReason(event, breakdown)).toBe("ya confirmó 1 persona en la comunidad");
  });

  it("names novelty when a brand-new member sees a type they've never gone to", () => {
    const brandNewMember: MemberSignals = { ...neutralMember, pastGoingTypes: new Set() };
    const { breakdown } = scoreEvent(baseEvent, brandNewMember, TZ);
    expect(pickReason(baseEvent, breakdown)).toBe("todavía no fuiste a un plan así");
  });
});
