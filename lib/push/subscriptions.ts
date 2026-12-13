// A member's own push subscriptions (ticket 024). Runs as the signed-in
// member (anon key + session cookie, never the service role): row level
// security limits every read and delete to their own rows, and
// save_push_subscription() only ever writes a row for auth.uid().
import type { createClient } from "@/lib/supabase/server";
import type { PushSubscriptionInput } from "./validation";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Stores (or refreshes) this device's subscription for the signed-in member. */
export async function savePushSubscription(supabase: SupabaseServerClient, input: PushSubscriptionInput): Promise<void> {
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: input.endpoint,
    p_p256dh: input.p256dh,
    p_auth: input.auth,
    p_user_agent: input.userAgent,
  });
  if (error) throw new Error(error.message);
}

/** Deletes the member's subscription for this endpoint. Someone else's endpoint matches no row. */
export async function deletePushSubscription(supabase: SupabaseServerClient, userId: string, endpoint: string): Promise<void> {
  const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
  if (error) throw new Error(error.message);
}
