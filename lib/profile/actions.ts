"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import * as profileService from "@/lib/profile/service";
import { normalizeSocialHandle, type SocialNetwork } from "@/lib/onboarding/social-handles";

async function requireUserId(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; userId: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }
  return { supabase, userId: data.user.id };
}

export async function updateInterestsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const interests = formData.getAll("interests").map(String);
  await profileService.saveInterests(supabase, userId, interests);
  redirect("/profile?saved=interests");
}

export async function updateCityAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const city = String(formData.get("city") ?? "").trim() || null;
  const neighborhood = String(formData.get("barrio") ?? "").trim() || null;
  await profileService.saveCity(supabase, userId, city, neighborhood);
  redirect("/profile?saved=city");
}

export async function updateAvailabilityAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const slots = formData.getAll("availability").map(String);
  await profileService.saveAvailability(supabase, userId, slots);
  redirect("/profile?saved=availability");
}

export async function updateBasicsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  await profileService.saveProfileBasics(supabase, userId, {
    displayName: String(formData.get("display_name") ?? "").trim(),
    bio: String(formData.get("bio") ?? "").trim(),
    goals: String(formData.get("goals") ?? "").trim(),
  });
  redirect("/profile?saved=basics");
}

export async function updateSocialsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();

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
      // Unlike onboarding, the profile form is the edit surface for every
      // network at once, so clearing a field (empty, no error) removes it.
      values[network] = result.value;
    }
  }

  if (hasError) {
    redirect(`/profile/editar/redes?${errorParams.toString()}`);
  }

  await profileService.saveSocialHandles(supabase, userId, values);
  redirect("/profile?saved=socials");
}

export async function toggleHandleVisibilityAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const network = String(formData.get("network") ?? "") as SocialNetwork;
  const currentlyVisible = formData.get("visible") === "1";
  await profileService.setHandleVisibility(supabase, userId, network, !currentlyVisible);
  redirect("/profile/editar/redes");
}

export async function toggleScoutSuggestionsAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  const currentlyEnabled = formData.get("enabled") === "1";
  await profileService.setScoutSuggestionsEnabled(supabase, userId, !currentlyEnabled);
  redirect("/profile/editar/privacidad");
}

export async function dismissSocialsNudgeAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();
  await profileService.dismissSocialsNudge(supabase, userId);
  const requested = String(formData.get("redirect_to") ?? "");
  // Only ever a relative, same-origin path - never follow an absolute or protocol-relative URL from form input.
  const redirectTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";
  redirect(redirectTo);
}
