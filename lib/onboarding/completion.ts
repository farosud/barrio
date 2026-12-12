// Ticket 004: the profile completion meter ("perfil completo al 67%") and
// the feed nudge that asks for whichever social handles are still missing.
import type { SocialNetwork } from "./social-handles";

export type ProfileCompletionInput = {
  interests: readonly string[];
  city: string | null;
  availability: Readonly<Record<string, boolean>>;
  handles: Readonly<Partial<Record<SocialNetwork, string | null>>>;
};

export type ProfileCompletion = {
  done: number;
  total: number;
  percent: number;
};

const NETWORKS: readonly SocialNetwork[] = ["x", "github", "linkedin"];

/** interests, city, availability and the three handles - six items total. */
export function computeProfileCompletion(input: ProfileCompletionInput): ProfileCompletion {
  const items = [
    input.interests.length > 0,
    Boolean(input.city),
    Object.values(input.availability).some(Boolean),
    ...NETWORKS.map((network) => Boolean(input.handles[network])),
  ];
  const done = items.filter(Boolean).length;
  const total = items.length;
  return { done, total, percent: Math.round((done / total) * 100) };
}

/** The networks the socials nudge should still ask for. */
export function missingSocialNetworks(
  handles: Readonly<Partial<Record<SocialNetwork, string | null>>>,
): SocialNetwork[] {
  return NETWORKS.filter((network) => !handles[network]);
}

export function shouldShowSocialsNudge(
  handles: Readonly<Partial<Record<SocialNetwork, string | null>>>,
  dismissedAt: string | null,
): boolean {
  return missingSocialNetworks(handles).length > 0 && dismissedAt === null;
}
