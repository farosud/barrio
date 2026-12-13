"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONDUCT_VERSION, meetsConductRequirement } from "@/lib/policy";

/** Only ever a relative, same-origin path - same rule as lib/safety/blocks.ts's safeRedirect. */
function safeRedirect(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
}

/**
 * The retroactive acceptance path at /conducta (ticket 016): for a member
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

  const accepted = formData.get("conduct_accepted") === "on";
  const next = safeRedirect(String(formData.get("next") ?? "/"));

  if (!meetsConductRequirement(accepted)) {
    redirect(`/conducta?next=${encodeURIComponent(next)}&error=conduct_not_accepted`);
  }

  const { error } = await supabase.rpc("accept_conduct", { p_version: CONDUCT_VERSION });
  if (error) {
    redirect(`/conducta?next=${encodeURIComponent(next)}&error=conduct_failed`);
  }

  redirect(next);
}
