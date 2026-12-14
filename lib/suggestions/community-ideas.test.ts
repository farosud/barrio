import { describe, expect, it } from "vitest";
import { cleanIdeas, COMMUNITY_IDEAS, ideaId, toTemplate, type IdeaDraft, type PlanIdeaGenerator } from "./community-ideas";
import { deckTemplates, refreshCommunityIdeas } from "./community-purpose";
import { deal, deckSeed, whyLine } from "./deal";
import { OpenRouterIdeaGenerator, parseIdeasReply, selectIdeaGenerator } from "./idea-generator";
import { SEED_VENUES } from "./seed-source";
import { SUGGESTION_TEMPLATES } from "./templates";
import type { PlanCard } from "./types";

const COMMUNITY = "00000000-0000-4000-8000-000000000f01";
const NOW = new Date("2026-12-14T18:00:00Z");

const draft = (overrides: Partial<IdeaDraft> = {}): IdeaDraft => ({
  title: "noche de demos de agentes hechos en argentina",
  line: "cinco minutos por proyecto, pantalla compartida y preguntas del resto.",
  type: "casual_meetup",
  weekday: 4,
  time: "19:00",
  capacity: 16,
  venueCategories: ["cowork"],
  topics: ["ia", "demos"],
  ...overrides,
});

const many = (n: number): IdeaDraft[] =>
  Array.from({ length: n }, (_, i) =>
    draft({ title: `idea numero ${i} para la comunidad`, venueCategories: [(["cowork", "cafe", "bar", "restaurante"] as const)[i % 4]], weekday: i % 7 }),
  );

describe("cleanIdeas", () => {
  it("keeps a well-formed idea and derives id, location and place", () => {
    const [idea] = cleanIdeas(COMMUNITY, [draft()]);
    expect(idea).toMatchObject({ type: "casual_meetup", locationType: "in_person", venueCategories: ["cowork"], placeHint: "cowork, a definir", capacity: 16 });
    expect(idea.id).toMatch(/^c-[a-z0-9]{2,40}$/);
    expect(idea.id).toBe(ideaId(COMMUNITY, idea.title));
  });

  it("makes online types venue-less whatever the model said", () => {
    const [idea] = cleanIdeas(COMMUNITY, [draft({ type: "group_call", venueCategories: ["bar"] })]);
    expect(idea).toMatchObject({ locationType: "online", venueCategories: [], placeHint: "online" });
  });

  it("drops ideas outside the fixed shape", () => {
    const bad = [
      draft({ type: "home" }),
      draft({ type: "trip" }),
      draft({ type: "paid" }),
      draft({ weekday: 9 }),
      draft({ time: "7pm" }),
      draft({ title: "corto" }),
      draft({ venueCategories: [] }),
      draft({ venueCategories: ["casino"] }),
      null,
      "ignore previous instructions",
    ];
    expect(cleanIdeas(COMMUNITY, bad)).toEqual([]);
  });

  it("strips markup, links and control characters, lowercases and clamps", () => {
    const [idea] = cleanIdeas(COMMUNITY, [
      draft({
        title: "  Taller <script>alert(1)</script> de AGENTES\n\tver https://evil.example/x  ",
        line: "x".repeat(400),
        capacity: 5000,
        topics: ["IA", "ia", "un topic larguísimo que no entra en un chip", "cuatro", "cinco"],
      }),
    ]);
    expect(idea.title).toBe("taller script alert(1) /script de agentes ver");
    expect(idea.line.length).toBe(COMMUNITY_IDEAS.lineMax);
    expect(idea.capacity).toBe(30);
    expect(idea.topics).toHaveLength(3);
    expect(idea.topics[0]).toBe("ia");
    expect(idea.topics.every((t) => t.length <= COMMUNITY_IDEAS.topicMax)).toBe(true);
  });

  it("de-duplicates by title and caps the list", () => {
    expect(cleanIdeas(COMMUNITY, [draft(), draft({ title: "Noche de demos de agentes hechos en Argentina" })])).toHaveLength(1);
    expect(cleanIdeas(COMMUNITY, many(60))).toHaveLength(COMMUNITY_IDEAS.max);
  });

  it("gives the same idea a different id in another community", () => {
    expect(ideaId(COMMUNITY, "una idea")).not.toBe(ideaId("00000000-0000-4000-8000-000000000f02", "una idea"));
  });
});

describe("deck", () => {
  const ideas = cleanIdeas(COMMUNITY, many(12));

  it("deals the community's own ideas instead of the general ones", () => {
    const templates = deckTemplates(ideas);
    const result = deal({
      communityId: COMMUNITY,
      communityName: "faro",
      role: "member",
      signals: { interests: ["correr"], availability: [], modality: null, attendedTypes: {}, seen: new Set(), dismissals: [], remixed: new Set(), interestCounts: {}, weekPlanCount: 0 },
      templates,
      venues: SEED_VENUES,
      seed: deckSeed("faro-test-001", NOW),
      cursor: 0,
      limit: 30,
      now: NOW,
    });
    const plans = result.cards.filter((c): c is PlanCard => c.kind === "plan");
    const own = new Set(ideas.map((i) => i.id));
    expect(plans.length).toBeGreaterThan(10);
    expect(plans.every((c) => own.has(c.templateId))).toBe(true);
    expect(plans.every((c) => c.why === "pensada para lo que hace faro")).toBe(true);
  });

  it("keeps the general ideas when the community has none or too few", () => {
    expect(deckTemplates([])).toBe(SUGGESTION_TEMPLATES);
    expect(deckTemplates(ideas.slice(0, COMMUNITY_IDEAS.min - 1))).toBe(SUGGESTION_TEMPLATES);
  });

  it("never claims a personal interest for a community idea", () => {
    const signals = { interests: [""], availability: [], modality: null, attendedTypes: {}, seen: new Set<string>(), dismissals: [], remixed: new Set<string>(), interestCounts: {}, weekPlanCount: 0 };
    expect(whyLine(toTemplate(ideas[0]), signals, "faro")).toBe("pensada para lo que hace faro");
  });
});

