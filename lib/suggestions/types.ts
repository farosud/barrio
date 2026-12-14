// Proponer "ideas para vos" scroll: domain types for the suggestion deck
// (spec: proponer-scroll-spec.md sections 5 and 10). Pure data, no I/O.
// The venue source and the copy generator sit behind interfaces so a real
// provider or a model can replace the seed data and the template copy
// without touching the dealer.
import type { EventPermissionOutcome, EventType, LocationType } from "@/lib/policy";
import type { FocusTheme } from "./community-focus";

export type VenueCategory =
  | "restaurante"
  | "bar"
  | "cafe"
  | "vinoteca"
  | "parque"
  | "cowork"
  | "libreria"
  | "centro_cultural"
  | "bodega"
  | "plaza";

export type VenuePhoto = { src: string; color: string; credit: string | null };

/** A venue as a VenueSource returns it. Only facts the source gives; nothing is invented on top. */
export type VenueInput = {
  source: string;
  sourceRef: string;
  name: string;
  neighborhood: string | null;
  city: string;
  categories: readonly VenueCategory[];
  photo: VenuePhoto | null;
  /** Fallback colour for the card when there is no photo. */
  color: string;
  capacityHint: number | null;
  /** Source rating (0-5) and number of reviews, when the source gives them. Used only for ranking, never shown. */
  rating?: number | null;
  ratingCount?: number | null;
};

/** Stable id of a venue across sources: "<source>:<sourceRef>". */
export function venueRef(venue: Pick<VenueInput, "source" | "sourceRef">): string {
  return `${venue.source}:${venue.sourceRef}`;
}

export type VenueQuery = { city: string; categories?: readonly VenueCategory[]; limit: number; cursor?: string };

export interface VenueSource {
  readonly id: string;
  listForCity(query: VenueQuery): Promise<{ venues: VenueInput[]; next?: string }>;
}

/** A plan idea that can be dealt alone (venueCategories empty) or once per matching venue. */
export type SuggestionTemplate = {
  id: string;
  /** Onboarding interest this idea matches, or "online". */
  tag: string;
  title: string;
  line: string;
  type: EventType;
  locationType: LocationType;
  /** 0 (Sunday) - 6 (Saturday). */
  weekday: number;
  /** "HH:MM", 24h. */
  time: string;
  capacity: number;
  /** Venue categories this idea fits. Empty: the idea needs no venue (online, or "a coordinar"). */
  venueCategories: readonly VenueCategory[];
  /** Used as the place when the idea has no venue. */
  placeHint: string;
  topics: readonly string[];
  /** What the idea is about, matched against the community's focus (community-focus.ts). */
  themes: readonly FocusTheme[];
  /** Too specific for a general deck: only dealt in a community whose focus matches one of its themes. */
  focusOnly?: boolean;
};

export type PlanCopy = { title: string; line: string; topics: string[] };

/** Writes a card's title, line and topics. Never the "why" line: that is always computed from real signals. */
export interface PlanCopyGenerator {
  readonly id: string;
  draft(input: { template: SuggestionTemplate; venue: VenueInput | null; communityName: string }): Promise<PlanCopy>;
}

/** What the viewer can do with a card: remix it into a plan, or (types they can only suggest) send it to organizers. */
export type CardAction = "remix" | "suggest_to_organizers";

/** Everything the create sheet needs to prefill, so remixing makes no extra fetch. */
export type RemixPrefill = {
  suggestionKey: string;
  title: string;
  description: string;
  type: EventType;
  locationType: LocationType;
  weekday: number;
  time: string;
  capacity: number;
  place: string;
  venueRef: string | null;
};

export type PlanCard = {
  kind: "plan";
  /** Content key (community + template + venue): the same card has the same key for every member, so iría adds up. */
  key: string;
  /** Deck position; the cursor, never the identity. */
  position: number;
  /** True when the deck ran out and this card is a repeat at a lower rank. */
  recycled: boolean;
  templateId: string;
  venue: { ref: string; name: string; neighborhood: string | null; photo: VenuePhoto | null; color: string } | null;
  title: string;
  line: string;
  why: string;
  capacity: number;
  when: { weekday: number; time: string };
  type: EventType;
  locationType: LocationType;
  topics: string[];
  outcome: Extract<EventPermissionOutcome, "publish" | "pending" | "suggest">;
  action: CardAction;
  interestCount: number;
  remix: RemixPrefill;
};

export type DividerVariant = "from_scratch" | "this_week" | "online" | "empty";

export type DividerCard = {
  kind: "divider";
  key: string;
  position: number;
  variant: DividerVariant;
  /** Only for "this_week". */
  weekPlanCount?: number;
};

export type DealtCard = PlanCard | DividerCard;

export type DismissReason = "venue" | "type" | "day" | "been";

export type Dismissal = {
  key: string;
  templateId: string;
  venueRef: string | null;
  categories: readonly VenueCategory[];
  type: EventType;
  weekday: number;
  reason: DismissReason | null;
  at: Date;
};

/** Real signals about the viewer. Every "why" line comes from one of these. */
export type DealSignals = {
  interests: readonly string[];
  /** Onboarding availability slots (lib/onboarding/taxonomy.ts AVAILABILITY_SLOTS). */
  availability: readonly string[];
  modality: "online" | "presencial" | "híbrido" | null;
  /** How many plans of each type they went to. */
  attendedTypes: Readonly<Partial<Record<EventType, number>>>;
  seen: ReadonlySet<string>;
  dismissals: readonly Dismissal[];
  remixed: ReadonlySet<string>;
  /** iría counts per card key. */
  interestCounts: Readonly<Record<string, number>>;
  /** Published plans in the community this week (for the "esta semana ya hay N planes" divider). */
  weekPlanCount: number;
};
