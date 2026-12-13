// The seam between the push job and the outside world (ticket 024). The
// job only ever talks to a PushSender; the real one (lib/push/sender.ts,
// the `web-push` package) exists only when WEB_PUSH_ENABLED=true and the
// VAPID keys are set. Every test uses a fake.

/** One device: what the browser's PushSubscription.toJSON() gave us. */
export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/** What public/sw.js receives. Text only - never a secret, never private data. */
export type PushPayload = {
  title: string;
  body: string;
  /** A same-origin path, e.g. /c/faro/events/<id> or /avisos. */
  url: string;
  /** The notice id: a second push with the same tag replaces the first on the device. */
  tag: string;
};

export type PushSendResult =
  /** The push service accepted it. */
  | { kind: "sent" }
  /** 404 or 410: the subscription no longer exists - delete it. */
  | { kind: "gone"; statusCode: number }
  /** 429, 5xx or no answer at all: leave it for a later run. */
  | { kind: "retry"; statusCode: number | null }
  /** Anything else: do not try again. */
  | { kind: "failed"; statusCode: number | null };

export interface PushSender {
  send(target: PushTarget, payload: PushPayload): Promise<PushSendResult>;
}

/** One row of get_pending_push_deliveries(): a notice still to push to one device. */
export type PendingPush = {
  notificationId: string;
  subscriptionId: string;
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  target: PushTarget;
  /** The related event as the member can read it right now, or null. */
  event: { id: string; title: string; status: string; communitySlug: string } | null;
};

export type PushOutcome = "sent" | "gone" | "retry" | "failed";

/**
 * The job's data layer. claim() is what makes "at most once" true: it
 * returns true for exactly one caller per (notice, device) - see
 * claim_push_delivery() in the ticket 024 migration.
 */
export interface PushStore {
  listPending(limit: number, now: Date): Promise<PendingPush[]>;
  claim(notificationId: string, subscriptionId: string): Promise<boolean>;
  complete(notificationId: string, subscriptionId: string, outcome: PushOutcome): Promise<void>;
}
