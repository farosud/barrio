"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Basic report entry point on an event (ticket 006 scope). Ticket 010
 * extends this with `community_id` (the event's own community, already
 * loaded on the page - no extra query here) so an organizer/admin of that
 * community can read it (20261213070001's "reports read within managed
 * community" policy) - ticket 006 only ever needed the reporter to read
 * their own report back.
 */
export async function reportEventAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const eventId = String(formData.get("event_id") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const communityId = String(formData.get("community_id") ?? "") || null;
  const reason = String(formData.get("reason") ?? "");
  const details = String(formData.get("details") ?? "").trim() || null;

  if (!eventId || !reason) {
    redirect(`/c/${slug}/events/${eventId}?error=report_invalid`);
  }

  const { error } = await supabase.from("reports").insert({
    reporter_id: data.user.id,
    target_type: "event",
    target_id: eventId,
    community_id: communityId,
    reason,
    details,
  });

  redirect(`/c/${slug}/events/${eventId}?${error ? "error=report_failed" : "reported=1"}`);
}

/** "report a person" (mockup 17) - reports the host of an event the reporter is looking at; target_type stays 'user', not 'event'. */
export async function reportUserAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const targetUserId = String(formData.get("target_user_id") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const communityId = String(formData.get("community_id") ?? "") || null;
  const reason = String(formData.get("reason") ?? "");
  const details = String(formData.get("details") ?? "").trim() || null;

  if (!targetUserId || !reason) {
    redirect(`/c/${slug}/events/${eventId}?error=report_invalid`);
  }

  const { error } = await supabase.from("reports").insert({
    reporter_id: data.user.id,
    target_type: "user",
    target_id: targetUserId,
    community_id: communityId,
    reason,
    details,
  });

  redirect(`/c/${slug}/events/${eventId}?${error ? "error=report_failed" : "reported_user=1"}`);
}
