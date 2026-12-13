"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/events/ids";
import { hideFromFeed, unhideFromFeed, type HideKind } from "./hides";

function parse(formData: FormData): { kind: HideKind; targetId: string; back: string } | null {
  const kind = String(formData.get("kind") ?? "");
  const targetId = String(formData.get("target_id") ?? "");
  const back = String(formData.get("redirect_to") ?? "/profile/ocultos");
  if ((kind !== "event" && kind !== "host") || !isUuid(targetId) || !back.startsWith("/")) return null;
  return { kind, targetId, back };
}

export async function hideFromFeedAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const input = parse(formData);
  if (!input) redirect("/profile/ocultos?error=1");
  try {
    await hideFromFeed(supabase, data.user.id, input.kind, input.targetId);
  } catch {
    redirect(input.back + "?hidden=error");
  }
  redirect(input.back + "?hidden=" + input.kind);
}

export async function unhideFromFeedAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const input = parse(formData);
  if (!input) redirect("/profile/ocultos?error=1");
  try {
    await unhideFromFeed(supabase, data.user.id, input.kind, input.targetId);
  } catch {
    redirect("/profile/ocultos?error=1");
  }
  redirect("/profile/ocultos?restored=1");
}
