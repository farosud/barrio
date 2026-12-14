// Deterministic dealer for the proponer "ideas para vos" deck (spec section 5).
// deal() is a pure function of (viewer signals, pool, seed, cursor, limit):
// the same week gives the same order on back and refresh, and the seed
// reshuffles it weekly. Nothing is generated ahead or stored per user.
//
// Card identity is the content key (community + template + venue), so the
// same idea is the same card for everyone and iría adds up across people.
// The position is only the cursor.
import { interestLike } from "@/lib/feed/reason-copy";
import { getEventPermission, type EventType, type MemberRole } from "@/lib/policy";
import { FOCUS_THEME_LABELS, type FocusTheme } from "./community-focus";
import { DECK, RANKING_WEIGHTS as W, SUGGESTION_DEFAULTS } from "./config";
import { templateCopy } from "./template-copy";
import { venueQualityBoost } from "./venue-rank";
import {
  venueRef,
  type CardAction,
  type DealSignals,
  type DealtCard,
  type DividerCard,
  type DividerVariant,
  type PlanCard,
  type PlanCopy,
  type SuggestionTemplate,
  type VenueCategory,
  type VenueInput,
} from "./types";

export type DealInput = {
  communityId: string;
  /** As shown in copy ("faro"). */
  communityName: string;
  role: MemberRole;
  /**
   * What the community is about (detectFocus() of its purpose text). When any
   * idea matches, only on-focus ideas are dealt; empty or missing deals the
   * general deck.
   */
  communityFocus?: readonly FocusTheme[];
  signals: DealSignals;
  templates: readonly SuggestionTemplate[];
  /** Venues for the community's city, from the active VenueSource. */
  venues: readonly VenueInput[];
  seed: number;
  cursor: number;
  limit?: number;
  /** Card keys the client already holds (last 30); skipped without moving the cursor's meaning. */
  exclude?: readonly string[];
  /** Cached generated copy per card key; missing keys use the template copy. */
  copy?: Readonly<Record<string, PlanCopy>>;
  /** Show types the viewer can only suggest, with "sugerir a organizadores" (D5). */
  showSuggestOnlyTypes?: boolean;
  now: Date;
};

export type DealResult = {
  cards: DealtCard[];
  /** Never null: the deck recycles at a lower rank and dividers fill gaps. */
  nextCursor: number;
  /** No plan cards at all for this viewer (no venues for the city, or everything hidden). */
  empty: boolean;
};

export type RankedCard = Omit<PlanCard, "position" | "recycled">;

/** Content key of a card. Venue-less ideas use "-". */
export function suggestionKey(communityId: string, templateId: string, venue: string | null): string {
  return `${communityId}:${templateId}:${venue ?? "-"}`;
}

/** FNV-1a, 32-bit. Stable across runtimes. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** ISO-8601 week of a date, in UTC: "2026-W51". */
export function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** seed = hash(userId, ISO week): stable within the week, reshuffled weekly. */
export function deckSeed(userId: string, now: Date): number {
  return hash32(`${userId}:${isoWeek(now)}`);
}

/** The onboarding availability slot (AVAILABILITY_SLOTS) a weekday + "HH:MM" falls in, if any. */
export function availabilitySlot(weekday: number, time: string): string | null {
  const hour = Number.parseInt(time.slice(0, 2), 10);
  if (hour >= 12 && hour < 15 && weekday >= 1 && weekday <= 5) return "mediodías";
  if (weekday >= 1 && weekday <= 5) return hour >= 19 ? "noches entre semana" : null;
  if (weekday === 6) return hour >= 19 ? "sábados a la noche" : "sábados de día";
  return hour < 13 ? "domingos a la mañana" : "domingos a la tarde";
}

const TYPE_PLURAL: Record<EventType, string> = {
  casual_meetup: "juntadas",
  dinner: "cenas",
  workshop: "talleres",
  home: "planes en casas",
  trip: "salidas",
  paid: "planes con pago",
  group_call: "llamadas grupales",
  podcast_live: "podcasts en vivo",
};

