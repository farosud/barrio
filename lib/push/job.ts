// The reusable core of `pnpm job:push` (scripts/job-push.ts), kept here so
// tests can drive it with a fake sender and a fake store. Same split as
// lib/notifications/job.ts.
//
// "A push is sent at most once per notice" does not depend on this file
// being careful: the store's claim() (claim_push_delivery() in SQL) hands
// each (notice, device) pair to exactly one caller, and this only ever
// sends a pair it has claimed. Run it twice, or twice at once - the second
// run finds nothing to claim.
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPushPayload } from "./payload";
import { shouldHoldForQuietHours } from "./quiet-hours";
import { createPushSenderFromEnv } from "./sender";
import { createSupabasePushStore } from "./store";
import type { PushSender, PushStore } from "./types";

export const PUSH_BATCH_LIMIT = 200;

export type PushJobResult = {
  /** False when push is off in this environment: nothing was read, claimed or sent. */
  enabled: boolean;
  sent: number;
  /** Subscriptions deleted because the push service said 404/410. */
  removedSubscriptions: number;
  /** Left for a later run (429, 5xx, no answer). */
  retryLater: number;
  failed: number;
  /** Pending rows another run had already claimed. */
  skipped: number;
  /** Left pending because it is quiet hours (23:00-08:00) and the notice isn't urgent. */
  heldForQuietHours: number;
};

const EMPTY_RESULT = { sent: 0, removedSubscriptions: 0, retryLater: 0, failed: 0, skipped: 0, heldForQuietHours: 0 };

export type RunPushJobOptions = {
  store: PushStore;
  sender: PushSender;
  now?: Date;
  limit?: number;
  /** Hold non-urgent notices during quiet hours. On for the scheduled job (sendPendingPushes); tests of the core loop leave it off. */
  quietHours?: boolean;
};

/** One pass: read what is pending, claim each pair, send the claimed ones, record what happened. */
export async function runPushJob({ store, sender, now = new Date(), limit = PUSH_BATCH_LIMIT, quietHours = false }: RunPushJobOptions): Promise<PushJobResult> {
  const result: PushJobResult = { enabled: true, ...EMPTY_RESULT };
  // A device the push service just reported gone: skip its other notices in this pass.
  const goneSubscriptions = new Set<string>();

  for (const pending of await store.listPending(limit, now)) {
    if (goneSubscriptions.has(pending.subscriptionId)) continue;
    // Quiet hours (spec 3.10): leave it unclaimed so a run after 08:00 sends it.
    if (quietHours && shouldHoldForQuietHours(pending.type, now)) {
      result.heldForQuietHours += 1;
      continue;
    }

    if (!(await store.claim(pending.notificationId, pending.subscriptionId))) {
      result.skipped += 1;
      continue;
    }

    let outcome;
    try {
      outcome = await sender.send(pending.target, buildPushPayload(pending));
    } catch {
      // A sender must not throw, but if one does the pair is already
      // claimed: record it as failed rather than leave it half-done.
      outcome = { kind: "failed" as const, statusCode: null };
    }

    await store.complete(pending.notificationId, pending.subscriptionId, outcome.kind);

    if (outcome.kind === "sent") result.sent += 1;
    else if (outcome.kind === "retry") result.retryLater += 1;
    else if (outcome.kind === "failed") result.failed += 1;
    else {
      result.removedSubscriptions += 1;
      goneSubscriptions.add(pending.subscriptionId);
    }
  }

  return result;
}

export type SendPendingPushesOptions = {
  env?: Partial<NodeJS.ProcessEnv>;
  now?: Date;
  limit?: number;
  /** Tests pass a fake. When omitted, the real sender is built from env - or not at all. */
  sender?: PushSender | null;
  log?: (message: string) => void;
  /** Defaults to true: 23:00-08:00 Mendoza, non-urgent notices wait. */
  quietHours?: boolean;
};

/**
 * What the scripts call, with a service-role client. When push is off (no
 * WEB_PUSH_ENABLED=true, or a VAPID value missing) this logs "web push
 * disabled" and returns without touching the database or the network: the
 * notices stay unpushed, and anything still unread and under a day old
 * goes out once push is turned on.
 */
export async function sendPendingPushes(supabase: SupabaseClient, options: SendPendingPushesOptions = {}): Promise<PushJobResult> {
  const log = options.log ?? console.log;
  const sender = options.sender === undefined ? createPushSenderFromEnv(options.env ?? process.env) : options.sender;

  if (!sender) {
    log("web push disabled");
    return { enabled: false, ...EMPTY_RESULT };
  }

  const result = await runPushJob({
    store: createSupabasePushStore(supabase),
    sender,
    now: options.now,
    limit: options.limit,
    quietHours: options.quietHours ?? true,
  });
  log(
    `sent ${result.sent} push(es), removed ${result.removedSubscriptions} expired subscription(s), ` +
      `${result.retryLater} left for a later run, ${result.failed} failed.`,
  );
  return result;
}
