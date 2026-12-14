// Ticket 008 ranking v0: a weighted score for ordering only - the score
// itself is never shown anywhere (brief.md: "reason line, no match %").
// Every signal is a 0..1 value; 0.5 means "neutral default", used for
// every signal where P0a has no real data yet (brief.md: "signals we
// don't have yet use neutral defaults") - a neutral signal never produces
// a reason line, since there is nothing honest to say about it.
import type { EventType, LocationType } from "@/lib/policy";
import type { FeedEvent, MemberSignals } from "./types";
import { goingReason, interestReason, NEW_PLAN_REASON, titleMentionsInterest, type InterestMatchVia } from "./reason-copy";

export const WEIGHTS = {
  interest: 0.3,
  time: 0.2,
  social: 0.15,
  zone: 0.1,
  format: 0.1,
  hostQuality: 0.1,
  novelty: 0.05,
} as const;

const NEUTRAL = 0.5;

/** "menos de esto": a plan of a type the member asked for less of keeps this share of its score. */
export const LESS_OF_TYPE_FACTOR = 0.5;

/**
 * No tags-authoring UI exists yet (ticket 006's propose form doesn't ask
 * for them), so most member-proposed events have empty `tags` - this maps
 * each event type to the interests it's most likely to appeal to, the same
 * role the clickable demo's FORMAT_TAG table plays, as a stand-in until
 * events carry their own tags.
 */
export const EVENT_TYPE_RELATED_INTERESTS: Record<EventType, string[]> = {
  casual_meetup: ["cenas con gente nueva", "música en vivo"],
  dinner: ["cenas con gente nueva"],
  workshop: ["construir cosas", "finanzas"],
  home: ["cenas con gente nueva"],
  trip: ["caminar", "fotografía"],
  paid: [],
  group_call: ["emprender"],
  podcast_live: ["emprender", "libros"],
};

const LOCATION_TO_MODALITY: Record<LocationType, "online" | "presencial" | "híbrido"> = {
  in_person: "presencial",
  online: "online",
  hybrid: "híbrido",
};

/**
 * A coarse day/time bucket for `startAt`, matching
 * lib/onboarding/taxonomy.ts's AVAILABILITY_SLOTS - the slots are
 * deliberately coarse (no weekday-morning bucket exists), so a weekday
 * morning falls back to "noches entre semana" like any other weekday time.
 *
 * Reads the day/hour in `timeZone` (the event's community - Faro is
 * `America/Argentina/Mendoza`) via Intl, not the server process's own
 * local time zone: a server running in UTC (or any zone other than the
 * community's) would otherwise bucket every event into the wrong slot.
 */
export function slotForStartAt(startAt: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(
    startAt,
  );
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");

  if (weekday === "Sun") return hour < 13 ? "domingos a la mañana" : "domingos a la tarde";
  if (weekday === "Sat") return hour < 18 ? "sábados de día" : "sábados a la noche";
  if (hour >= 11 && hour < 16) return "mediodías";
  return "noches entre semana";
}

export type SignalBreakdown = {
  interest: { score: number; matchedInterest: string | null; matchedVia: InterestMatchVia | null };
  time: { score: number; slot: string };
  zone: { score: number; matchedZone: string | null };
  format: { score: number; modality: "online" | "presencial" | "híbrido" | null };
  social: { score: number };
  hostQuality: { score: number };
  novelty: { score: number };
};

function scoreInterest(event: FeedEvent, member: MemberSignals): SignalBreakdown["interest"] {
  const none = { score: NEUTRAL, matchedInterest: null, matchedVia: null } as const;
  if (member.interests.length === 0) return none;
  // The plan itself naming the interest beats its tags, which beat a guess from its type.
  const byTitle = member.interests.find((interest) => titleMentionsInterest(event.title, interest));
  if (byTitle) return { score: 1, matchedInterest: byTitle, matchedVia: "title" };
  const tags = new Set(event.tags);
  const byTag = member.interests.find((interest) => tags.has(interest));
  if (byTag) return { score: 1, matchedInterest: byTag, matchedVia: "tag" };
  const related = new Set(EVENT_TYPE_RELATED_INTERESTS[event.type]);
  const byType = member.interests.find((interest) => related.has(interest));
  return byType ? { score: 1, matchedInterest: byType, matchedVia: "type" } : none;
}

function scoreTime(event: FeedEvent, member: MemberSignals, timeZone: string): SignalBreakdown["time"] {
  const slot = slotForStartAt(new Date(event.startAt), timeZone);
  if (Object.keys(member.availability).length === 0) return { score: NEUTRAL, slot };
  return { score: member.availability[slot] ? 1 : 0.3, slot };
}

