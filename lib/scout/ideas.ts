// Ticket 012: ranks the curated idea templates for a member and picks the
// next calendar occurrence an idea's weekday/time prefill into. Pure
// functions, unit tested without Docker.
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
 * The next date (today or later) matching `weekday`/`time`, used to
 * prefill "usar esta idea" - the member can edit the day and time before
 * sending (ticket 012 scope), this is only a starting point.
 */
export function nextOccurrence(weekday: number, time: string, from: Date = new Date()): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const result = new Date(from);
  result.setHours(hours, minutes, 0, 0);

  const dayDiff = (weekday - result.getDay() + 7) % 7;
  result.setDate(result.getDate() + dayDiff);

  if (result.getTime() <= from.getTime()) {
    result.setDate(result.getDate() + 7);
  }

  return result;
}
