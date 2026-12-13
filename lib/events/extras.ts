import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const MAX_ACCESSIBILITY_NOTES = 500;

/** Same pattern as event_whatsapp_links_url_check in the database. */
const WHATSAPP_URL = /^https:\/\/(chat\.whatsapp\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com)\/\S+$/;

export type EventExtras = { accessibilityNotes: string; whatsappUrl: string };
export type EventExtrasErrors = Partial<Record<keyof EventExtras, string>>;

/** Both fields are optional; blank is fine. */
export function validateEventExtras(input: Partial<EventExtras>): EventExtrasErrors {
  const errors: EventExtrasErrors = {};
  const notes = (input.accessibilityNotes ?? "").trim();
  const link = (input.whatsappUrl ?? "").trim();
  if (notes.length > MAX_ACCESSIBILITY_NOTES) {
    errors.accessibilityNotes = "las notas pueden tener hasta " + MAX_ACCESSIBILITY_NOTES + " caracteres";
  }
  if (link && !WHATSAPP_URL.test(link)) {
    errors.whatsappUrl = "pegá un link de WhatsApp válido (chat.whatsapp.com o wa.me)";
  }
  return errors;
}

export function hasEventExtrasErrors(errors: EventExtrasErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Calls set_event_extras(): host, co-hosts, organizers and admins only. Blank clears a value. */
export async function setEventExtras(supabase: SupabaseServerClient, eventId: string, input: Partial<EventExtras>): Promise<void> {
  const { error } = await supabase.rpc("set_event_extras", {
    p_event_id: eventId,
    p_accessibility_notes: input.accessibilityNotes ?? "",
    p_whatsapp_url: input.whatsappUrl ?? "",
  });
  if (error) throw new Error(error.message);
}
