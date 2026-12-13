"use server";

import { redirect } from "next/navigation";
import type { createClient } from "@/lib/supabase/server";
import * as profileService from "@/lib/profile/service";
import { requireVerifiedMember } from "./require-verified-member";
import { normalizeSocialHandle, type SocialNetwork } from "./social-handles";
import { nextStep, stepPath, type OnboardingQuestionStep } from "./steps";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function advance(supabase: SupabaseServerClient, userId: string, from: OnboardingQuestionStep): Promise<void> {
  const target = nextStep(from);
  await profileService.setOnboardingStep(supabase, userId, target);
  redirect(stepPath(target));
}

export async function saveInterestsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  const interests = formData.getAll("interests").map(String);
  await profileService.saveInterests(supabase, userId, interests);
  await advance(supabase, userId, "interests");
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

/** Finishes onboarding after reviewing the agent-paste preview. */
export async function finishOnboardingAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await profileService.setOnboardingStep(supabase, userId, "done");
  redirect("/");
}

/** Skips the whole agent-paste step - saves nothing, still finishes onboarding. */
export async function skipAgentPasteAction(): Promise<void> {
  const { supabase, userId } = await requireVerifiedMember();
  await profileService.setOnboardingStep(supabase, userId, "done");
  redirect("/");
}
