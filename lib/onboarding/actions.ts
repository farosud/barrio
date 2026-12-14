"use server";

import { redirect } from "next/navigation";
import type { createClient } from "@/lib/supabase/server";
import * as profileService from "@/lib/profile/service";
import { requireVerifiedMember } from "./require-verified-member";
import { normalizeSocialHandle, type SocialNetwork } from "./social-handles";
import { nextStep, stepPath, type OnboardingFlowStep } from "./steps";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function advance(supabase: SupabaseServerClient, userId: string, from: OnboardingFlowStep): Promise<void> {
  const target = nextStep(from);
  await profileService.setOnboardingStep(supabase, userId, target);
  redirect(stepPath(target));
}

/** Screen 1: "¿cómo te dicen?" - saves straight to the one display name field the rest of the app already reads. */
export async function saveNameAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const displayName = String(formData.get("display_name") ?? "").trim();
  await profileService.saveProfileBasics(supabase, userId, { displayName });
  await advance(supabase, userId, "name");
}

/** Screen 2: "¿en qué andás hoy?" - a single chip, or none (skip). */
export async function saveStatusAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const status = String(formData.get("status") ?? "").trim() || null;
  await profileService.saveLifeStatus(supabase, userId, status);
  await advance(supabase, userId, "status");
}

export async function saveInterestsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const interests = formData.getAll("interests").map(String);
  await profileService.saveInterests(supabase, userId, interests);
  await advance(supabase, userId, "interests");
}

/** Screen 4: "¿qué querés empujar este año?" - multi-select chips. */
export async function saveGoalsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const goalTags = formData.getAll("goals").map(String);
  await profileService.saveGoalTags(supabase, userId, goalTags);
  await advance(supabase, userId, "goals");
}

/** Screen 5: "¿cómo te gustan los planes?" - group size and energy, each its own chip row. */
export async function saveFormatAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const groupSize = String(formData.get("group_size") ?? "").trim() || null;
  const energy = String(formData.get("energy") ?? "").trim() || null;
  await profileService.saveFormatPreference(supabase, userId, groupSize, energy);
  await advance(supabase, userId, "format");
}

export async function saveCityAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const city = String(formData.get("city") ?? "").trim() || null;
  const neighborhood = String(formData.get("barrio") ?? "").trim() || null;
  await profileService.saveCity(supabase, userId, city, neighborhood);
  await advance(supabase, userId, "city");
}

export async function saveAvailabilityAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const slots = formData.getAll("availability").map(String);
  await profileService.saveAvailability(supabase, userId, slots);
  await advance(supabase, userId, "availability");
}

export async function saveSocialsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();

  const raw: Record<SocialNetwork, string> = {
    linkedin: String(formData.get("linkedin") ?? ""),
    x: String(formData.get("x") ?? ""),
    github: String(formData.get("github") ?? ""),
  };

  const values: Partial<Record<SocialNetwork, string>> = {};
  // Carries every field's raw input back on the redirect, not just the one
  // that failed, so fixing one error doesn't lose what was typed elsewhere.
  const errorParams = new URLSearchParams();
  let hasError = false;

  for (const network of Object.keys(raw) as SocialNetwork[]) {
    const result = normalizeSocialHandle(network, raw[network]);
    errorParams.set(network, raw[network]);
    if (result.error) {
      hasError = true;
      errorParams.set(`${network}_error`, result.error);
    } else {
      values[network] = result.value;
    }
  }

  if (hasError) {
    redirect(`/onboarding/socials?${errorParams.toString()}`);
  }

  await profileService.saveSocialHandles(supabase, userId, values);
  await advance(supabase, userId, "socials");
}

/** "saltar por ahora" - always advances, saves nothing from this step. */
export async function skipSocialsAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await advance(supabase, userId, "socials");
}

export async function previewAgentPasteAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const raw = String(formData.get("paste") ?? "");
  if (!raw.trim()) {
    redirect("/onboarding/agent?error=empty");
  }
  await profileService.saveAgentPaste(supabase, userId, raw);
  redirect("/onboarding/agent?saved=1");
}

/** "listo, seguir" after reviewing the agent-paste preview - advances to screen 9, same as every other step (onboarding no longer ends here). */
export async function continueAfterAgentAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await advance(supabase, userId, "agent");
}

/** Skips the whole agent-paste step - saves nothing, advances to screen 9. */
export async function skipAgentPasteAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await advance(supabase, userId, "agent");
}

/** Screen 9: "¿hay algo que te gustaría organizar vos?" - optional free text. */
export async function saveOrganizeAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const note = String(formData.get("organize") ?? "").trim() || null;
  await profileService.saveOrganizeNote(supabase, userId, note);
  await advance(supabase, userId, "organize");
}

/** The review card's per-chip remove button ("esto entendimos de vos"). */
export async function removeReviewItemAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const category = String(formData.get("category") ?? "");
  const rawValue = formData.get("value");
  await profileService.removeOnboardingAnswer(supabase, userId, category, rawValue ? String(rawValue) : undefined);
  redirect("/onboarding/review");
}

/** Review card's "dale, seguí" - nothing to save here, just moves on to the first-week picks. */
export async function continueAfterReviewAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await advance(supabase, userId, "review");
}

/** The last screen's "listo" - finishes onboarding, same destination the flow has always ended at. */
export async function finishOnboardingAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await profileService.setOnboardingStep(supabase, userId, "done");
  redirect("/");
}
