import type { createClient } from "@/lib/supabase/server";
import { parseAgentPaste, type AgentPasteResult } from "@/lib/onboarding/agent-paste";
import type { OnboardingStep } from "@/lib/onboarding/steps";
import type { SocialNetwork } from "@/lib/onboarding/social-handles";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ProfileRow = {
  display_name: string | null;
  bio: string | null;
  goals: string | null;
  interests: string[];
  archetype: string | null;
  secondary_archetype: string | null;
};

export type ProfilePrivateRow = {
  city: string | null;
  // P0G-13: the member's own time zone override for "local time" (spec
  // 3.10's weekly digest) - null unless they've set one; no settings
  // screen writes this yet, so it is always null today. See
  // lib/digest/zone.ts's resolveMemberTimeZone().
  time_zone: string | null;
  zones: string[];
  availability: Record<string, boolean>;
  agent_summary: string | null;
  preferences: { groupSize?: string | null; formats?: string[]; modality?: string | null };
  scout_suggestions_enabled: boolean;
  x_handle: string | null;
  github_handle: string | null;
  linkedin_handle: string | null;
  x_visible: boolean;
  github_visible: boolean;
  linkedin_visible: boolean;
  onboarding_step: OnboardingStep;
  onboarding_completed_at: string | null;
  socials_nudge_dismissed_at: string | null;
};

const HANDLE_COLUMN: Record<SocialNetwork, "x_handle" | "github_handle" | "linkedin_handle"> = {
  x: "x_handle",
  github: "github_handle",
  linkedin: "linkedin_handle",
};

const VISIBLE_COLUMN: Record<SocialNetwork, "x_visible" | "github_visible" | "linkedin_visible"> = {
  x: "x_visible",
  github: "github_visible",
  linkedin: "linkedin_visible",
};

export async function getProfile(supabase: SupabaseServerClient, userId: string): Promise<ProfileRow | null> {
  const { data } = await supabase
    .from("profiles")
    .select("display_name, bio, goals, interests, archetype, secondary_archetype")
    .eq("user_id", userId)
    .single();
  return (data as ProfileRow | null) ?? null;
}

export async function getProfilePrivate(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<ProfilePrivateRow | null> {
  const { data } = await supabase
    .from("profile_private")
    .select(
      "city, time_zone, zones, availability, agent_summary, preferences, scout_suggestions_enabled, x_handle, github_handle, linkedin_handle, x_visible, github_visible, linkedin_visible, onboarding_step, onboarding_completed_at, socials_nudge_dismissed_at",
    )
    .eq("user_id", userId)
    .single();
  return (data as ProfilePrivateRow | null) ?? null;
}

export async function saveInterests(
  supabase: SupabaseServerClient,
  userId: string,
  interests: string[],
): Promise<void> {
  await supabase.from("profiles").update({ interests }).eq("user_id", userId);
}

export async function saveCity(
  supabase: SupabaseServerClient,
  userId: string,
  city: string | null,
  neighborhood: string | null,
): Promise<void> {
  await supabase
    .from("profile_private")
    .update({ city, zones: neighborhood ? [neighborhood] : [] })
    .eq("user_id", userId);
}

export async function saveAvailability(
  supabase: SupabaseServerClient,
  userId: string,
  slots: string[],
): Promise<void> {
  const availability = Object.fromEntries(slots.map((slot) => [slot, true]));
  await supabase.from("profile_private").update({ availability }).eq("user_id", userId);
}

export async function saveProfileBasics(
  supabase: SupabaseServerClient,
  userId: string,
  input: { displayName?: string; bio?: string; goals?: string },
): Promise<void> {
  const update: Record<string, string | null> = {};
  if (input.displayName !== undefined) update.display_name = input.displayName || null;
  if (input.bio !== undefined) update.bio = input.bio || null;
  if (input.goals !== undefined) update.goals = input.goals || null;
  if (Object.keys(update).length === 0) return;
  await supabase.from("profiles").update(update).eq("user_id", userId);
}

/** Saves only the networks present in `values`; an empty string clears a handle. */
export async function saveSocialHandles(
  supabase: SupabaseServerClient,
  userId: string,
  values: Partial<Record<SocialNetwork, string>>,
): Promise<void> {
  const update: Record<string, string | null> = {};
  for (const network of Object.keys(values) as SocialNetwork[]) {
    const value = values[network];
    update[HANDLE_COLUMN[network]] = value ? value : null;
  }
  if (Object.keys(update).length === 0) return;
  await supabase.from("profile_private").update(update).eq("user_id", userId);
}

export async function setHandleVisibility(
  supabase: SupabaseServerClient,
  userId: string,
  network: SocialNetwork,
  visible: boolean,
): Promise<void> {
  await supabase
    .from("profile_private")
    .update({ [VISIBLE_COLUMN[network]]: visible })
    .eq("user_id", userId);
}

export async function setScoutSuggestionsEnabled(
  supabase: SupabaseServerClient,
  userId: string,
  enabled: boolean,
): Promise<void> {
  await supabase.from("profile_private").update({ scout_suggestions_enabled: enabled }).eq("user_id", userId);
}

export async function dismissSocialsNudge(supabase: SupabaseServerClient, userId: string): Promise<void> {
  await supabase
    .from("profile_private")
    .update({ socials_nudge_dismissed_at: new Date().toISOString() })
    .eq("user_id", userId);
}

/** Parses and strips the pasted answer, then saves only the parsed preview and stripped summary - never the raw paste. */
export async function saveAgentPaste(
  supabase: SupabaseServerClient,
  userId: string,
  rawText: string,
): Promise<AgentPasteResult> {
  const result = parseAgentPaste(rawText);

  await supabase
    .from("profiles")
    .update({
      archetype: result.preview?.archetype ?? null,
      secondary_archetype: result.preview?.secondaryArchetype ?? null,
    })
    .eq("user_id", userId);

  await supabase
    .from("profile_private")
    .update({
      agent_summary: result.summary || null,
      preferences: result.preview
        ? { groupSize: result.preview.groupSize, formats: result.preview.formats, modality: result.preview.modality }
        : {},
    })
    .eq("user_id", userId);

  return result;
}

export async function setOnboardingStep(
  supabase: SupabaseServerClient,
  userId: string,
  step: OnboardingStep,
): Promise<void> {
  if (step === "done") {
    await supabase
      .from("profile_private")
      .update({ onboarding_step: "done", onboarding_completed_at: new Date().toISOString() })
      .eq("user_id", userId);
  } else {
    await supabase.from("profile_private").update({ onboarding_step: step }).eq("user_id", userId);
  }
}
