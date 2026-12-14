// The JSON the ideas scroll reads (spec section 10): GET /api/c/[slug]/suggestions.
import { z } from "zod";
import { DECK } from "./config";
import type { DealtCard, DividerVariant, PlanCard, RemixPrefill, VenuePhoto } from "./types";

export type SuggestionQuery = { cursor: number; limit: number; exclude: string[] };

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const querySchema = z.object({
  cursor: z.coerce.number().int().min(0).max(1_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(DECK.maxLimit).default(DECK.defaultLimit),
  exclude: z
    .string()
    .default("")
    .transform((raw) => raw.split(",").map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(uuid).max(30)),
});

/** Parses ?cursor&limit&exclude. Returns null on anything malformed (the route answers 400). */
export function parseSuggestionQuery(params: URLSearchParams): SuggestionQuery | null {
  const raw: Record<string, string> = {};
  for (const key of ["cursor", "limit", "exclude"] as const) {
    const value = params.get(key);
    if (value !== null && value !== "") raw[key] = value;
  }
  const parsed = querySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export type ApiPlanCard = {
  kind: "plan";
  /** plan_suggestions.id: the same for everyone who sees this idea. */
  id: string;
  position: number;
  recycled: boolean;
  venue: {
    name: string;
    neighborhood: string | null;
    /** Always null for now: no geolocation (D9). */
    distanceM: number | null;
    photo: VenuePhoto | null;
    color: string;
  } | null;
  title: string;
  line: string;
  why: string;
  capacity: number;
  when: { weekday: number; time: string };
  type: PlanCard["type"];
  locationType: PlanCard["locationType"];
  topics: string[];
  outcome: PlanCard["outcome"];
  action: PlanCard["action"];
  /** Suggested invitees need their own privacy-checked SQL; empty until that lands. */
  invitees: { userId: string; firstName: string; avatarUrl: string | null }[];
  inviteesMore: number;
  /** Counts only, never names. */
  interest: { count: number; mine: boolean };
  remix: RemixPrefill & { suggestionId: string };
  /** A published plan made from this idea; not wired yet. */
  happening: { eventId: string; hostFirstName: string; startsAt: string } | null;
};

export type ApiDividerCard = { kind: "divider"; id: string; position: number; variant: DividerVariant; weekPlanCount?: number };

export type ApiSuggestionCard = ApiPlanCard | ApiDividerCard;

export type SuggestionPage = { cards: ApiSuggestionCard[]; nextCursor: number; empty: boolean };

export function toApiCard(card: DealtCard, id: string, interest: { count: number; mine: boolean }): ApiSuggestionCard {
  if (card.kind === "divider") {
    const divider: ApiDividerCard = { kind: "divider", id: card.key, position: card.position, variant: card.variant };
    if (card.weekPlanCount !== undefined) divider.weekPlanCount = card.weekPlanCount;
    return divider;
  }
  return {
    kind: "plan",
    id,
    position: card.position,
    recycled: card.recycled,
    venue: card.venue
      ? { name: card.venue.name, neighborhood: card.venue.neighborhood, distanceM: null, photo: card.venue.photo, color: card.venue.color }
      : null,
    title: card.title,
    line: card.line,
    why: card.why,
    capacity: card.capacity,
    when: card.when,
    type: card.type,
    locationType: card.locationType,
    topics: card.topics,
    outcome: card.outcome,
    action: card.action,
    invitees: [],
    inviteesMore: 0,
    interest,
    remix: { ...card.remix, suggestionId: id },
    happening: null,
  };
}
