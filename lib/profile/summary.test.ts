import { describe, expect, it } from "vitest";
import { buildProfileSummary } from "./summary";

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
});
