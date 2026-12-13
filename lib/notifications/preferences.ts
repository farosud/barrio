import type { createClient } from "@/lib/supabase/server";
import { NOTIFICATION_PREFERENCE_TYPES, type NotificationPreferenceType } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** A missing row means "on" - see the notification_preferences table comment. Every type defaults true unless the member explicitly turned it off. */
export async function getNotificationPreferences(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<Record<NotificationPreferenceType, boolean>> {
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("type, email_enabled")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  const result = Object.fromEntries(NOTIFICATION_PREFERENCE_TYPES.map((type) => [type, true])) as Record<
    NotificationPreferenceType,
    boolean
  >;
  for (const row of data ?? []) {
    result[row.type as NotificationPreferenceType] = row.email_enabled as boolean;
  }
  return result;
}

export async function setNotificationPreference(
  supabase: SupabaseServerClient,
  userId: string,
  type: NotificationPreferenceType,
  emailEnabled: boolean,
): Promise<void> {
  const { error } = await supabase
    .from("notification_preferences")
    .upsert(
      { user_id: userId, type, email_enabled: emailEnabled, updated_at: new Date().toISOString() },
      { onConflict: "user_id,type" },
    );
  if (error) throw new Error(error.message);
}
