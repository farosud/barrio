"use server";

import { createClient } from "@/lib/supabase/server";
import { canRsvp, type RsvpStatus } from "@/lib/policy";
import { setRsvp } from "./service";

export type RsvpActionResult = { ok: true; status: RsvpStatus } | { ok: false; message: string };

/**
 * Called directly from the client RSVP buttons (components/events/rsvp-buttons.tsx),
 * same pattern as ticket 006's propose form - the optimistic UI needs a
 * plain return value to roll back on, not a redirect. lib/policy's
 * canRsvp() is checked here (clear message, no round trip) in addition to
 * set_rsvp()'s own server-side check.
 */
export async function rsvpAction(eventId: string, status: RsvpStatus): Promise<RsvpActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return { ok: false, message: "iniciá sesión para anotarte." };
  }

  const { data: userRow } = await supabase.from("users").select("email_verified_at").eq("id", data.user.id).single();
  if (!canRsvp({ emailVerified: Boolean(userRow?.email_verified_at) })) {
    return { ok: false, message: "confirmá tu email para anotarte a planes." };
  }

  try {
    const result = await setRsvp(supabase, eventId, status);
    return { ok: true, status: result.status };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "no pudimos guardar tu respuesta." };
  }
}