/** The first of the idea's themes that the community's focus names, if any. */
export function focusMatch(template: SuggestionTemplate, focus: readonly FocusTheme[] | undefined): FocusTheme | null {
  if (!focus || focus.length === 0) return null;
  return template.themes.find((theme) => focus.includes(theme)) ?? null;
}

/**
 * The ideas a community deals. With a focus that at least one idea matches,
 * only on-focus ideas; otherwise the general ideas (focus-only ones left out).
 */
export function templatesForFocus(
  templates: readonly SuggestionTemplate[],
  focus: readonly FocusTheme[] | undefined,
): readonly SuggestionTemplate[] {
  const onFocus = templates.filter((template) => focusMatch(template, focus) !== null);
  return onFocus.length > 0 ? onFocus : templates.filter((template) => !template.focusOnly);
}

/** Only true, real-data reasons (same honesty rule as rankIdeas). Never a score. */
export function whyLine(
  template: SuggestionTemplate,
  signals: DealSignals,
  communityName: string,
  communityFocus?: readonly FocusTheme[],
): string {
  if (signals.interests.includes(template.tag)) return `porque ${interestLike(template.tag)}`;
  const theme = focusMatch(template, communityFocus);
  if (theme) return `va con el foco de ${communityName}: ${FOCUS_THEME_LABELS[theme]}`;
  if (template.locationType === "online" && (signals.modality === "online" || signals.modality === "híbrido")) {
    return `porque te copan los planes ${signals.modality}`;
  }
  if ((signals.attendedTypes[template.type] ?? 0) > 0) return `porque ya fuiste a ${TYPE_PLURAL[template.type]}`;
  const slot = availabilitySlot(template.weekday, template.time);
  if (slot && signals.availability.includes(slot)) return `porque elegiste ${slot}`;
  return `una idea para probar en ${communityName}`;
}

function actionFor(role: MemberRole, type: EventType, showSuggestOnly: boolean): { outcome: RankedCard["outcome"]; action: CardAction } | null {
  const outcome = getEventPermission(role, type);
  if (outcome === "publish" || outcome === "pending") return { outcome, action: "remix" };
  if (outcome === "suggest" && showSuggestOnly) return { outcome, action: "suggest_to_organizers" };
  return null;
}

type Candidate = {
  card: RankedCard;
  score: number;
  tiebreak: number;
  category: VenueCategory | null;
  venue: string | null;
  seen: boolean;
};

function dismissPenalty(c: { venue: string | null; category: VenueCategory | null; type: EventType; weekday: number }, signals: DealSignals, now: Date): number {
  let penalty = 0;
  for (const d of signals.dismissals) {
    const ageDays = Math.max(0, (now.getTime() - d.at.getTime()) / 86_400_000);
    if (ageDays >= W.dismissDecayDays) continue;
    const decay = 1 - ageDays / W.dismissDecayDays;
    const boost = (dims: readonly string[]) => (d.reason && dims.includes(d.reason) ? W.dismissReasonMultiplier : 1);
    let p = 0;
    if (c.venue && d.venueRef === c.venue) p += W.dismissSameVenue * boost(["venue", "been"]);
    if (c.category && d.categories.includes(c.category)) p += W.dismissSameCategory * boost(["venue"]);
    if (d.type === c.type) p += W.dismissSameType * boost(["type"]);
    if (d.weekday === c.weekday) p += W.dismissSameWeekday * boost(["day"]);
    penalty += p * decay;
  }
  return penalty;
}

