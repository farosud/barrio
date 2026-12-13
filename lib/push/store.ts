// The push job's data layer over Supabase. Always a client built with the
// service role key: get_pending_push_deliveries(), claim_push_delivery()
// and complete_push_delivery() are revoked from anon/authenticated (see
// the ticket 024 migration). Never used to serve a member's request.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PendingPush, PushOutcome, PushStore } from "./types";

type PendingRow = {
  notification_id: string;
  subscription_id: string;
  user_id: string;
  type: string;
  payload: Record<string, unknown> | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  event_id: string | null;
  event_title: string | null;
  event_status: string | null;
  community_slug: string | null;
};

export function toPendingPush(row: PendingRow): PendingPush {
  const event =
    row.event_id && row.event_title !== null && row.event_status && row.community_slug
      ? { id: row.event_id, title: row.event_title, status: row.event_status, communitySlug: row.community_slug }
      : null;
  return {
    notificationId: row.notification_id,
    subscriptionId: row.subscription_id,
    userId: row.user_id,
    type: row.type,
    payload: row.payload ?? {},
    target: { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
    event,
  };
}

export function createSupabasePushStore(supabase: SupabaseClient): PushStore {
  return {
    async listPending(limit: number, now: Date): Promise<PendingPush[]> {
      const { data, error } = await supabase.rpc("get_pending_push_deliveries", { p_limit: limit, p_now: now.toISOString() });
      if (error) throw new Error(error.message);
      return ((data ?? []) as PendingRow[]).map(toPendingPush);
    },

    async claim(notificationId: string, subscriptionId: string): Promise<boolean> {
      const { data, error } = await supabase.rpc("claim_push_delivery", {
        p_notification_id: notificationId,
        p_subscription_id: subscriptionId,
      });
      if (error) throw new Error(error.message);
      return data === true;
    },

    async complete(notificationId: string, subscriptionId: string, outcome: PushOutcome): Promise<void> {
      const { error } = await supabase.rpc("complete_push_delivery", {
        p_notification_id: notificationId,
        p_subscription_id: subscriptionId,
        p_outcome: outcome,
      });
      if (error) throw new Error(error.message);
    },
  };
}
