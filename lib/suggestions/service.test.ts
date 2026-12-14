import { describe, expect, it } from "vitest";
import type { ApiPlanCard } from "./api";
import { suggestionKey } from "./deal";
import { SeedVenueSource, SEED_VENUES } from "./seed-source";
import { getSuggestionPage, signalsFromHistory, splitVenueRef, type MaterializeCard, type SuggestionStore } from "./service";

const COMMUNITY = "00000000-0000-4000-8000-000000000f01";
const NOW = new Date("2026-12-14T18:00:00Z");
const viewer = { userId: "faro-test-001", communityId: COMMUNITY, communityName: "faro", role: "member" as const, city: "Mendoza" };
const query = { cursor: 0, limit: 10, exclude: [] as string[] };

/** In-memory stand-in for the database: ids are stable per content key, like deal_suggestions(). */
function fakeStore(opts: { knownVenues?: Set<string>; counts?: Record<string, { n: number; mine: boolean }> } = {}) {
  const rows = new Map<string, { id: string; template_id: string; venue: { source: string; source_ref: string } | null }>();
  const calls: MaterializeCard[][] = [];
  const store: SuggestionStore = {
    profileSignals: async () => ({ interests: ["libros"], availability: [], modality: null }),
    attendedTypes: async () => ({}),
    history: async () => [],
    weekPlanCount: async () => 3,
    communitySuggestions: async () => [...rows.values()],
    interestCounts: async (ids) =>
      ids.map((id) => ({ suggestion_id: id, interest_count: opts.counts?.[id]?.n ?? 0, mine: opts.counts?.[id]?.mine ?? false })),
    materialize: async (_community, cards) => {
      calls.push(cards);
      return cards.map((c) => {
        const ref = c.venue_source ? `${c.venue_source}:${c.venue_source_ref}` : null;
        if (ref && opts.knownVenues && !opts.knownVenues.has(ref)) {
          return { suggestion_id: null, template_id: c.template_id, venue_source: c.venue_source, venue_source_ref: c.venue_source_ref };
        }
        const key = `${c.template_id}|${ref}`;
        if (!rows.has(key)) {
          rows.set(key, {
            id: `00000000-0000-4000-8000-${String(rows.size + 1).padStart(12, "0")}`,
            template_id: c.template_id,
            venue: c.venue_source ? { source: c.venue_source, source_ref: c.venue_source_ref! } : null,
          });
        }
        return { suggestion_id: rows.get(key)!.id, template_id: c.template_id, venue_source: c.venue_source, venue_source_ref: c.venue_source_ref };
      });
    },
  };
  return { store, rows, calls };
}