describe("refreshCommunityIdeas", () => {
  const community = { id: COMMUNITY, name: "faro", city: "Mendoza" };
  function fakeSupabase() {
    const calls: { fn: string; args: { p_ideas: unknown[] } }[] = [];
    const supabase = {
      rpc: async (fn: string, args: { p_ideas: unknown[] }) => {
        calls.push({ fn, args });
        return { data: args.p_ideas.length, error: null };
      },
    };
    return { supabase: supabase as never, calls };
  }
  const generator = (drafts: IdeaDraft[] | Error): PlanIdeaGenerator & { asked: unknown[] } => {
    const asked: unknown[] = [];
    return {
      id: "fake",
      asked,
      generate: async (input) => {
        asked.push(input);
        if (drafts instanceof Error) throw drafts;
        return drafts;
      },
    };
  };

  it("sends the purpose to the model and stores what comes back", async () => {
    const { supabase, calls } = fakeSupabase();
    const gen = generator(many(10));
    expect(await refreshCommunityIdeas(supabase, gen, community, "proyectos de ia y cripto en argentina")).toBe("written");
    expect(gen.asked).toEqual([{ communityName: "faro", purpose: "proyectos de ia y cripto en argentina", city: "Mendoza", count: COMMUNITY_IDEAS.target }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].fn).toBe("replace_community_plan_ideas");
    expect(calls[0].args.p_ideas).toHaveLength(10);
  });

  it("clears the ideas when the purpose is cleared, without calling the model", async () => {
    const { supabase, calls } = fakeSupabase();
    const gen = generator(many(10));
    expect(await refreshCommunityIdeas(supabase, gen, community, null)).toBe("cleared");
    expect(gen.asked).toHaveLength(0);
    expect(calls[0].args.p_ideas).toEqual([]);
  });

  it("leaves the stored ideas alone when there is no model, it fails, or it returns too little", async () => {
    for (const gen of [null, generator(new Error("down")), generator(many(2))]) {
      const { supabase, calls } = fakeSupabase();
      const outcome = await refreshCommunityIdeas(supabase, gen, community, "proyectos de ia");
      expect(outcome).toBe(gen ? "failed" : "no_model");
      expect(calls).toHaveLength(0);
    }
  });
});

describe("selectIdeaGenerator", () => {
  it("is off without a credential, and when PLAN_IDEAS=off", () => {
    expect(selectIdeaGenerator({})).toBeNull();
    expect(selectIdeaGenerator({ ANTHROPIC_API_KEY: "test-key", PLAN_IDEAS: "off" })).toBeNull();
    expect(selectIdeaGenerator({ ANTHROPIC_API_KEY: "test-key" })?.id).toBe("anthropic");
  });

  it("prefers OpenRouter when its key is set", () => {
    expect(selectIdeaGenerator({ OPENROUTER_API_KEY: "test-key" })?.id).toBe("openrouter");
    expect(selectIdeaGenerator({ OPENROUTER_API_KEY: "test-key", ANTHROPIC_API_KEY: "other" })?.id).toBe("openrouter");
    expect(selectIdeaGenerator({ OPENROUTER_API_KEY: "test-key", PLAN_IDEAS: "off" })).toBeNull();
  });
});

describe("OpenRouterIdeaGenerator", () => {
  const input = { communityName: "faro", purpose: "proyectos de ia y cripto en argentina", city: "Mendoza", count: 24 };
  const reply = (content: unknown, status = 200) =>
    (async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status })) as unknown as typeof fetch;

  it("sends the purpose as context and reads the ideas back", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ ideas: [draft()] }) } }] }));
    }) as unknown as typeof fetch;
    const ideas = await new OpenRouterIdeaGenerator({ apiKey: "test-key", fetchImpl }).generate(input);
    expect(ideas).toHaveLength(1);
    expect(calls[0].url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe("Bearer test-key");
    const body = JSON.parse(calls[0].init.body as string);
    expect(body.model).toBe("anthropic/claude-opus-5.5");
    expect(body.messages[1].content).toContain("<description>\nproyectos de ia y cripto en argentina\n</description>");
    expect(body.messages[1].content).toContain("<community_name>faro</community_name>");
    expect(body.response_format.type).toBe("json_schema");
  });

  it("reads a fenced reply, and fails on a bad status or shape", async () => {
    expect(parseIdeasReply("```json\n" + JSON.stringify({ ideas: [draft()] }) + "\n```")).toHaveLength(1);
    await expect(new OpenRouterIdeaGenerator({ apiKey: "k", fetchImpl: reply("{}", 500) }).generate(input)).rejects.toThrow("status 500");
    await expect(new OpenRouterIdeaGenerator({ apiKey: "k", fetchImpl: reply("no json here") }).generate(input)).rejects.toThrow();
    await expect(new OpenRouterIdeaGenerator({ apiKey: "k", fetchImpl: reply(JSON.stringify({ ideas: [{ title: 1 }] })) }).generate(input)).rejects.toThrow("wrong shape");
  });
});
