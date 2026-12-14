import { describe, expect, it } from "vitest";
import { DECK } from "./config";
import {
  availabilitySlot,
  deal,
  deckSeed,
  isDividerSlot,
  isoWeek,
  rankPool,
  suggestionKey,
  whyLine,
  type DealInput,
} from "./deal";
import { SEED_VENUES } from "./seed-source";
import { SUGGESTION_TEMPLATES } from "./templates";
import type { DealSignals, DealtCard, PlanCard } from "./types";

const COMMUNITY = "00000000-0000-4000-8000-000000000f01";
const NOW = new Date("2026-12-14T18:00:00Z");

function signals(overrides: Partial<DealSignals> = {}): DealSignals {
  return {
    interests: [],
    availability: [],
    modality: null,
    attendedTypes: {},
    seen: new Set(),
    dismissals: [],
    remixed: new Set(),
    interestCounts: {},
    weekPlanCount: 0,
    ...overrides,
  };
}

function input(overrides: Partial<DealInput> = {}): DealInput {
  return {
    communityId: COMMUNITY,
    communityName: "faro",
    role: "member",
    signals: signals(),
    templates: SUGGESTION_TEMPLATES,
    venues: SEED_VENUES,
    seed: deckSeed("faro-test-001", NOW),
    cursor: 0,
    limit: 10,
    now: NOW,
    ...overrides,
  };
}

const plans = (cards: DealtCard[]) => cards.filter((c): c is PlanCard => c.kind === "plan");

