import { describe, expect, it } from "vitest";
import { buildProfileSummary, toYou } from "./summary";

const EMPTY = { archetypeLabel: null, goalTags: [], planGroupSize: null, planEnergy: null, availability: {} };

function plain(segments: ReturnType<typeof buildProfileSummary>): string {
  return (segments ?? []).map((segment) => segment.text).join("");
}

describe("buildProfileSummary", () => {
  it("says nothing when the member told us nothing", () => {
    expect(buildProfileSummary(EMPTY)).toBeNull();
  });

  it("builds a readable Spanish sentence and marks only the keywords", () => {
    const summary = buildProfileSummary({
      archetypeLabel: "Conector",
      goalTags: ["emprender", "conseguir clientes"],
      planGroupSize: "chico",
      planEnergy: "tranqui",
      availability: { "sábados de día": true, "domingos de noche": false },
    });
    expect(plain(summary)).toBe(
      "te leímos como Conector. querés empujar emprender y conseguir clientes. te copan los planes con grupos chicos y tranqui. te queda cómodo sábados de día.",
    );
    expect(summary?.filter((segment) => segment.mark).map((segment) => segment.text)).toEqual([
      "Conector",
      "emprender",
      "conseguir clientes",
      "grupos chicos",
      "tranqui",
      "sábados de día",
    ]);
  });

  it("speaks to the member: 'mi carrera' becomes 'tu carrera'", () => {
    expect(toYou("mi carrera")).toBe("tu carrera");
    expect(toYou("mis amistades")).toBe("tus amistades");
    expect(toYou("aprender algo nuevo")).toBe("aprender algo nuevo");
    const summary = buildProfileSummary({ ...EMPTY, goalTags: ["mi carrera", "mi propio proyecto"] });
    expect(plain(summary)).toBe("querés empujar tu carrera y tu propio proyecto.");
  });
});
