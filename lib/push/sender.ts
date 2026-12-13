// The real PushSender: the `web-push` package, signing with the VAPID keys
// from env. This is the ONLY module that imports `web-push` to send, and
// createPushSenderFromEnv() is the only way the job gets one - null unless
// WEB_PUSH_ENABLED=true and all three VAPID values are set, so a default
// checkout (and CI) never talks to a push service.
//
// Unit tests never reach the real package: vitest.setup.ts replaces
// `web-push` with a stub that throws if anything tries to send.
import { sendNotification } from "web-push";
import { getVapidDetails, type VapidDetails } from "./config";
import { isAllowedPushEndpoint } from "./validation";
import type { PushPayload, PushSendResult, PushSender, PushTarget } from "./types";

/** How long the push service keeps a push for an offline device: a day, the same window the job looks back. */
export const PUSH_TTL_SECONDS = 24 * 60 * 60;
const PUSH_TIMEOUT_MS = 10_000;

/** 404/410 => gone, 429 and 5xx (and no status at all) => retry, 2xx => sent, the rest => failed. */
export function classifyPushStatus(statusCode: number | null | undefined): PushSendResult {
  if (typeof statusCode !== "number") return { kind: "retry", statusCode: null };
  if (statusCode >= 200 && statusCode < 300) return { kind: "sent" };
  if (statusCode === 404 || statusCode === 410) return { kind: "gone", statusCode };
  if (statusCode === 429 || statusCode >= 500) return { kind: "retry", statusCode };
  return { kind: "failed", statusCode };
}

export function createWebPushSender(vapid: VapidDetails): PushSender {
  return {
    async send(target: PushTarget, payload: PushPayload): Promise<PushSendResult> {
      // Never POST anywhere but an https push service - see lib/push/validation.ts.
      if (!isAllowedPushEndpoint(target.endpoint)) return { kind: "failed", statusCode: null };
      try {
        const response = await sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(payload),
          { vapidDetails: vapid, TTL: PUSH_TTL_SECONDS, timeout: PUSH_TIMEOUT_MS },
        );
        return classifyPushStatus(response.statusCode);
      } catch (error) {
        const statusCode = (error as { statusCode?: unknown } | null)?.statusCode;
        // No HTTP status (network down, timeout, the library refusing the
        // keys) classifies as retry - bounded by the ledger's attempt cap.
        return classifyPushStatus(typeof statusCode === "number" ? statusCode : null);
      }
    },
  };
}

/** The real sender, or null when push is off or a VAPID value is missing. */
export function createPushSenderFromEnv(env: Partial<NodeJS.ProcessEnv> = process.env): PushSender | null {
  const vapid = getVapidDetails(env);
  return vapid ? createWebPushSender(vapid) : null;
}