describe("deal", () => {
  it("is deterministic for the same viewer, week and cursor", () => {
    expect(deal(input())).toEqual(deal(input()));
  });

  it("pages consistently: two pages of 10 equal one page of 20", () => {
    const first = deal(input({ cursor: 0, limit: 10 }));
    const second = deal(input({ cursor: first.nextCursor, limit: 10 }));
    const both = deal(input({ cursor: 0, limit: 20 }));
    expect([...first.cards, ...second.cards]).toEqual(both.cards);
    expect(second.nextCursor).toBe(both.nextCursor);
  });

  it("uses the content key as the id and the position only as the cursor", () => {
    const { cards } = deal(input({ limit: 20 }));
    for (const card of plans(cards)) {
      expect(card.key).toBe(suggestionKey(COMMUNITY, card.templateId, card.venue?.ref ?? null));
    }
    const other = deal(input({ seed: deckSeed("faro-test-002", NOW), limit: 30 }));
    const keysA = new Set(plans(deal(input({ limit: 30 })).cards).map((c) => c.key));
    const shared = plans(other.cards).filter((c) => keysA.has(c.key));
    expect(shared.length).toBeGreaterThan(0);
  });

  it("reshuffles weekly and stays stable within the week", () => {
    expect(deckSeed("faro-test-001", new Date("2026-12-14T03:00:00Z"))).toBe(deckSeed("faro-test-001", new Date("2026-12-20T20:00:00Z")));
    expect(deckSeed("faro-test-001", NOW)).not.toBe(deckSeed("faro-test-001", new Date("2026-12-21T12:00:00Z")));
    expect(isoWeek(new Date("2026-12-14T12:00:00Z"))).toBe("2026-W51");
    expect(isoWeek(new Date("2027-01-01T12:00:00Z"))).toBe("2026-W53");
  });

  it("puts a divider in every 6th slot", () => {
    const { cards } = deal(input({ limit: 18 }));
    cards.forEach((card) => expect(card.kind === "divider").toBe(isDividerSlot(card.position)));
    expect(cards.filter((c) => c.kind === "divider").map((c) => c.position)).toEqual([5, 11, 17]);
  });

  it("uses the weekly count divider only when there are plans this week", () => {
    const none = deal(input({ limit: 12 })).cards.filter((c) => c.kind === "divider");
    expect(none.map((c) => c.kind === "divider" && c.variant)).toEqual(["from_scratch", "from_scratch"]);
    const some = deal(input({ limit: 12, signals: signals({ weekPlanCount: 4 }) })).cards.filter((c) => c.kind === "divider");
    expect(some[1]).toMatchObject({ variant: "this_week", weekPlanCount: 4 });
  });

  it("never deals two cards in a row from the same venue category, and a venue at most once per 10 cards", () => {
    const ranked = rankPool(input());
    const categoryOf = (c: (typeof ranked)[number]) => {
      const t = SUGGESTION_TEMPLATES.find((x) => x.id === c.templateId)!;
      const v = SEED_VENUES.find((x) => `seed:${x.sourceRef}` === c.venue?.ref);
      return v ? t.venueCategories.find((cat) => v.categories.includes(cat)) : null;
    };
    const head = ranked.slice(0, 40);
    for (let i = 1; i < head.length; i++) {
      const a = categoryOf(head[i - 1]);
      const b = categoryOf(head[i]);
      if (a && b) expect(b).not.toBe(a);
    }
    for (let i = 0; i + DECK.venueWindow <= head.length; i++) {
      const refs = head.slice(i, i + DECK.venueWindow).map((c) => c.venue?.ref).filter(Boolean);
      expect(new Set(refs).size).toBe(refs.length);
    }
  });

  it("doesn't repeat the same idea within 3 cards when the pool allows it", () => {
    const head = rankPool(input({ signals: signals({ interests: ["emprender"] }) })).slice(0, 20);
    for (let i = 2; i < head.length; i++) {
      expect(new Set([head[i - 2].templateId, head[i - 1].templateId, head[i].templateId]).size).toBe(3);
    }
  });

  it("mixes venue categories and puts well-rated places first", () => {
    const cats = ["restaurante", "cafe", "bar", "bodega", "plaza", "parque"] as const;
    const venues = cats.flatMap((cat, i) =>
      [0, 1, 2].map((n) => ({
        source: "test",
        sourceRef: "faro-test-" + String(i * 10 + n).padStart(3, "0"),
        name: cat + " " + n,
        neighborhood: "Centro",
        city: "Mendoza",
        categories: [cat],
        photo: null,
        color: "#222222",
        capacityHint: null,
        rating: n === 0 ? 4.7 : 3.9,
        ratingCount: n === 0 ? 500 : 30,
      })),
    );
    const byRef = new Map(venues.map((v) => ["test:" + v.sourceRef, v]));
    const head = rankPool(input({ venues, signals: signals({ interests: ["emprender"] }) }))
      .filter((c) => c.venue)
      .slice(0, 8)
      .map((c) => byRef.get(c.venue!.ref)!);
    expect(new Set(head.map((v) => v.categories[0])).size).toBeGreaterThanOrEqual(4);
    expect(head.slice(0, 4).every((v) => v.rating === 4.7)).toBe(true);
  });

  it("ranks interest matches first with an honest reason", () => {
    const { cards } = deal(input({ signals: signals({ interests: ["libros"] }) }));
    const first = plans(cards)[0];
    expect(first.templateId).toBe("hora-lectura");
    expect(first.why).toBe("porque te gustan los libros");
  });

  it("filters by role: members never get home plans and see trips as 'sugerir a organizadores'", () => {
    const member = rankPool(input());
    expect(member.some((c) => c.type === "home")).toBe(false);
    const trip = member.find((c) => c.type === "trip");
    expect(trip).toMatchObject({ outcome: "suggest", action: "suggest_to_organizers" });
    expect(member.filter((c) => c.type === "dinner").every((c) => c.outcome === "pending" && c.action === "remix")).toBe(true);

    expect(rankPool(input({ showSuggestOnlyTypes: false })).some((c) => c.type === "trip")).toBe(false);

    const host = rankPool(input({ role: "trusted_host" }));
    expect(host.find((c) => c.type === "home")).toMatchObject({ outcome: "pending", action: "remix" });
    expect(host.find((c) => c.type === "dinner")).toMatchObject({ outcome: "publish" });
  });

  it("moves seen cards to the tail", () => {
    const ranked = rankPool(input());
    const seenKey = ranked[0].key;
    const after = rankPool(input({ signals: signals({ seen: new Set([seenKey]) }) }));
    expect(after.at(-1)!.key).toBe(seenKey);
    expect(after).toHaveLength(ranked.length);
  });

  it("hides dismissed and remixed cards, and pushes similar ones down with a 4-week decay", () => {
    const ranked = rankPool(input({ signals: signals({ interests: ["libros"] }) }));
    const target = ranked[0];
    const remixed = rankPool(input({ signals: signals({ interests: ["libros"], remixed: new Set([target.key]) }) }));
    expect(remixed.some((c) => c.key === target.key)).toBe(false);

    const dismissal = (at: Date) => ({
      key: target.key,
      templateId: target.templateId,
      venueRef: target.venue?.ref ?? null,
      categories: ["cafe" as const, "libreria" as const],
      type: target.type,
      weekday: target.when.weekday,
      reason: "type" as const,
      at,
    });
    const fresh = rankPool(input({ signals: signals({ interests: ["libros"], dismissals: [dismissal(NOW)] }) }));
    expect(fresh.some((c) => c.key === target.key)).toBe(false);
    const sibling = fresh.findIndex((c) => c.templateId === "hora-lectura");
    expect(sibling).toBeGreaterThan(0);

    const old = rankPool(input({ signals: signals({ interests: ["libros"], dismissals: [dismissal(new Date(NOW.getTime() - 40 * 86_400_000))] }) }));
    expect(old[0].templateId).toBe("hora-lectura");
  });

  it("boosts cards other people said iría to", () => {
    const ranked = rankPool(input());
    const last = ranked.at(-1)!;
    const boosted = rankPool(input({ signals: signals({ interestCounts: { [last.key]: 10 } }) }));
    expect(boosted.findIndex((c) => c.key === last.key)).toBeLessThan(ranked.length - 1);
    expect(boosted.find((c) => c.key === last.key)!.interestCount).toBe(10);
  });

  it("skips excluded keys without breaking the cursor", () => {
    const base = deal(input());
    const firstKey = plans(base.cards)[0].key;
    const res = deal(input({ exclude: [firstKey] }));
    expect(plans(res.cards).some((c) => c.key === firstKey)).toBe(false);
    expect(res.cards).toHaveLength(10);
    expect(res.nextCursor).toBe(base.nextCursor + 1);
  });

  it("recycles the deck at a lower rank instead of ending", () => {
    const n = rankPool(input()).length;
    const far = deal(input({ cursor: n * 2, limit: 10 }));
    expect(far.cards).toHaveLength(10);
    expect(plans(far.cards).every((c) => c.recycled)).toBe(true);
    expect(far.nextCursor).toBe(n * 2 + 10);
  });

  it("returns one empty card when there are no venues and no venue-less ideas", () => {
    const res = deal(input({ venues: [], templates: SUGGESTION_TEMPLATES.filter((t) => t.venueCategories.length > 0) }));
    expect(res).toEqual({ empty: true, nextCursor: 1, cards: [{ kind: "divider", key: `${COMMUNITY}:divider:empty`, position: 0, variant: "empty" }] });
    expect(deal(input({ venues: [], templates: [], cursor: 1 })).cards).toEqual([]);
  });

  it("clamps capacity to the venue and prefills remix with the venue and neighbourhood", () => {
    const card = rankPool(input()).find((c) => c.templateId === "cata-chica-malbec" && c.venue?.ref === "seed:v04")!;
    expect(card.capacity).toBe(8);
    expect(card.remix).toMatchObject({ place: "Vinoteca Piedra Bola (demo), Quinta Sección", venueRef: "seed:v04", suggestionKey: card.key, type: "dinner" });
  });

  it("uses cached copy when present and never lets copy write the why line", () => {
    const key = suggestionKey(COMMUNITY, "llamada-grupal", null);
    const card = rankPool(input({ copy: { [key]: { title: "otro título", line: "otra línea", topics: ["a", "b", "c", "d"] } } })).find((c) => c.key === key)!;
    expect(card).toMatchObject({ title: "otro título", line: "otra línea", topics: ["a", "b", "c"], why: "una idea para probar en faro" });
  });

  it("clamps limit and cursor", () => {
    expect(deal(input({ limit: 500 })).cards).toHaveLength(DECK.maxLimit);
    expect(deal(input({ cursor: -4, limit: 3 })).cards.map((c) => c.position)).toEqual([0, 1, 2]);
  });
});

