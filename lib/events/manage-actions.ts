"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cancelEvent, rescheduleEvent } from "./manage";

/** cancel_event()/reschedule_event() both re-check manages_event() themselves - this is defense in depth, same pattern as lib/approvals/actions.ts. */
async function requireSession(): Promise<Awaited<ReturnType<typeof createClient>>> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  return supabase;
}

export async function cancelEventAction(formData: FormData): Promise<void> {
  const supabase = await requireSession();
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");

  try {
    await cancelEvent(supabase, eventId);
  } catch {
    redirect(`/c/${slug}/events/${eventId}?error=cancel_failed`);
  }

  redirect(`/c/${slug}/events/${eventId}?cancelled=1`);
}

export async function rescheduleEventAction(formData: FormData): Promise<void> {
  const supabase = await requireSession();
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const startAtLocal = String(formData.get("start_at") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();

  try {
    await rescheduleEvent(supabase, {
      eventId,
      // The <input type="datetime-local"> value has no offset of its own
      // (it would otherwise be parsed in the server process's own time
      // zone, not Mendoza's) - Faro's fixed -03:00 (no DST since 2009, same
      // call ticket 006 made for "repeat weekly") is appended explicitly.
      startAt: startAtLocal ? new Date(`${startAtLocal}:00-03:00`).toISOString() : null,
      address: address || null,
    });
  } catch {
    redirect(`/c/${slug}/events/${eventId}?error=reschedule_failed`);
  }

  redirect(`/c/${slug}/events/${eventId}?rescheduled=1`);
}
