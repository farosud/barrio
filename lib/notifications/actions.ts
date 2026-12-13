"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { setNotificationPreference } from "./preferences";
import type { NotificationPreferenceType } from "./types";

export async function toggleNotificationPreferenceAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const type = String(formData.get("type") ?? "") as NotificationPreferenceType;
  const currentlyEnabled = formData.get("enabled") === "1";

  await setNotificationPreference(supabase, data.user.id, type, !currentlyEnabled);
  redirect("/profile/notifications");
}
