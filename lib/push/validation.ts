// A push subscription comes from the member's browser, so it is untrusted
// input - and its endpoint is a URL this server will later POST to
// (lib/push/sender.ts). Checked when it is saved (lib/push/actions.ts) and
// again right before every send.

export const PUSH_ENDPOINT_MAX_LENGTH = 2048;
export const PUSH_KEY_MAX_LENGTH = 255;
export const PUSH_USER_AGENT_MAX_LENGTH = 300;

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+={0,2}$/;
const IPV4_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Only an https URL on a named, public-looking host: no IP literals, no
 * localhost, no single-label or internal names, no credentials, default
 * port only. Real push services (FCM, Mozilla autopush, Apple, WNS) all
 * pass; a member cannot point the job at something inside the network.
 */
export function isAllowedPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > PUSH_ENDPOINT_MAX_LENGTH) return false;
  if (/\s/.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port !== "") return false;
  const host = url.hostname.toLowerCase();
  if (host.startsWith("[") || IPV4_PATTERN.test(host)) return false;
  if (!host.includes(".")) return false;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  return true;
}

function isPushKey(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= PUSH_KEY_MAX_LENGTH && BASE64URL_PATTERN.test(value);
}

export type PushSubscriptionInput = {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
};

/** Accepts the shape of PushSubscription.toJSON() plus an optional user agent; null for anything else. */
export function parsePushSubscription(input: unknown): PushSubscriptionInput | null {
  if (typeof input !== "object" || input === null) return null;
  const candidate = input as { endpoint?: unknown; keys?: unknown; userAgent?: unknown };
  if (!isAllowedPushEndpoint(candidate.endpoint)) return null;
  if (typeof candidate.keys !== "object" || candidate.keys === null) return null;
  const keys = candidate.keys as { p256dh?: unknown; auth?: unknown };
  if (!isPushKey(keys.p256dh) || !isPushKey(keys.auth)) return null;
  const userAgent =
    typeof candidate.userAgent === "string" && candidate.userAgent.trim()
      ? candidate.userAgent.trim().slice(0, PUSH_USER_AGENT_MAX_LENGTH)
      : null;
  return { endpoint: candidate.endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent };
}
