import { describe, expect, it } from "vitest";
import { MAX_IDEA_CARDS, nextOccurrenceLocal, rankIdeas } from "./ideas";
import { IDEA_TEMPLATES } from "./idea-templates";

describe("rankIdeas", () => {
  it("shows 4 to 6 cards for a member with a handful of matching interests", () => {
    const ideas = rankIdeas({ interests: ["emprender", "cenas con gente nueva", "libros"], city: null, modality: null });
    expect(ideas.length).toBeGreaterThanOrEqual(4);
    expect(ideas.length).toBeLessThanOrEqual(MAX_IDEA_CARDS);
  });

  it("gives every matching idea a true, interest-based reason", () => {
    const ideas = rankIdeas({ interests: ["emprender"], city: null, modality: null });
    const match = ideas.find((i) => i.tag === "emprender");
    expect(match?.reason).toBe("porque te gusta emprender");
  });

  it("changing interests changes which ideas show", () => {
    const runnerIdeas = rankIdeas({ interests: ["correr"], city: null, modality: null }).map((i) => i.id);
    const readerIdeas = rankIdeas({ interests: ["libros"], city: null, modality: null }).map((i) => i.id);
    expect(runnerIdeas).not.toEqual(readerIdeas);
  });

  it("gives an online idea a modality-based reason when the member prefers online or híbrido plans", () => {
    const ideas = rankIdeas({ interests: [], city: null, modality: "híbrido" });
    const online = ideas.find((i) => i.tag === "online");
    expect(online?.reason).toBe("porque te copan los planes híbrido");
  });

  it("gives an online idea a neutral, non-personal reason when modality is unknown", () => {
    const ideas = rankIdeas({ interests: [], city: null, modality: null });
    const online = ideas.find((i) => i.tag === "online");
    expect(online?.reason).toBe("para conectar también online, desde donde estés");
  });

  it("only shows a neutral city reason when the member's city is actually known", () => {
    const withoutCity = rankIdeas({ interests: [], city: null, modality: null });
    const nonOnlineWithoutCity = withoutCity.filter((i) => i.tag !== "online");
    expect(nonOnlineWithoutCity).toHaveLength(0);

    const withCity = rankIdeas({ interests: [], city: "Godoy Cruz", modality: null });
    const neutral = withCity.find((i) => i.tag !== "online");
    expect(neutral?.reason).toBe(`lo piden varios miembros de faro cerca de Godoy Cruz`);
  });

  it("never shows more than MAX_IDEA_CARDS even with every interest matching", () => {
    const allInterests = IDEA_TEMPLATES.map((i) => i.tag);
    const ideas = rankIdeas({ interests: allInterests, city: "Mendoza capital", modality: "híbrido" });
    expect(ideas.length).toBeLessThanOrEqual(MAX_IDEA_CARDS);
  });
});

describe("nextOccurrenceLocal", () => {
  const MENDOZA = "America/Argentina/Mendoza";

  it("picks the next matching weekday at the given time when it hasn't happened yet this week", () => {
    const from = new Date("2026-12-14T12:00:00Z"); // Monday 09:00 in Mendoza
    expect(nextOccurrenceLocal(3, "21:00", MENDOZA, from)).toBe("2026-12-16T21:00"); // Wednesday
  });

  it("rolls over to next week when today is already that weekday but the time already passed", () => {
    const from = new Date("2026-12-17T01:00:00Z"); // Wednesday 22:00 in Mendoza
    expect(nextOccurrenceLocal(3, "21:00", MENDOZA, from)).toBe("2026-12-23T21:00");
  });

  it("uses the community's calendar day, not the server's: Tuesday 23:00 UTC is already Wednesday evening-minus in Mendoza", () => {
    const from = new Date("2026-12-16T01:30:00Z"); // Tuesday 22:30 in Mendoza, Wednesday in UTC
    expect(nextOccurrenceLocal(2, "23:00", MENDOZA, from)).toBe("2026-12-15T23:00");
  });
});