describe("getSuggestionPage", () => {
  it("deals ideas about what the community's purpose text says", async () => {
    const { store } = fakeStore();
    const focused = { ...viewer, communityPurpose: "hacemos crecer los proyectos de ia y cripto de argentina y apoyamos a emprendedores" };
    const page = await getSuggestionPage(store, new SeedVenueSource(), focused, { ...query, limit: 30 }, NOW);
    const plans = page.cards.filter((c): c is ApiPlanCard => c.kind === "plan");
    expect(plans.length).toBeGreaterThan(10);
    expect(plans.some((c) => c.why.startsWith("va con el foco de faro: "))).toBe(true);
    expect(plans.some((c) => /trote|caminata|fotos|juegos de mesa/.test(c.title))).toBe(false);
  });

  it("deals, materializes the batch and returns stable ids", async () => {
    const { store, calls } = fakeStore();
    const page = await getSuggestionPage(store, new SeedVenueSource(), viewer, query, NOW);
    expect(page.cards).toHaveLength(10);
    expect(page.nextCursor).toBe(10);
    expect(calls).toHaveLength(1);
    const plans = page.cards.filter((c): c is ApiPlanCard => c.kind === "plan");
    expect(plans[0].why).toBe("porque te gustan los libros");
    expect(plans.every((c) => c.remix.suggestionId === c.id && c.venue?.distanceM === null && c.invitees.length === 0)).toBe(true);

    const again = await getSuggestionPage(store, new SeedVenueSource(), viewer, query, NOW);
    expect(again.cards.map((c) => c.id)).toEqual(page.cards.map((c) => c.id));
  });

  it("drops cards whose venue the database doesn't know", async () => {
    const known = new Set(SEED_VENUES.slice(0, 3).map((v) => `seed:${v.sourceRef}`));
    const { store } = fakeStore({ knownVenues: known });
    const page = await getSuggestionPage(store, new SeedVenueSource(), viewer, { ...query, limit: 30 }, NOW);
    for (const card of page.cards) {
      if (card.kind === "plan" && card.venue) expect([...known].some((ref) => card.remix.venueRef === ref)).toBe(true);
    }
  });

  it("attaches iría counts and uses them for ranking on the next page load", async () => {
    const { store, rows } = fakeStore();
    const first = await getSuggestionPage(store, new SeedVenueSource(), viewer, { ...query, limit: 30 }, NOW);
    const last = first.cards.filter((c): c is ApiPlanCard => c.kind === "plan").at(-1)!;
    const counted = fakeStore({ counts: { [last.id]: { n: 9, mine: true } } });
    for (const [k, v] of rows) counted.rows.set(k, v);
    const second = await getSuggestionPage(counted.store, new SeedVenueSource(), viewer, { ...query, limit: 30 }, NOW);
    const moved = second.cards.find((c): c is ApiPlanCard => c.kind === "plan" && c.id === last.id)!;
    expect(moved.interest).toEqual({ count: 9, mine: true });
    expect(moved.position).toBeLessThan(last.position);
  });

  it("maps excluded ids back to card keys", async () => {
    const { store } = fakeStore();
    const first = await getSuggestionPage(store, new SeedVenueSource(), viewer, query, NOW);
    const firstPlan = first.cards.find((c) => c.kind === "plan")!;
    const page = await getSuggestionPage(store, new SeedVenueSource(), viewer, { ...query, exclude: [firstPlan.id] }, NOW);
    expect(page.cards.some((c) => c.id === firstPlan.id)).toBe(false);
  });

  it("shows the weekly-count divider with the community's count", async () => {
    const { store } = fakeStore();
    const page = await getSuggestionPage(store, new SeedVenueSource(), viewer, { ...query, limit: 12 }, NOW);
    expect(page.cards[11]).toMatchObject({ kind: "divider", variant: "this_week", weekPlanCount: 3 });
  });
});

describe("signalsFromHistory", () => {
  it("turns own card events into seen, dismissed and remixed keys", () => {
    const suggestion = { template_id: "hora-lectura", type: "casual_meetup" as const, weekday: 5, venue: { source: "seed", source_ref: "v08", categories: ["libreria"] } };
    const key = suggestionKey(COMMUNITY, "hora-lectura", "seed:v08");
    const s = signalsFromHistory(COMMUNITY, [
      { kind: "seen", reason: null, created_at: NOW.toISOString(), suggestion },
      { kind: "dismiss", reason: "venue", created_at: NOW.toISOString(), suggestion },
      { kind: "remix_published", reason: null, created_at: NOW.toISOString(), suggestion },
      { kind: "iria_on", reason: null, created_at: NOW.toISOString(), suggestion: null },
    ]);
    expect([...s.seen]).toEqual([key]);
    expect([...s.remixed]).toEqual([key]);
    expect(s.dismissals).toEqual([{ key, templateId: "hora-lectura", venueRef: "seed:v08", categories: ["libreria"], type: "casual_meetup", weekday: 5, reason: "venue", at: NOW }]);
  });

  it("splits venue refs on the first colon", () => {
    expect(splitVenueRef("seed:v04")).toEqual(["seed", "v04"]);
    expect(splitVenueRef("osm:node:123")).toEqual(["osm", "node:123"]);
  });
});
