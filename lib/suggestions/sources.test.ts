import { describe, expect, it } from "vitest";
import { selectPlanCopy, selectVenueSource } from "./adapters";
import { SEED_CITY, SEED_VENUES, SeedVenueSource } from "./seed-source";
import { SUGGESTION_TEMPLATES } from "./templates";
import { TemplateCopy } from "./template-copy";

describe("seed venues", () => {
  it("are invented and clearly marked", () => {
    expect(SEED_VENUES.length).toBeGreaterThanOrEqual(12);
    for (const v of SEED_VENUES) {
      expect(v.source).toBe("seed");
      expect(v.name.endsWith("(demo)")).toBe(true);
      expect(v.photo).toBeNull();
    }
    expect(new Set(SEED_VENUES.map((v) => v.sourceRef)).size).toBe(SEED_VENUES.length);
  });

  it("cover every venue category a template asks for", () => {
    const have = new Set(SEED_VENUES.flatMap((v) => v.categories));
    for (const t of SUGGESTION_TEMPLATES) for (const c of t.venueCategories) expect(have.has(c)).toBe(true);
  });
});

describe("SeedVenueSource", () => {
  const source = new SeedVenueSource();
  it("filters by city and category and pages with a cursor", async () => {
    expect((await source.listForCity({ city: "Córdoba", limit: 50 })).venues).toEqual([]);
    const parks = await source.listForCity({ city: SEED_CITY.toLowerCase(), categories: ["parque"], limit: 50 });
    expect(parks.venues.length).toBeGreaterThan(0);
    expect(parks.venues.every((v) => v.categories.includes("parque"))).toBe(true);

    const first = await source.listForCity({ city: SEED_CITY, limit: 5 });
    expect(first.venues).toHaveLength(5);
    const second = await source.listForCity({ city: SEED_CITY, limit: 50, cursor: first.next });
    expect(second.next).toBeUndefined();
    expect(first.venues.length + second.venues.length).toBe(SEED_VENUES.length);
  });
});

describe("adapters", () => {
  it("default to seed venues without a client and template copy", async () => {
    expect(selectVenueSource(undefined, {}).id).toBe("seed");
    expect(selectVenueSource(undefined, { VENUE_SOURCE: "nope" }).id).toBe("seed");
    expect(selectVenueSource(undefined, { VENUE_SOURCE: "db" }).id).toBe("seed");
    expect(selectPlanCopy({}).id).toBe("template");
    const t = SUGGESTION_TEMPLATES[0];
    await expect(new TemplateCopy().draft({ template: t, venue: null, communityName: "faro" })).resolves.toEqual({ title: t.title, line: t.line, topics: [...t.topics] });
  });
});
