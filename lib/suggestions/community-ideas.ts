// Plan ideas written for one community from its purpose text ("de qué va la
// comunidad", panel > ajustes). A model drafts them once, when an admin saves
// the purpose; they are stored in community_plan_ideas and the proponer deck
// deals them instead of the general ideas. Nothing is generated per request.
//
// Everything a model returns is untrusted: cleanIdeas() keeps only ideas that
// fit the fixed shape (allowed types, venue categories, lengths) and derives
// the rest (location, id) in code.
import type { EventType, LocationType } from "@/lib/policy";
import { hash32 } from "./deal";
import type { SuggestionTemplate, VenueCategory } from "./types";

export const PURPOSE_MAX_LENGTH = 600;

export const COMMUNITY_IDEAS = {
  /** Ideas asked from the model per community. */
  target: 24,
  /** Fewer usable ideas than this and the general deck stays. */
  min: 6,
  max: 40,
  titleMax: 90,
  lineMax: 200,
  topicMax: 24,
} as const;

/** Types a generated idea may use. Homes, trips and paid plans need checks an idea card can't carry. */
export const IDEA_TYPES = ["casual_meetup", "dinner", "workshop", "group_call", "podcast_live"] as const satisfies readonly EventType[];
export type IdeaType = (typeof IDEA_TYPES)[number];

export const IDEA_VENUE_CATEGORIES = [
  "restaurante",
  "bar",
  "cafe",
  "vinoteca",
  "parque",
  "cowork",
  "libreria",
  "centro_cultural",
  "bodega",
  "plaza",
] as const satisfies readonly VenueCategory[];

const ONLINE_TYPES: ReadonlySet<string> = new Set<IdeaType>(["group_call", "podcast_live"]);

/** What the model is asked for, and what cleanIdeas() accepts. */
export type IdeaDraft = {
  title: string;
  line: string;
  type: string;
  weekday: number;
  time: string;
  capacity: number;
  venueCategories: readonly string[];
  topics: readonly string[];
};

export type CommunityIdea = {
  id: string;
  title: string;
  line: string;
  type: IdeaType;
  locationType: Extract<LocationType, "in_person" | "online">;
  weekday: number;
  time: string;
  capacity: number;
  venueCategories: VenueCategory[];
  placeHint: string;
  topics: string[];
};

export interface PlanIdeaGenerator {
  readonly id: string;
  /** Drafts ideas for the community. Throws when the model can't be reached or declines. */
  generate(input: { communityName: string; purpose: string; city: string; count: number }): Promise<IdeaDraft[]>;
}

const PLACE_HINT: Record<VenueCategory, string> = {
  restaurante: "restaurante, a definir",
  bar: "bar, a definir",
  cafe: "café, a definir",
  vinoteca: "vinoteca, a definir",
  parque: "parque, a coordinar",
  cowork: "cowork, a definir",
  libreria: "librería, a definir",
  centro_cultural: "centro cultural, a definir",
  bodega: "bodega, a coordinar",
  plaza: "plaza, a definir",
};

/** One line of plain text: no markup, no control characters, no links, collapsed spaces. */
function plain(text: unknown, max: number): string {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** Stable id for an idea of this community: the same title gives the same card, so iría survives a regeneration. */
export function ideaId(communityId: string, title: string): string {
  const key = `${communityId}:${title.toLowerCase()}`;
  return `c-${hash32(key).toString(36)}${hash32(`${key}:b`).toString(36)}`;
}

/** Keeps the drafts that fit the fixed shape, cleaned and de-duplicated. Never throws. */
export function cleanIdeas(communityId: string, drafts: readonly unknown[]): CommunityIdea[] {
  const out: CommunityIdea[] = [];
  const seen = new Set<string>();
  for (const raw of drafts) {
    if (!raw || typeof raw !== "object") continue;
    const draft = raw as Partial<IdeaDraft>;
    const title = plain(draft.title, COMMUNITY_IDEAS.titleMax).toLowerCase();
    const line = plain(draft.line, COMMUNITY_IDEAS.lineMax).toLowerCase();
    if (title.length < 8 || line.length < 8) continue;
    if (!(IDEA_TYPES as readonly string[]).includes(draft.type ?? "")) continue;
    const type = draft.type as IdeaType;
    const weekday = Number(draft.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) continue;
    if (typeof draft.time !== "string" || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(draft.time)) continue;
    const capacity = Math.round(Number(draft.capacity));
    if (!Number.isFinite(capacity)) continue;

    const online = ONLINE_TYPES.has(type);
    const venueCategories = online
      ? []
      : [...new Set((Array.isArray(draft.venueCategories) ? draft.venueCategories : []).filter((c): c is VenueCategory =>
          (IDEA_VENUE_CATEGORIES as readonly string[]).includes(c as string),
        ))].slice(0, 3);
    // An in-person idea needs a kind of place, or it can't be paired with a venue.
    if (!online && venueCategories.length === 0) continue;

    const id = ideaId(communityId, title);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      title,
      line,
      type,
      locationType: online ? "online" : "in_person",
      weekday,
      time: draft.time,
      capacity: Math.min(Math.max(capacity, 4), online ? 100 : 30),
      venueCategories,
      placeHint: online ? "online" : PLACE_HINT[venueCategories[0]],
      topics: [...new Set((Array.isArray(draft.topics) ? draft.topics : []).map((t) => plain(t, COMMUNITY_IDEAS.topicMax).toLowerCase()).filter(Boolean))].slice(0, 3),
    });
    if (out.length >= COMMUNITY_IDEAS.max) break;
  }
  return out;
}

/** A stored idea as the dealer takes it. The empty tag never claims a personal-interest match. */
export function toTemplate(idea: CommunityIdea): SuggestionTemplate {
  return {
    id: idea.id,
    tag: "",
    title: idea.title,
    line: idea.line,
    type: idea.type,
    locationType: idea.locationType,
    weekday: idea.weekday,
    time: idea.time,
    capacity: idea.capacity,
    venueCategories: idea.venueCategories,
    placeHint: idea.placeHint,
    topics: idea.topics,
    forCommunity: true,
  };
}
