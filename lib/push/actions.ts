"use server";

// What the "avisos en este dispositivo" card calls (ticket 024). Both run
// as the signed-in member. The subscription is untrusted input from the
// browser: parsed and checked here before anything is stored.
import { createClient } from "@/lib/supabase/server";
import { getPublicPushConfig } from "./config";
import { PUSH_COPY } from "./copy";
import { deletePushSubscription, savePushSubscription } from "./subscriptions";
import { isAllowedPushEndpoint, parsePushSubscription } from "./validation";

export type PushActionResult = { ok: true } | { ok: false; message: string };

/** Stores this device's subscription. Refuses when push is off in this environment. */
export async function savePushSubscriptionAction(input: unknown): Promise<PushActionResult> {
  if (!getPublicPushConfig().enabled) return { ok: false, message: PUSH_COPY.disabled };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: PUSH_COPY.signedOut };

  const subscription = parsePushSubscription(input);
  if (!subscription) return { ok: false, message: PUSH_COPY.invalid };

  try {
    await savePushSubscription(supabase, subscription);
  } catch {
    return { ok: false, message: PUSH_COPY.enableFailed };
  }
  return { ok: true };
}

/** Deletes this device's subscription. Works even when push is off, so opting out is always possible. */
export async function deletePushSubscriptionAction(endpoint: unknown): Promise<PushActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: PUSH_COPY.signedOut };

  if (!isAllowedPushEndpoint(endpoint)) return { ok: false, message: PUSH_COPY.invalid };

  try {
    await deletePushSubscription(supabase, data.user.id, endpoint);
  } catch {
    return { ok: false, message: PUSH_COPY.disableFailed };
  }
  return { ok: true };
}
