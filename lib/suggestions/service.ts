// Builds one page of the ideas scroll for a member: reads their real signals,
// deals the deck (lib/suggestions/deal.ts), materializes the dealt cards as
// plan_suggestions rows (deal_suggestions(), idempotent) and attaches iría
// counts. All reads go through the member's own session and RLS; the store
// interface keeps the orchestration unit-testable without a database.
import type { EventType, MemberRole } from "@/lib/policy";
import type { createClient } from "@/lib/supabase/server";
import { toApiCard, type SuggestionPage, type SuggestionQuery } from "./api";
import { detectFocus } from "./community-focus";
import { RANKING_WEIGHTS } from "./config";
import { deal, deckSeed, suggestionKey } from "./deal";
import { SUGGESTION_TEMPLATES } from "./templates";
import type { DealSignals, DismissReason, Dismissal, PlanCard, SuggestionTemplate, VenueCategory, VenueSource } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type VenueKeyRow = { source: string; source_ref: string; categories?: string[] | null } | null;

export type HistoryRow = {
  kind: string;
  reason: string | null;
  created_at: string;
  suggestion: { template_id: string; type: EventType; weekday: number; venue: VenueKeyRow } | null;
};

export type CommunitySuggestionRow = { id: string; template_id: string; venue: VenueKeyRow };

export type MaterializeCard = {
  template_id: string;
  venue_source: string | null;
  venue_source_ref: string | null;
  type: EventType;
  location_type: string;
  weekday: number;
  time: string;
  capacity: number;
  topics: string[];
};

export type MaterializedRow = { suggestion_id: string | null; template_id: string; venue_source: string | null; venue_source_ref: string | null };

export type InterestCountRow = { suggestion_id: string; interest_count: number; mine: boolean };

export interface SuggestionStore {
  profileSignals(userId: string): Promise<Pick<DealSignals, "interests" | "availability" | "modality">>;
  attendedTypes(userId: string, now: Date): Promise<Partial<Record<EventType, number>>>;
  history(userId: string, communityId: string, since: Date): Promise<HistoryRow[]>;
  weekPlanCount(communityId: string, now: Date): Promise<number>;
  communitySuggestions(communityId: string): Promise<CommunitySuggestionRow[]>;
  interestCounts(ids: string[]): Promise<InterestCountRow[]>;
  materialize(communityId: string, cards: MaterializeCard[]): Promise<MaterializedRow[]>;
}

export type SuggestionViewer = {
  userId: string;
  communityId: string;
  communityName: string;
  role: MemberRole;
  city: string;
  /** The community's purpose text as its admin wrote it (untrusted; only matched against the fixed themes). */
  communityPurpose?: string | null;
};

/** "seed:v04" -> ["seed", "v04"]. */
export function splitVenueRef(ref: string): [string, string] {
  const i = ref.indexOf(":");
  return [ref.slice(0, i), ref.slice(i + 1)];
}

const refOf = (venue: VenueKeyRow) => (venue ? `${venue.source}:${venue.source_ref}` : null);

const DISMISS_REASONS: ReadonlySet<string> = new Set<DismissReason>(["venue", "type", "day", "been"]);

/** Turns the member's own card events into dealer signals. */
export function signalsFromHistory(communityId: string, rows: readonly HistoryRow[]): Pick<DealSignals, "seen" | "dismissals" | "remixed"> {
  const seen = new Set<string>();
  const remixed = new Set<string>();
  const dismissals: Dismissal[] = [];
  for (const row of rows) {
    if (!row.suggestion) continue;
    const venue = refOf(row.suggestion.venue);
    const key = suggestionKey(communityId, row.suggestion.template_id, venue);
    if (row.kind === "seen") seen.add(key);
    else if (row.kind === "remix_published") remixed.add(key);
    else if (row.kind === "dismiss") {
      dismissals.push({
        key,
        templateId: row.suggestion.template_id,
        venueRef: venue,
        categories: (row.suggestion.venue?.categories ?? []) as VenueCategory[],
        type: row.suggestion.type,
        weekday: row.suggestion.weekday,
        reason: row.reason && DISMISS_REASONS.has(row.reason) ? (row.reason as DismissReason) : null,
        at: new Date(row.created_at),
      });
    }
  }
  return { seen, dismissals, remixed };
}