describe("whyLine", () => {
  const t = SUGGESTION_TEMPLATES.find((x) => x.id === "llamada-grupal")!;
  it("only claims what the signals say", () => {
    expect(whyLine(t, signals(), "faro")).toBe("una idea para probar en faro");
    expect(whyLine(t, signals({ modality: "online" }), "faro")).toBe("porque te copan los planes online");
    expect(whyLine(t, signals({ attendedTypes: { group_call: 2 } }), "faro")).toBe("porque ya fuiste a llamadas grupales");
    expect(whyLine(t, signals({ availability: ["noches entre semana"] }), "faro")).toBe("porque elegiste noches entre semana");
  });
});

describe("availabilitySlot", () => {
  it("maps weekday and time to onboarding slots", () => {
    expect(availabilitySlot(3, "21:00")).toBe("noches entre semana");
    expect(availabilitySlot(2, "13:00")).toBe("mediodías");
    expect(availabilitySlot(2, "09:00")).toBeNull();
    expect(availabilitySlot(6, "11:00")).toBe("sábados de día");
    expect(availabilitySlot(6, "21:30")).toBe("sábados a la noche");
    expect(availabilitySlot(0, "10:00")).toBe("domingos a la mañana");
    expect(availabilitySlot(0, "17:30")).toBe("domingos a la tarde");
  });
});

