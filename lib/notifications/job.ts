// The reusable core of `pnpm job:reminders` (scripts/job-reminders.ts) -
// kept here, not in the script itself, so it can be exercised directly
// from an integration test (lib/notifications/job.integration.test.ts)
// without shelling out. Always takes a SupabaseClient built with the
// service role key: enqueue_due_reminders() and
// get_pending_notification_emails() are both revoked from
// anon/authenticated on purpose (see the migration).
import type { SupabaseClient } from "@supabase/supabase-js";
import { getNotificationPreferences } from "./preferences";
import { buildEmailContent } from "./templates";
import { preferenceTypeFor, type NotificationType } from "./types";
import { buildUnsubscribeUrl, getUnsubscribeSecret } from "./unsubscribe-token";
import { createLocalMailTransport, getMailpitSmtpTarget, isEmailToMailpitEnabled, sendLocalEmail } from "./mailer";

export type EnqueueResult = { kind: string; insertedCount: number };

/** Calls enqueue_due_reminders(p_now) - see that function for the idempotency/dedupe-key contract. */
export async function enqueueDueReminders(supabase: SupabaseClient, now: Date = new Date()): Promise<EnqueueResult[]> {
  const { data, error } = await supabase.rpc("enqueue_due_reminders", { p_now: now.toISOString() });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { kind: string; inserted_count: number }[]).map((row) => ({
    kind: row.kind,
    insertedCount: row.inserted_count,
  }));
}

export type SendPendingEmailsOptions = {
  origin: string;
  env?: Partial<NodeJS.ProcessEnv>;
};

export type SendPendingEmailsResult = { sent: number; skippedByPreference: number; skippedDisabled: boolean };

/**
 * Reads every notification not yet emailed, and - only when
 * EMAIL_TO_LOCAL_MAILPIT=true - sends the ones whose member hasn't turned
 * that notification type's email off, over the loopback-guarded local
 * SMTP transport. Every notification is marked emailed_at regardless of
 * whether an email was actually sent (skipped by preference, or email
 * disabled entirely) - the in-app notification already exists either way,
 * and re-running the job must not re-attempt the same row forever.
 */
export async function sendPendingEmails(supabase: SupabaseClient, options: SendPendingEmailsOptions): Promise<SendPendingEmailsResult> {
  const env = options.env ?? process.env;
  const emailEnabled = isEmailToMailpitEnabled(env);

  const { data, error } = await supabase.rpc("get_pending_notification_emails");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as {
    notification_id: string;
    user_id: string;
    email: string;
    type: NotificationType;
    event_title: string | null;
    start_at: string | null;
  }[];

  if (rows.length === 0) {
    return { sent: 0, skippedByPreference: 0, skippedDisabled: !emailEnabled };
  }

  if (!emailEnabled) {
    await supabase
      .from("notifications")
      .update({ emailed_at: new Date().toISOString() })
      .in("id", rows.map((row) => row.notification_id));
    return { sent: 0, skippedByPreference: 0, skippedDisabled: true };
  }

  const transport = createLocalMailTransport(getMailpitSmtpTarget(env));
  const unsubscribeSecret = getUnsubscribeSecret(env);

  const preferencesByUser = new Map<string, Awaited<ReturnType<typeof getNotificationPreferences>>>();
  let sent = 0;
  let skippedByPreference = 0;

  for (const row of rows) {
    let prefs = preferencesByUser.get(row.user_id);
    if (!prefs) {
      prefs = await getNotificationPreferences(supabase, row.user_id);
      preferencesByUser.set(row.user_id, prefs);
    }

    const preferenceType = preferenceTypeFor(row.type);
    if (!prefs[preferenceType]) {
      skippedByPreference += 1;
    } else if (row.event_title && row.start_at) {
      const unsubscribeUrl = buildUnsubscribeUrl(options.origin, row.user_id, preferenceType, unsubscribeSecret);
      const content = buildEmailContent({ type: row.type, eventTitle: row.event_title, startAt: row.start_at, unsubscribeUrl });
      await sendLocalEmail(transport, { to: row.email, ...content });
      sent += 1;
    }

    await supabase.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", row.notification_id);
  }

  return { sent, skippedByPreference, skippedDisabled: false };
}
