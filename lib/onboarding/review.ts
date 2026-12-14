// P0G-11 (spec 3.2): "after screen 9, a review card with highlighted
// keywords ('esto entendimos de vos'), editable chips". Pure, DB-free
// section building so it's unit-testable - the review page (server
// component) only has to fetch the saved rows and hand them here, and
// lib/profile/service.ts's removeOnboardingAnswer() does the matching
// write for whichever chip's remove button was pressed.
import { ARCHETYPES } from "./agent-paste";
import { SOCIAL_NETWORKS, formatSavedHandle, type SocialNetwork } from "./social-handles";

export type ReviewCategory =
  | "name"
  | "status"
  | "interest"
  | "goal"
  | "group_size"
  | "energy"
  | "city"
  | "zone"
  | "availability"
  | "archetype"
  | "secondary_archetype"
  | "x_handle"
  | "github_handle"
  | "linkedin_handle"
  | "organize";

export type ReviewChip = {
  category: ReviewCategory;
  /** Present for chips backed by an array (an interest, a goal, a zone, an availability slot) - identifies which entry to remove. */
  value?: string;
  label: string;
};

export type ReviewSectionId =
  | "name"
  | "status"
  | "interests"
  | "goals"
  | "format"
  | "city"
  | "availability"
  | "socials"
  | "agent"
  | "organize";

export type ReviewSection = {
  id: ReviewSectionId;
  title: string;
  /** Jumping back here resumes with every already-saved answer prefilled - no separate "edit" UI needed. */
  editHref: string;
  chips: ReviewChip[];
};

export type ReviewInput = {
  displayName: string | null;
  lifeStatus: string | null;
  interests: readonly string[];
  goalTags: readonly string[];
  planGroupSize: string | null;
  planEnergy: string | null;
  city: string | null;
  zones: readonly string[];
  availability: Readonly<Record<string, boolean>>;
  archetype: string | null;
  secondaryArchetype: string | null;
  handles: Readonly<Partial<Record<SocialNetwork, string | null>>>;
  organizeNote: string | null;
};

const HANDLE_CATEGORY: Record<SocialNetwork, "x_handle" | "github_handle" | "linkedin_handle"> = {
  x: "x_handle",
  github: "github_handle",
  linkedin: "linkedin_handle",
};

function archetypeLabel(id: string | null): string | null {
  if (!id) return null;
  return ARCHETYPES.find((a) => a.id === id)?.label ?? null;
}

function compact(chips: (ReviewChip | null)[]): ReviewChip[] {
  return chips.filter((chip): chip is ReviewChip => chip !== null);
}

/** Truncated so a long "¿hay algo que te gustaría organizar?" answer still reads as one chip. */
const GROUP_SIZE_LABELS: Record<string, string> = { chico: "grupos chicos", mediano: "grupos medianos", grande: "grupos grandes" };

export function groupSizeLabel(size: string): string {
  return GROUP_SIZE_LABELS[size] ?? `grupos ${size}`;
}

export function truncateForChip(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function buildReviewSections(input: ReviewInput): ReviewSection[] {
  return [
    {
      id: "name",
      title: "cómo te decimos",
      editHref: "/onboarding/name",
      chips: compact([input.displayName ? { category: "name", label: input.displayName } : null]),
    },
    {
      id: "status",
      title: "en qué andás",
      editHref: "/onboarding/status",
      chips: compact([input.lifeStatus ? { category: "status", label: input.lifeStatus } : null]),
    },
    {
      id: "interests",
      title: "qué te gusta hacer",
      editHref: "/onboarding/interests",
      chips: input.interests.map((interest) => ({ category: "interest" as const, value: interest, label: interest })),
    },
    {
      id: "goals",
      title: "qué querés empujar este año",
      editHref: "/onboarding/goals",
      chips: input.goalTags.map((goal) => ({ category: "goal" as const, value: goal, label: goal })),
    },
    {
      id: "format",
      title: "cómo te gustan los planes",
      editHref: "/onboarding/format",
      chips: compact([
        input.planGroupSize ? { category: "group_size", label: groupSizeLabel(input.planGroupSize) } : null,
        input.planEnergy ? { category: "energy", label: input.planEnergy } : null,
      ]),
    },
    {
      id: "city",
      title: "por dónde andás",
      editHref: "/onboarding/city",
      chips: [
        ...compact([input.city ? { category: "city", label: input.city } : null]),
        ...input.zones.map((zone) => ({ category: "zone" as const, value: zone, label: zone })),
      ],
    },
    {
      id: "availability",
      title: "cuándo te queda cómodo",
      editHref: "/onboarding/availability",
      chips: Object.keys(input.availability)
        .filter((slot) => input.availability[slot])
        .map((slot) => ({ category: "availability" as const, value: slot, label: slot })),
    },
    {
      id: "socials",
      title: "dónde te encontramos",
      editHref: "/onboarding/socials",
      chips: SOCIAL_NETWORKS.filter((network) => input.handles[network.id]).map((network) => ({
        category: HANDLE_CATEGORY[network.id],
        label: `${network.mark} ${formatSavedHandle(network.id, input.handles[network.id] as string)}`,
      })),
    },
    {
      id: "agent",
      title: "tu arquetipo",
      editHref: "/onboarding/agent",
      chips: compact([
        archetypeLabel(input.archetype) ? { category: "archetype", label: `arquetipo: ${archetypeLabel(input.archetype)}` } : null,
        archetypeLabel(input.secondaryArchetype)
          ? { category: "secondary_archetype", label: `+ ${archetypeLabel(input.secondaryArchetype)}` }
          : null,
      ]),
    },
    {
      id: "organize",
      title: "qué te gustaría organizar",
      editHref: "/onboarding/organize",
      chips: compact([input.organizeNote ? { category: "organize", label: truncateForChip(input.organizeNote) } : null]),
    },
  ];
}