async function countsFor(store: SuggestionStore, ids: string[]): Promise<Map<string, InterestCountRow>> {
  const out = new Map<string, InterestCountRow>();
  for (let i = 0; i < ids.length; i += 100) {
    for (const row of await store.interestCounts(ids.slice(i, i + 100))) out.set(row.suggestion_id, row);
  }
  return out;
}

export async function getSuggestionPage(
  store: SuggestionStore,
  venueSource: VenueSource,
  viewer: SuggestionViewer,
  query: SuggestionQuery,
  now: Date,
  templates: readonly SuggestionTemplate[] = SUGGESTION_TEMPLATES,
): Promise<SuggestionPage> {
  const since = new Date(now.getTime() - RANKING_WEIGHTS.dismissDecayDays * 86_400_000);
  const [profile, attendedTypes, history, weekPlanCount, existing, venues] = await Promise.all([
    store.profileSignals(viewer.userId),
    store.attendedTypes(viewer.userId, now),
    store.history(viewer.userId, viewer.communityId, since),
    store.weekPlanCount(viewer.communityId, now),
    store.communitySuggestions(viewer.communityId),
    venueSource.listForCity({ city: viewer.city, limit: 500 }),
  ]);

  const keyById = new Map(existing.map((row) => [row.id, suggestionKey(viewer.communityId, row.template_id, refOf(row.venue))]));
  const existingCounts = await countsFor(store, existing.map((row) => row.id));
  const interestCounts: Record<string, number> = {};
  for (const [id, row] of existingCounts) {
    const key = keyById.get(id);
    if (key) interestCounts[key] = row.interest_count;
  }

  const dealt = deal({
    communityId: viewer.communityId,
    communityName: viewer.communityName,
    role: viewer.role,
    communityFocus: detectFocus(viewer.communityPurpose),
    signals: { ...profile, attendedTypes, weekPlanCount, interestCounts, ...signalsFromHistory(viewer.communityId, history) },
    templates,
    venues: venues.venues,
    seed: deckSeed(viewer.userId, now),
    cursor: query.cursor,
    limit: query.limit,
    exclude: query.exclude.map((id) => keyById.get(id)).filter((key): key is string => Boolean(key)),
    now,
  });

  const plans = dealt.cards.filter((c): c is PlanCard => c.kind === "plan");
  const unique = [...new Map(plans.map((c) => [c.key, c])).values()];
  const materialized = unique.length
    ? await store.materialize(
        viewer.communityId,
        unique.map((c) => {
          const [source, sourceRef] = c.venue ? splitVenueRef(c.venue.ref) : [null, null];
          return {
            template_id: c.templateId,
            venue_source: source,
            venue_source_ref: sourceRef,
            type: c.type,
            location_type: c.locationType,
            weekday: c.when.weekday,
            time: c.when.time,
            capacity: c.capacity,
            topics: c.topics,
          };
        }),
      )
    : [];

  const idByKey = new Map<string, string>();
  for (const row of materialized) {
    if (!row.suggestion_id) continue;
    const venue = row.venue_source && row.venue_source_ref ? `${row.venue_source}:${row.venue_source_ref}` : null;
    idByKey.set(suggestionKey(viewer.communityId, row.template_id, venue), row.suggestion_id);
  }
  const batchCounts = await countsFor(store, [...new Set(idByKey.values())]);

  const cards = dealt.cards.flatMap((card) => {
    if (card.kind === "divider") return [toApiCard(card, card.key, { count: 0, mine: false })];
    const id = idByKey.get(card.key);
    // A venue the database doesn't know (not ingested yet, or retired) never reaches the member.
    if (!id) return [];
    const counts = batchCounts.get(id);
    return [toApiCard(card, id, { count: counts?.interest_count ?? 0, mine: counts?.mine ?? false })];
  });

  return { cards, nextCursor: dealt.nextCursor, empty: dealt.empty };
}

