import { describe, expect, it } from "vitest";
import { buildReviewSections, truncateForChip, type ReviewInput } from "./review";

const EMPTY_INPUT: ReviewInput = {
  displayName: null,
  lifeStatus: null,
  interests: [],
  goalTags: [],
  planGroupSize: null,
  planEnergy: null,
  city: null,
  zones: [],
  availability: {},
  archetype: null,
  secondaryArchetype: null,
  handles: {},
  organizeNote: null,
};

describe("buildReviewSections", () => {
  it("has no chips when nothing was saved", () => {
    const sections = buildReviewSections(EMPTY_INPUT);
    expect(sections.every((section) => section.chips.length === 0)).toBe(true);
  });

  it("turns every saved answer into its own removable chip", () => {
    const sections = buildReviewSections({
      ...EMPTY_INPUT,
      displayName: "sofi",
      lifeStatus: "freelance",
      interests: ["correr", "libros"],
      goalTags: ["mi carrera"],
      planGroupSize: "chico",
      planEnergy: "tranqui",
      city: "Godoy Cruz",
      zones: ["quinta sección"],
      availability: { "sábados de día": true, "mediodías": false },
      archetype: "conector",
      secondaryArchetype: "tranqui",
      handles: { x: "sofil", linkedin: null, github: null },
      organizeNote: "una caminata los sábados",
    });

    const byId = Object.fromEntries(sections.map((section) => [section.id, section]));

    expect(byId.name.chips).toEqual([{ category: "name", label: "sofi" }]);
    expect(byId.status.chips).toEqual([{ category: "status", label: "freelance" }]);
    expect(byId.interests.chips).toEqual([
      { category: "interest", value: "correr", label: "correr" },
      { category: "interest", value: "libros", label: "libros" },
    ]);
    expect(byId.goals.chips).toEqual([{ category: "goal", value: "mi carrera", label: "mi carrera" }]);
    expect(byId.format.chips).toEqual([
      { category: "group_size", label: "grupos chicos" },
      { category: "energy", label: "tranqui" },
    ]);
    expect(byId.city.chips).toEqual([
      { category: "city", label: "Godoy Cruz" },
      { category: "zone", value: "quinta sección", label: "quinta sección" },
    ]);
    // Only the slot that is actually true becomes a chip.
    expect(byId.availability.chips).toEqual([{ category: "availability", value: "sábados de día", label: "sábados de día" }]);
    expect(byId.socials.chips).toEqual([{ category: "x_handle", label: "X @sofil" }]);
    expect(byId.agent.chips).toEqual([
      { category: "archetype", label: "arquetipo: Conector" },
      { category: "secondary_archetype", label: "+ Tranqui" },
    ]);
    expect(byId.organize.chips).toEqual([{ category: "organize", label: "una caminata los sábados" }]);
  });

  it("truncates a long organize note for its chip, not the saved value", () => {
    const longNote = "a".repeat(100);
    const sections = buildReviewSections({ ...EMPTY_INPUT, organizeNote: longNote });
    const byId = Object.fromEntries(sections.map((section) => [section.id, section]));
    expect(byId.organize.chips[0].label).toHaveLength(60);
    expect(byId.organize.chips[0].label.endsWith("…")).toBe(true);
  });
});

describe("truncateForChip", () => {
  it("leaves short text untouched", () => {
    expect(truncateForChip("hola")).toBe("hola");
  });

  it("truncates and adds an ellipsis past the max", () => {
    expect(truncateForChip("0123456789", 5)).toBe("0123…");
  });
});