function scoreZone(event: FeedEvent, member: MemberSignals): SignalBreakdown["zone"] {
  if (!event.zone || member.zones.length === 0) return { score: NEUTRAL, matchedZone: null };
  const match = member.zones.find((zone) => zone.toLowerCase() === event.zone!.toLowerCase());
  return match ? { score: 1, matchedZone: match } : { score: 0.3, matchedZone: null };
}

function scoreFormat(event: FeedEvent, member: MemberSignals): SignalBreakdown["format"] {
  if (!member.modality) return { score: NEUTRAL, modality: null };
  const eventModality = LOCATION_TO_MODALITY[event.locationType];
  return member.modality === eventModality ? { score: 1, modality: member.modality } : { score: 0.3, modality: null };
}

function scoreNovelty(event: FeedEvent, member: MemberSignals): SignalBreakdown["novelty"] {
  return { score: member.pastGoingTypes.has(event.type) ? 0.4 : 1 };
}

export function scoreEvent(
  event: FeedEvent,
  member: MemberSignals,
  timeZone: string,
): { score: number; breakdown: SignalBreakdown } {
  const interest = scoreInterest(event, member);
  const time = scoreTime(event, member, timeZone);
  const zone = scoreZone(event, member);
  const format = scoreFormat(event, member);
  const social = { score: NEUTRAL }; // no social graph in P0a - neutral default (brief.md).
  const hostQuality = { score: NEUTRAL }; // no feedback-derived host rating yet - neutral default.
  const novelty = scoreNovelty(event, member);

  const score =
    WEIGHTS.interest * interest.score +
    WEIGHTS.time * time.score +
    WEIGHTS.social * social.score +
    WEIGHTS.zone * zone.score +
    WEIGHTS.format * format.score +
    WEIGHTS.hostQuality * hostQuality.score +
    WEIGHTS.novelty * novelty.score;

  const factor = member.lessTypes?.has(event.type) ? LESS_OF_TYPE_FACTOR : 1;
  return { score: score * factor, breakdown: { interest, time, zone, format, social, hostQuality, novelty } };
}

/** An interest inferred only from the plan's type is a weaker thing to say than one the plan names. */
const TYPE_ONLY_INTEREST_FACTOR = 0.5;

/**
 * Every honest reason for this event, strongest first (a signal that came
 * back neutral has nothing true to say, so it is skipped). The popularity
 * fallback is only used when nothing else is true, which is also what a
 * member who skipped onboarding always gets (ticket 008 acceptance: "a
 * member who skipped onboarding still gets a feed from popularity").
 */
export function reasonCandidates(event: FeedEvent, breakdown: SignalBreakdown): string[] {
  const candidates: { rank: number; reason: string }[] = [];

  const { matchedInterest, matchedVia } = breakdown.interest;
  if (matchedInterest && matchedVia) {
    const factor = matchedVia === "type" ? TYPE_ONLY_INTEREST_FACTOR : 1;
    candidates.push({
      rank: WEIGHTS.interest * breakdown.interest.score * factor,
      reason: interestReason(matchedInterest, matchedVia, event.type, event.id),
    });
  }
  if (breakdown.time.score === 1) {
    candidates.push({ rank: WEIGHTS.time * breakdown.time.score, reason: `coincide con tu disponibilidad de ${breakdown.time.slot}` });
  }
  if (breakdown.zone.matchedZone) {
    candidates.push({ rank: WEIGHTS.zone * breakdown.zone.score, reason: `es cerca de tu zona (${breakdown.zone.matchedZone})` });
  }
  if (breakdown.format.modality) {
    candidates.push({ rank: WEIGHTS.format * breakdown.format.score, reason: `es ${breakdown.format.modality}, como preferís` });
  }
  if (breakdown.novelty.score === 1) {
    candidates.push({ rank: WEIGHTS.novelty, reason: "todavía no fuiste a un plan así" });
  }

  if (candidates.length === 0) return [event.goingCount > 0 ? goingReason(event.goingCount) : NEW_PLAN_REASON];

  return candidates.sort((a, b) => b.rank - a.rank).map((candidate) => candidate.reason);
}

/** The one reason line shown on a card: the strongest of reasonCandidates(). */
export function pickReason(event: FeedEvent, breakdown: SignalBreakdown): string {
  return reasonCandidates(event, breakdown)[0];
}