function buildPool(input: DealInput): Candidate[] {
  const { signals } = input;
  const showSuggestOnly = input.showSuggestOnlyTypes ?? SUGGESTION_DEFAULTS.showSuggestOnlyTypes;
  const dismissed = new Set(signals.dismissals.map((d) => d.key));
  const pool: Candidate[] = [];

  for (const template of templatesForFocus(input.templates, input.communityFocus)) {
    const permission = actionFor(input.role, template.type, showSuggestOnly);
    if (!permission) continue;

    const slots: { venue: VenueInput | null; category: VenueCategory | null }[] =
      template.venueCategories.length === 0
        ? [{ venue: null, category: null }]
        : input.venues.flatMap((venue) => {
            const category = template.venueCategories.find((c) => venue.categories.includes(c));
            return category ? [{ venue, category }] : [];
          });

    for (const { venue, category } of slots) {
      const ref = venue ? venueRef(venue) : null;
      const key = suggestionKey(input.communityId, template.id, ref);
      if (dismissed.has(key) || signals.remixed.has(key)) continue;

      const copy = input.copy?.[key] ?? templateCopy(template);
      const capacity = venue?.capacityHint ? Math.min(template.capacity, venue.capacityHint) : template.capacity;
      const interestCount = signals.interestCounts[key] ?? 0;
      const place = venue ? (venue.neighborhood ? `${venue.name}, ${venue.neighborhood}` : venue.name) : template.placeHint;

      let score = 0;
      if (signals.interests.includes(template.tag)) score += W.interestMatch;
      score += Math.min(signals.attendedTypes[template.type] ?? 0, W.attendedTypeCap) * W.attendedTypePerPlan;
      const slot = availabilitySlot(template.weekday, template.time);
      if (slot && signals.availability.includes(slot)) score += W.availabilityFit;
      if (template.locationType === "online" && (signals.modality === "online" || signals.modality === "híbrido")) score += W.modalityFit;
      score += Math.min(interestCount, W.socialProofCap) * W.socialProofPerPerson;
      if (venue) score += venueQualityBoost(venue);
      score -= dismissPenalty({ venue: ref, category, type: template.type, weekday: template.weekday }, signals, input.now);

      pool.push({
        score,
        tiebreak: hash32(`${input.seed}:${key}`),
        category,
        venue: ref,
        seen: signals.seen.has(key),
        card: {
          kind: "plan",
          key,
          templateId: template.id,
          venue: venue && ref ? { ref, name: venue.name, neighborhood: venue.neighborhood, photo: venue.photo, color: venue.color } : null,
          title: copy.title,
          line: copy.line,
          why: whyLine(template, signals, input.communityName, input.communityFocus),
          capacity,
          when: { weekday: template.weekday, time: template.time },
          type: template.type,
          locationType: template.locationType,
          topics: copy.topics.slice(0, 3),
          outcome: permission.outcome,
          action: permission.action,
          interestCount,
          remix: {
            suggestionKey: key,
            title: copy.title,
            description: copy.line,
            type: template.type,
            locationType: template.locationType,
            weekday: template.weekday,
            time: template.time,
            capacity,
            place,
            venueRef: ref,
          },
        },
      });
    }
  }
  return pool;
}

const byRank = (a: Candidate, b: Candidate) =>
  b.score - a.score || a.tiebreak - b.tiebreak || (a.card.key < b.card.key ? -1 : a.card.key > b.card.key ? 1 : 0);

/**
 * Greedy diversity: never two cards in a row from the same venue category,
 * the same idea at most once per DECK.templateWindow cards, and a venue at
 * most once per DECK.venueWindow cards. When the pool can't satisfy all of
 * them, the venue window is relaxed first, then the idea window, then the
 * category rule.
 * Seen cards stay behind every unseen card.
 */
