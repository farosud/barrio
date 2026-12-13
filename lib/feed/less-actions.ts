"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isEventType, lessOfType, restoreType } from "./less";

function backTarget(formData: FormData): string {
  const back = String(formData.get("redirect_to") ?? "/profile/ocultos");
  return back.startsWith("/") && !back.startsWith("//") ? back : "/profile/ocultos";
}

export async function lessOfTypeAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const type = String(formData.get("event_type") ?? "");
  const back = backTarget(formData);
  if (!isEventType(type)) redirect(back + "?hidden=error");
  try {
    await lessOfType(supabase, data.user.id, type);
  } catch {
    redirect(back + "?hidden=error");
  }
  redirect(back + "?hidden=less");
}

export async function restoreTypeAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const type = String(formData.get("event_type") ?? "");
  if (!isEventType(type)) redirect("/profile/ocultos?error=1");
  try {
    await restoreType(supabase, data.user.id, type);
  } catch {
    redirect("/profile/ocultos?error=1");
  }
  redirect("/profile/ocultos?restored=1");
}
