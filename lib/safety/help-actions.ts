"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isHelpButtonEnabled } from "./help-flag";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The error codes request_event_help() raises, mapped to the screen's messages. */
const KNOWN_ERRORS = ["not_found", "not_member", "online", "not_going", "outside_window"] as const;

function errorCode(message: string): string {
  for (const code of KNOWN_ERRORS) {
    if (message.includes(`event_help_${code}`)) return code;
  }
  return "failed";
}

/**
 * "avisar a quienes organizan" (spec 3.16, in-event help). In-app only: the
 * SQL function notifies the host, co-hosts, organizers and admins through the
 * notification inbox (and push when it is on). It never calls, texts or
 * emails anyone - the 911 number on the same screen is for the member to use.
 */
export async function requestEventHelpAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  if (!SLUG_PATTERN.test(slug) || !UUID_PATTERN.test(eventId)) redirect("/");
  // Hidden for now: a posted form cannot send the notice while the flag is off.
  if (!isHelpButtonEnabled()) redirect(`/c/${slug}/events/${eventId}`);

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const { data: notified, error } = await supabase.rpc("request_event_help", { p_event_id: eventId });
  const base = `/c/${slug}/events/${eventId}/ayuda`;
  if (error) redirect(`${base}?error=${errorCode(error.message)}`);

  redirect(`${base}?sent=${Number(notified ?? 0)}`);
}
