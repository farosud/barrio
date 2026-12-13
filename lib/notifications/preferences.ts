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
export type NotificationSetting = { inApp: boolean; email: boolean | null; push: boolean };

/**
 * The switches per type for /profile/notifications: "en la app"
 * (in_app_enabled, every type, ticket 021), "por email" (email_enabled,
 * only ticket 010's five) and "push" (push_enabled, every type, ticket
 * 024). A missing row means all are on.
 */
export async function getNotificationSettings(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<Record<InAppPreferenceType, NotificationSetting>> {
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("type, email_enabled, in_app_enabled, push_enabled")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  const result = Object.fromEntries(
    IN_APP_PREFERENCE_TYPES.map((type) => [type, { inApp: true, email: isEmailPreferenceType(type) ? true : null, push: true }]),
  ) as Record<InAppPreferenceType, NotificationSetting>;

  for (const row of data ?? []) {
    const type = row.type as string;
    if (!isInAppPreferenceType(type)) continue;
    result[type] = {
      inApp: row.in_app_enabled as boolean,
      email: isEmailPreferenceType(type) ? (row.email_enabled as boolean) : null,
      push: row.push_enabled !== false,
    };
  }
  return result;
}

/**
 * The "push" switch (ticket 024). Only push_enabled is sent, so the row's
 * other two switches keep their values (or get the column default, on).
 * get_pending_push_deliveries() is what applies it - together with the
 * in-app switch: a kind hidden from the inbox is never pushed.
 */
export async function setPushPreference(
  supabase: SupabaseServerClient,
  userId: string,
  type: InAppPreferenceType,
  pushEnabled: boolean,
): Promise<void> {
  const { error } = await supabase
    .from("notification_preferences")
    .upsert(
      { user_id: userId, type, push_enabled: pushEnabled, updated_at: new Date().toISOString() },
      { onConflict: "user_id,type" },
    );
  if (error) throw new Error(error.message);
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
