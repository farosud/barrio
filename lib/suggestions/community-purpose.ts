// Reads and writes a community's purpose text ("de qué va la comunidad") and
// the plan ideas written from it. The reads are their own queries and fail
// soft, so a database that doesn't have the column or table yet (migrations
// are applied to hosted projects by hand) only loses the tailored ideas:
// every page keeps working with the general deck.
import type { createClient } from "@/lib/supabase/server";
import {
  cleanIdeas,
  COMMUNITY_IDEAS,
  IDEA_TYPES,
  toTemplate,
  type CommunityIdea,
  type IdeaType,
  type PlanIdeaGenerator,
} from "./community-ideas";
import { SUGGESTION_TEMPLATES } from "./templates";
import type { SuggestionTemplate, VenueCategory } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Members read their own community's row under RLS. Null when unset or unreadable. */
export async function getCommunityPurpose(supabase: SupabaseServerClient, communityId: string): Promise<string | null> {
  const { data, error } = await supabase.from("communities").select("purpose").eq("id", communityId).maybeSingle();
  if (error || !data) return null;
  const purpose = (data as { purpose?: unknown }).purpose;
  return typeof purpose === "string" && purpose.trim() ? purpose : null;
}

/** Admins only (checked in SQL). An empty text clears it. Returns the saved text. */
export async function setCommunityPurpose(supabase: SupabaseServerClient, communityId: string, purpose: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("set_community_purpose", { p_community_id: communityId, p_purpose: purpose });
  if (error) throw new Error(error.message);
  return typeof data === "string" && data ? data : null;
}

type IdeaRow = {
  idea_id: string;
  title: string;
  line: string;
  type: string;
  location_type: string;
  weekday: number;
  time: string;
  capacity: number;
  venue_categories: string[] | null;
  place_hint: string;
  topics: string[] | null;
};

/** The community's own ideas, oldest first. Empty when there are none or they can't be read. */
export async function getCommunityIdeas(supabase: SupabaseServerClient, communityId: string): Promise<CommunityIdea[]> {
  const { data, error } = await supabase
    .from("community_plan_ideas")
    .select("idea_id, title, line, type, location_type, weekday, time, capacity, venue_categories, place_hint, topics")
    .eq("community_id", communityId)
    .order("position", { ascending: true })
    .limit(COMMUNITY_IDEAS.max);
  if (error || !data) return [];
  return (data as IdeaRow[])
    .filter((row) => (IDEA_TYPES as readonly string[]).includes(row.type))
    .map((row) => ({
      id: row.idea_id,
      title: row.title,
      line: row.line,
      type: row.type as IdeaType,
      locationType: row.location_type === "online" ? "online" : "in_person",
      weekday: row.weekday,
      time: row.time,
      capacity: row.capacity,
      venueCategories: (row.venue_categories ?? []) as VenueCategory[],
      placeHint: row.place_hint,
      topics: row.topics ?? [],
    }));
}

/** What the deck deals: the community's own ideas when it has enough of them, else the general ones. */
export function deckTemplates(ideas: readonly CommunityIdea[]): readonly SuggestionTemplate[] {
  return ideas.length >= COMMUNITY_IDEAS.min ? ideas.map(toTemplate) : SUGGESTION_TEMPLATES;
}

export async function getDeckTemplates(supabase: SupabaseServerClient, communityId: string): Promise<readonly SuggestionTemplate[]> {
  return deckTemplates(await getCommunityIdeas(supabase, communityId));
}

/** Admins only (checked in SQL). Replaces every idea of the community; an empty list clears them. */
export async function replaceCommunityIdeas(supabase: SupabaseServerClient, communityId: string, ideas: readonly CommunityIdea[]): Promise<number> {
  const { data, error } = await supabase.rpc("replace_community_plan_ideas", {
    p_community_id: communityId,
    p_ideas: ideas.map((idea) => ({
      idea_id: idea.id,
      title: idea.title,
      line: idea.line,
      type: idea.type,
      location_type: idea.locationType,
      weekday: idea.weekday,
      time: idea.time,
      capacity: idea.capacity,
      venue_categories: idea.venueCategories,
      place_hint: idea.placeHint,
      topics: idea.topics,
    })),
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export type IdeasOutcome = "written" | "cleared" | "no_model" | "failed";

/**
 * Writes the community's ideas from its purpose and stores them. A cleared
 * purpose clears the ideas. When the model is off or fails, the stored ideas
 * are left as they are and the outcome says so.
 */
export async function refreshCommunityIdeas(
  supabase: SupabaseServerClient,
  generator: PlanIdeaGenerator | null,
  community: { id: string; name: string; city: string },
  purpose: string | null,
): Promise<IdeasOutcome> {
  if (!purpose) {
    await replaceCommunityIdeas(supabase, community.id, []);
    return "cleared";
  }
  if (!generator) return "no_model";
  let ideas: CommunityIdea[];
  try {
    const drafts = await generator.generate({ communityName: community.name, purpose, city: community.city, count: COMMUNITY_IDEAS.target });
    ideas = cleanIdeas(community.id, drafts);
  } catch {
    return "failed";
  }
  if (ideas.length < COMMUNITY_IDEAS.min) return "failed";
  await replaceCommunityIdeas(supabase, community.id, ideas);
  return "written";
}
