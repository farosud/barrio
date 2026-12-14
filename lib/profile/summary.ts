import { groupSizeLabel } from "@/lib/onboarding/review";

export type SummarySegment = { text: string; mark?: boolean };

export type ProfileSummaryInput = {
  archetypeLabel: string | null;
  goalTags: readonly string[];
  planGroupSize: string | null;
  planEnergy: string | null;
  availability: Readonly<Record<string, boolean>>;
};

/** The goal chips are written in the member's voice ("mi carrera"); the summary speaks to them, so "tu carrera". */
export function toYou(goal: string): string {
  return goal.replace(/^mi /, "tu ").replace(/^mis /, "tus ");
}

function listOf(items: readonly string[]): SummarySegment[] {
  const segments: SummarySegment[] = [];
  items.forEach((item, index) => {
    if (index > 0) segments.push({ text: index === items.length - 1 ? " y " : ", " });
    segments.push({ text: item, mark: true });
  });
  return segments;
}

/**
 * "tu resumen" on the vos hub (mockup 14): one or two plain sentences built
 * only from what the member told us - goals, plan format and when they can -
 * with the keywords marked for the frosted card's highlight. Interests are
 * left out on purpose: they're already shown as chips right above it.
 * Returns null when there's nothing to say.
 */
export function buildProfileSummary(input: ProfileSummaryInput): SummarySegment[] | null {
  const sentences: SummarySegment[][] = [];

  if (input.archetypeLabel) {
    sentences.push([{ text: "te leímos como " }, { text: input.archetypeLabel, mark: true }]);
  }

  const goals = input.goalTags.slice(0, 3).map(toYou);
  if (goals.length > 0) sentences.push([{ text: "querés empujar " }, ...listOf(goals)]);

  const format: string[] = [];
  if (input.planGroupSize) format.push(groupSizeLabel(input.planGroupSize));
  if (input.planEnergy) format.push(input.planEnergy);
  if (format.length > 0) sentences.push([{ text: "te copan los planes con " }, ...listOf(format)]);

  const slots = Object.keys(input.availability).filter((slot) => input.availability[slot]).slice(0, 3);
  if (slots.length > 0) sentences.push([{ text: "te queda cómodo " }, ...listOf(slots)]);

  if (sentences.length === 0) return null;
  return sentences.flatMap((sentence, index) => [...sentence, { text: index === sentences.length - 1 ? "." : ". " }]);
}
