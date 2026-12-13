// Test doubles for the push job (ticket 024). Imported by tests only -
// nothing in app/ or scripts/ uses this file. No test ever sends a real
// push: the job gets this fake sender, and vitest.setup.ts replaces the
// `web-push` package itself with a stub that throws.
import type { PendingPush, PushOutcome, PushPayload, PushSendResult, PushSender, PushStore, PushTarget } from "./types";

export type FakeSend = { target: PushTarget; payload: PushPayload };

/** Records every send. `respond` decides the outcome per call (default: sent). */
export function createFakePushSender(respond: (send: FakeSend, callIndex: number) => PushSendResult = () => ({ kind: "sent" })) {
  const sends: FakeSend[] = [];
  const sender: PushSender = {
    async send(target, payload) {
      const send = { target, payload };
      sends.push(send);
      return respond(send, sends.length - 1);
    },
  };
  return { sender, sends };
}

type LedgerRow = { status: "claimed" | "sent" | "retry" | "failed"; attempts: number };

/**
 * An in-memory PushStore with the same rules as the SQL functions
 * (get_pending_push_deliveries, claim_push_delivery,
 * complete_push_delivery): a pair is pending while it has no ledger row or
 * one waiting for a retry with attempts left; claim() succeeds for exactly
 * one caller; 'gone' deletes the subscription.
 */
export function createFakePushStore(initial: PendingPush[], maxAttempts = 3) {
  let pending = [...initial];
  const ledger = new Map<string, LedgerRow>();
  const removedSubscriptions: string[] = [];
  const key = (notificationId: string, subscriptionId: string) => `${notificationId}|${subscriptionId}`;

  const store: PushStore = {
    async listPending(limit) {
      return pending
        .filter((p) => {
          const row = ledger.get(key(p.notificationId, p.subscriptionId));
          return !row || (row.status === "retry" && row.attempts < maxAttempts);
        })
        .slice(0, limit);
    },
    async claim(notificationId, subscriptionId) {
      if (!pending.some((p) => p.notificationId === notificationId && p.subscriptionId === subscriptionId)) return false;
      const k = key(notificationId, subscriptionId);
      const row = ledger.get(k);
      if (!row) {
        ledger.set(k, { status: "claimed", attempts: 1 });
        return true;
      }
      if (row.status === "retry" && row.attempts < maxAttempts) {
        ledger.set(k, { status: "claimed", attempts: row.attempts + 1 });
        return true;
      }
      return false;
    },
    async complete(notificationId, subscriptionId, outcome: PushOutcome) {
      const k = key(notificationId, subscriptionId);
      const row = ledger.get(k);
      if (!row || row.status !== "claimed") return;
      if (outcome === "gone") {
        removedSubscriptions.push(subscriptionId);
        pending = pending.filter((p) => p.subscriptionId !== subscriptionId);
        for (const existing of [...ledger.keys()]) {
          if (existing.endsWith(`|${subscriptionId}`)) ledger.delete(existing);
        }
        return;
      }
      if (outcome === "retry") {
        ledger.set(k, { ...row, status: row.attempts >= maxAttempts ? "failed" : "retry" });
        return;
      }
      ledger.set(k, { ...row, status: outcome });
    },
  };

  return {
    store,
    removedSubscriptions,
    statusOf: (notificationId: string, subscriptionId: string) => ledger.get(key(notificationId, subscriptionId))?.status ?? null,
    attemptsOf: (notificationId: string, subscriptionId: string) => ledger.get(key(notificationId, subscriptionId))?.attempts ?? 0,
  };
}

/** A pending push with sensible defaults; the endpoint is a reserved, unroutable .invalid host. */
export function pendingPush(overrides: Partial<PendingPush> = {}): PendingPush {
  const subscriptionId = overrides.subscriptionId ?? "sub-1";
  return {
    notificationId: "00000000-0000-4000-8000-000000000001",
    subscriptionId,
    userId: "user-1",
    type: "event_changed",
    payload: { event_id: "11111111-1111-4111-8111-111111111111", title: "asado de prueba" },
    target: { endpoint: `https://push.invalid/${subscriptionId}`, p256dh: "p256dh-key", auth: "auth-key" },
    event: { id: "11111111-1111-4111-8111-111111111111", title: "asado de prueba", status: "published", communitySlug: "faro-test-024" },
    ...overrides,
  };
}
