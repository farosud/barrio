"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { markNotificationsRead } from "./inbox-service";
import { setInAppPreference, setNotificationPreference, setPushPreference } from "./preferences";
import { isEmailPreferenceType, isInAppPreferenceType } from "./types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One toggle for every column of /profile/notifications: `channel` is
 * "in_app" (ticket 021), "push" (ticket 024) or "email" (ticket 010, and
 * the default when the field is missing). A type/channel pair that doesn't
 * exist - an unknown type, or an email switch for an in-app-only type -
 * changes nothing.
 */
export async function toggleNotificationPreferenceAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const type = String(formData.get("type") ?? "");
  const rawChannel = formData.get("channel");
  const channel = rawChannel === "in_app" || rawChannel === "push" ? rawChannel : "email";
  const currentlyEnabled = formData.get("enabled") === "1";

  if (channel === "in_app" && isInAppPreferenceType(type)) {
    await setInAppPreference(supabase, data.user.id, type, !currentlyEnabled);
  } else if (channel === "push" && isInAppPreferenceType(type)) {
    await setPushPreference(supabase, data.user.id, type, !currentlyEnabled);
  } else if (channel === "email" && isEmailPreferenceType(type)) {
    await setNotificationPreference(supabase, data.user.id, type, !currentlyEnabled);
  }
  redirect("/profile/notifications");
}

/** "marcar como leído" on one notice in /avisos. */
export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const id = String(formData.get("id") ?? "");
  if (UUID_PATTERN.test(id)) {
    await markNotificationsRead(supabase, [id]);
  }
  redirect("/avisos");
}

/** "marcar todos como leídos" in /avisos. */
export async function markAllNotificationsReadAction(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  await markNotificationsRead(supabase, null);
  redirect("/avisos");
}