function startOfWeek(now: Date): Date {
  const d = new Date(now);
  const day = d.getUTCDay() || 7;
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d;
}

/** The Supabase-backed store: every read is the member's own session under RLS. */
export function createSupabaseSuggestionStore(supabase: SupabaseServerClient): SuggestionStore {
  return {
    async profileSignals(userId) {
      const [{ data: profile }, { data: priv }] = await Promise.all([
        supabase.from("profiles").select("interests").eq("user_id", userId).maybeSingle(),
        supabase.from("profile_private").select("availability, preferences").eq("user_id", userId).maybeSingle(),
      ]);
      const availability = (priv?.availability ?? {}) as Record<string, boolean>;
      const modality = (priv?.preferences as { modality?: string | null } | null)?.modality ?? null;
      return {
        interests: (profile?.interests as string[] | null) ?? [],
        availability: Object.keys(availability).filter((slot) => availability[slot]),
        modality: modality === "online" || modality === "presencial" || modality === "híbrido" ? modality : null,
      };
    },
    async attendedTypes(userId, now) {
      const { data } = await supabase
        .from("rsvps")
        .select("events!inner(type, start_at)")
        .eq("user_id", userId)
        .eq("status", "going")
        .lt("events.start_at", now.toISOString())
        .limit(500);
      const out: Partial<Record<EventType, number>> = {};
      for (const row of (data ?? []) as { events: { type: EventType } | { type: EventType }[] | null }[]) {
        const event = Array.isArray(row.events) ? row.events[0] : row.events;
        if (event) out[event.type] = (out[event.type] ?? 0) + 1;
      }
      return out;
    },
    async history(userId, communityId, since) {
      const { data } = await supabase
        .from("suggestion_events")
        .select("kind, reason, created_at, suggestion:plan_suggestions!inner(template_id, type, weekday, community_id, venue:venues(source, source_ref, categories))")
        .eq("user_id", userId)
        .eq("suggestion.community_id", communityId)
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(1000);
      return ((data ?? []) as unknown as HistoryRow[]).map((row) => ({
        ...row,
        suggestion: Array.isArray(row.suggestion) ? (row.suggestion[0] ?? null) : row.suggestion,
      }));
    },
    async weekPlanCount(communityId, now) {
      const start = startOfWeek(now);
      const end = new Date(start.getTime() + 7 * 86_400_000);
      const { count } = await supabase
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("status", "published")
        .gte("start_at", start.toISOString())
        .lt("start_at", end.toISOString());
      return count ?? 0;
    },
    async communitySuggestions(communityId) {
      const { data } = await supabase
        .from("plan_suggestions")
        .select("id, template_id, venue:venues(source, source_ref)")
        .eq("community_id", communityId)
        .limit(1000);
      return ((data ?? []) as unknown as CommunitySuggestionRow[]).map((row) => ({
        ...row,
        venue: Array.isArray(row.venue) ? (row.venue[0] ?? null) : row.venue,
      }));
    },
    async interestCounts(ids) {
      if (ids.length === 0) return [];
      const { data, error } = await supabase.rpc("get_suggestion_interest_counts", { p_ids: ids });
      if (error) throw new Error(error.message);
      return (data ?? []) as InterestCountRow[];
    },
    async materialize(communityId, cards) {
      const { data, error } = await supabase.rpc("deal_suggestions", { p_community_id: communityId, p_cards: cards });
      if (error) throw new Error(error.message);
      return (data ?? []) as MaterializedRow[];
    },
  };
}
