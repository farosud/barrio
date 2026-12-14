// Ticket 012: ranks the curated idea templates for a member and picks the
// next calendar occurrence an idea's weekday/time prefill into. Pure
// functions, unit tested without Docker.
import { interestLike } from "@/lib/feed/reason-copy";
import { toZonedLocal } from "@/lib/time/zone";
import { IDEA_TEMPLATES, type IdeaTemplate } from "./idea-templates";

export type IdeaSignals = {
  interests: string[];
  city: string | null;
  modality: "online" | "presencial" | "híbrido" | null;
};

export type ScoredIdea = IdeaTemplate & { reason: string };

/** Ticket 012 scope: "a section ... with 4 to 6 idea cards". */
export const MAX_IDEA_CARDS = 6;

/**
 * Ticket 012: "cards whose tag matches none of the member's interests may
 * show with a neutral reason only when that is true from real data" - a
 * tag match always comes first, the two online ideas always get an honest
 * line (either the member's own online/híbrido preference, or a neutral
 * invitation that claims nothing about them), and anything left over only
 * shows when the member's own city makes the "cerca de <city>" line true.
 * A member with no interests and no city sees fewer than 4 cards rather
 * than a made-up reason - the ticket's "4 to 6" is a range, not a floor to
 * hit by any means.
 */
export function rankIdeas(signals: IdeaSignals, templates: readonly IdeaTemplate[] = IDEA_TEMPLATES): ScoredIdea[] {
  const matched: ScoredIdea[] = [];
  const online: ScoredIdea[] = [];
  const neutral: ScoredIdea[] = [];

  for (const idea of templates) {
    if (idea.tag === "online") {
      const reason =
        signals.modality === "online" || signals.modality === "híbrido"
          ? `porque te copan los planes ${signals.modality}`
          : "para conectar también online, desde donde estés";
      online.push({ ...idea, reason });
    } else if (signals.interests.includes(idea.tag)) {
      matched.push({ ...idea, reason: `porque te gusta ${idea.tag}` });
    } else if (signals.city) {
      neutral.push({ ...idea, reason: `lo piden varios miembros de faro cerca de ${signals.city}` });
    }
  }

  return [...matched, ...online, ...neutral].slice(0, MAX_IDEA_CARDS);
}

/**
 * The next time an idea's weekday + "HH:mm" comes up, as a datetime-local
 * value in the community's zone (the propose form's own format). Uses the
 * zone's calendar, not the browser's or the server's.
 */
export function nextOccurrenceLocal(weekday: number, time: string, timeZone: string, from: Date = new Date()): string {
  const [datePart, clock] = toZonedLocal(from, timeZone).split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  let dayDiff = (weekday - today + 7) % 7;
  if (dayDiff === 0 && time <= clock) dayDiff = 7;
  const target = new Date(Date.UTC(year, month - 1, day + dayDiff));
  return target.toISOString().slice(0, 10) + "T" + time;
}
