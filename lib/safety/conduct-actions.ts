"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONDUCT_VERSION, meetsAgeRequirement, meetsConductRequirement } from "@/lib/policy";

/** Only ever a relative, same-origin path - same rule as lib/safety/blocks.ts's safeRedirect. */
function safeRedirect(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
}

/**
 * The retroactive acceptance path at /conducta (ticket 016, and since the
 * age-gate follow-up also the 18+ confirmation Google sign-ins skipped): for a member
 * who joined before this ticket (every seeded dummy account, and anyone
 * who signed up before the sign-up checkbox existed) and is gated by
 * app/page.tsx or app/onboarding/page.tsx. Calls accept_conduct()
 * (20261213110002_ticket016_conduct.sql), which stamps users and
 * backfills every membership missing it.
 */
export async function acceptConductAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const next = safeRedirect(String(formData.get("next") ?? "/"));
  const back = (error: string) => redirect(`/conducta?next=${encodeURIComponent(next)}&error=${error}`);

  // What is still missing is read from the database, never from the form, so
  // a member can't skip a checkbox by leaving it out of the request.
  const { data: userRow } = await supabase
    .from("users")
    .select("is_adult_confirmed, conduct_accepted_at")
    .eq("id", data.user.id)
    .single();
  const needsAge = !userRow?.is_adult_confirmed;
  const needsConduct = !userRow?.conduct_accepted_at;

  // P0 gap (spec 3.1): Google sign-ins never saw the sign-up age checkbox.
  if (needsAge && !meetsAgeRequirement(formData.get("age_confirmed") === "on")) {
    back("age_not_confirmed");
  }
  if (needsConduct && !meetsConductRequirement(formData.get("conduct_accepted") === "on")) {
    back("conduct_not_accepted");
  }

  if (needsAge) {
    const { error } = await supabase.rpc("confirm_adult");
    if (error) back("conduct_failed");
  }
  if (needsConduct) {
    const { error } = await supabase.rpc("accept_conduct", { p_version: CONDUCT_VERSION });
    if (error) back("conduct_failed");
  }

  redirect(next);
}
