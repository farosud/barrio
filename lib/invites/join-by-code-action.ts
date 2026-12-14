"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseInviteInput } from "./parse-invite-input";

/**
 * The "ya tengo un link o código" form for a member who finished onboarding
 * without joining a community. It only routes: the invite page and the
 * community join page do the actual redeeming and the checks.
 */
export async function openInviteInputAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const target = parseInviteInput(String(formData.get("invite_input") ?? ""));
  if (!target) redirect("/?error=invite_input");

  redirect(target.kind === "invite" ? `/invite/${encodeURIComponent(target.code)}` : `/c/${encodeURIComponent(target.slug)}/unirme`);
}