describe("community focus", () => {
  const focus = ["ia", "cripto", "emprender"] as const;

  it("deals only ideas about the community's focus", () => {
    const byId = new Map(SUGGESTION_TEMPLATES.map((t) => [t.id, t]));
    const cards = plans(deal(input({ communityFocus: focus, limit: 30 })).cards);
    expect(cards.length).toBeGreaterThan(15);
    for (const card of cards) {
      expect(byId.get(card.templateId)!.themes.some((theme) => (focus as readonly string[]).includes(theme)), card.templateId).toBe(true);
    }
    expect(new Set(cards.map((c) => c.templateId)).size).toBeGreaterThanOrEqual(6);
  });

  it("says the idea goes with the community's focus, after a personal interest", () => {
    const template = SUGGESTION_TEMPLATES.find((t) => t.id === "cena-cripto")!;
    expect(whyLine(template, signals(), "faro", focus)).toBe("va con el foco de faro: cripto");
    expect(whyLine(template, signals({ interests: ["cenas con gente nueva"] }), "faro", focus)).toBe("porque te gustan las cenas con gente nueva");
    expect(whyLine(template, signals(), "faro")).toBe("una idea para probar en faro");
  });

  it("a community without a focus gets the same deck as before the focus-only ideas existed", () => {
    const general = SUGGESTION_TEMPLATES.filter((t) => !t.focusOnly);
    expect(deal(input())).toEqual(deal(input({ templates: general })));
    expect(deal(input({ communityFocus: [] }))).toEqual(deal(input()));
  });

  it("falls back to the general deck when no idea matches the focus", () => {
    const general = SUGGESTION_TEMPLATES.filter((t) => !t.focusOnly && !t.themes.includes("juegos"));
    expect(deal(input({ templates: general, communityFocus: ["juegos"] }))).toEqual(deal(input({ templates: general })));
  });
});