function diversify(tiers: Candidate[][]): Candidate[] {
  const out: Candidate[] = [];
  for (const tier of tiers) {
    const remaining = [...tier];
    while (remaining.length > 0) {
      const prev = out.at(-1);
      const recentVenues = new Set(out.slice(-(DECK.venueWindow - 1)).map((c) => c.venue));
      const recentTemplates = new Set(out.slice(-(DECK.templateWindow - 1)).map((c) => c.card.templateId));
      const recentCategories = out.slice(-(DECK.categoryWindow - 1)).map((c) => c.category);
      const categoryOk = (c: Candidate) =>
        c.category === null ||
        ((!prev || c.category !== prev.category) && recentCategories.filter((x) => x === c.category).length < DECK.categoryMaxPerWindow);
      const venueOk = (c: Candidate) => c.venue === null || !recentVenues.has(c.venue);
      const templateOk = (c: Candidate) => !recentTemplates.has(c.card.templateId);
      const freshCategory = (c: Candidate) => c.category === null || !recentCategories.includes(c.category);
      const strict = (c: Candidate) => categoryOk(c) && venueOk(c) && templateOk(c);
      // Rotate categories (café, plaza, bodega, bar...): the best card from a category not in the window goes next.
      let idx = remaining.findIndex((c) => strict(c) && freshCategory(c));
      if (idx < 0) idx = remaining.findIndex(strict);
      if (idx < 0) idx = remaining.findIndex((c) => categoryOk(c) && templateOk(c));
      if (idx < 0) idx = remaining.findIndex(categoryOk);
      if (idx < 0) idx = 0;
      out.push(remaining.splice(idx, 1)[0]);
    }
  }
  return out;
}

/** The full ordered deck for this viewer and week (plan cards only, no positions). */
export function rankPool(input: DealInput): RankedCard[] {
  const pool = buildPool(input);
  const fresh = pool.filter((c) => !c.seen).sort(byRank);
  const seen = pool.filter((c) => c.seen).sort(byRank);
  return diversify([fresh, seen]).map((c) => c.card);
}

export function isDividerSlot(position: number): boolean {
  return (position + 1) % DECK.dividerEvery === 0;
}

/** Index into the ranked plan cards for a non-divider position. */
export function planIndex(position: number): number {
  return position - Math.floor((position + 1) / DECK.dividerEvery);
}

const DIVIDER_CYCLE: readonly DividerVariant[] = ["from_scratch", "this_week", "online"];

function dividerAt(position: number, input: DealInput, hasOnline: boolean): DividerCard {
  const index = Math.floor((position + 1) / DECK.dividerEvery) - 1;
  let variant = DIVIDER_CYCLE[index % DIVIDER_CYCLE.length];
  if (variant === "this_week" && input.signals.weekPlanCount <= 0) variant = "from_scratch";
  if (variant === "online" && !hasOnline) variant = "from_scratch";
  const card: DividerCard = { kind: "divider", key: `${input.communityId}:divider:${position}`, position, variant };
  if (variant === "this_week") card.weekPlanCount = input.signals.weekPlanCount;
  return card;
}

export function deal(input: DealInput): DealResult {
  const limit = Math.min(Math.max(Math.floor(input.limit ?? DECK.defaultLimit), 1), DECK.maxLimit);
  const cursor = Math.max(0, Math.floor(input.cursor));
  const ranked = rankPool(input);

  if (ranked.length === 0) {
    if (cursor > 0) return { cards: [], nextCursor: cursor, empty: true };
    return {
      cards: [{ kind: "divider", key: `${input.communityId}:divider:empty`, position: 0, variant: "empty" }],
      nextCursor: 1,
      empty: true,
    };
  }

  const exclude = new Set(input.exclude ?? []);
  const hasOnline = ranked.some((c) => c.locationType === "online");
  const cards: DealtCard[] = [];
  const maxScan = cursor + limit * 4 + exclude.size;
  let position = cursor;
  while (cards.length < limit && position < maxScan) {
    if (isDividerSlot(position)) {
      cards.push(dividerAt(position, input, hasOnline));
    } else {
      const index = planIndex(position);
      const card = ranked[index % ranked.length];
      if (!exclude.has(card.key)) cards.push({ ...card, position, recycled: index >= ranked.length });
    }
    position++;
  }
  return { cards, nextCursor: position, empty: false };
}
