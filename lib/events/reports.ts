"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Basic report entry point on an event (ticket 006 scope) - a moderation queue is P0b. */
export async function reportEventAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const eventId = String(formData.get("event_id") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const details = String(formData.get("details") ?? "").trim() || null;

  if (!eventId || !reason) {
    redirect(`/c/${slug}/events/${eventId}?error=report_invalid`);
  }

  const { error } = await supabase.from("reports").insert({
    reporter_id: data.user.id,
    target_type: "event",
    target_id: eventId,
    reason,
    details,
  });

  redirect(`/c/${slug}/events/${eventId}?${error ? "error=report_failed" : "reported=1"}`);
}
