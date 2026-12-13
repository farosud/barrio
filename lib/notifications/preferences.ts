import type { createClient } from "@/lib/supabase/server";
import {
  IN_APP_PREFERENCE_TYPES,
  NOTIFICATION_PREFERENCE_TYPES,
  isEmailPreferenceType,
  isInAppPreferenceType,
  type InAppPreferenceType,
  type NotificationPreferenceType,
} from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The EMAIL switch per type (ticket 010) - what lib/notifications/job.ts
 * reads before sending. A missing row means "on" - see the
 * notification_preferences table comment. Every type defaults true unless
 * the member explicitly turned it off.
 *
 * Only ever returns ticket 010's five email types: ticket 021 added
 * in-app-only rows (scout_invite, plan_decision) to the same table, and
 * those must never look like an email preference to the mailer.
 */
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
    if (!isEmailPreferenceType(row.type as string)) continue;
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

/** One row of the settings screen: `email` is null for a type that has no email at all. */
export type NotificationSetting = { inApp: boolean; email: boolean | null };

/**
 * Both switches per type for /profile/notifications (ticket 021): "en la
 * app" (in_app_enabled, every type) and "por email" (email_enabled, only
 * ticket 010's five). A missing row means both are on.
 */
export async function getNotificationSettings(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<Record<InAppPreferenceType, NotificationSetting>> {
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("type, email_enabled, in_app_enabled")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  const result = Object.fromEntries(
    IN_APP_PREFERENCE_TYPES.map((type) => [type, { inApp: true, email: isEmailPreferenceType(type) ? true : null }]),
  ) as Record<InAppPreferenceType, NotificationSetting>;

  for (const row of data ?? []) {
    const type = row.type as string;
    if (!isInAppPreferenceType(type)) continue;
    result[type] = {
      inApp: row.in_app_enabled as boolean,
      email: isEmailPreferenceType(type) ? (row.email_enabled as boolean) : null,
    };
  }
  return result;
}

/**
 * The "en la app" switch. Only in_app_enabled is sent, so an existing row
 * keeps its email_enabled and a new row gets the column default (on) -
 * switching a kind off in the inbox never changes what is emailed.
 */
export async function setInAppPreference(
  supabase: SupabaseServerClient,
  userId: string,
  type: InAppPreferenceType,
  inAppEnabled: boolean,
): Promise<void> {
  const { error } = await supabase
    .from("notification_preferences")
    .upsert(
      { user_id: userId, type, in_app_enabled: inAppEnabled, updated_at: new Date().toISOString() },
      { onConflict: "user_id,type" },
    );
  if (error) throw new Error(error.message);
}
