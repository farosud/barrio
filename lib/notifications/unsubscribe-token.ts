// The unsubscribe link every email carries (ticket 010: "a signed/hashed
// token route that sets the preference off without login"). HMAC-SHA256
// over (userId, preference type), keyed by UNSUBSCRIBE_TOKEN_SECRET (env,
// never committed - see .env.example) - stateless by design, so no extra
// table is needed just to track unsubscribe tokens. The secret travels
// from env to the unsubscribe_via_token() SQL function as a plain RPC
// argument (app/unsubscribe/route.ts), never stored in Postgres - see that
// migration's comment for why.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NotificationPreferenceType } from "./types";

const DEV_FALLBACK_SECRET = "barrio-local-dev-unsubscribe-secret";

/** Falls back to a documented, non-sensitive local-dev value when unset, so the app works out of the box without requiring every contributor to mint a secret before `pnpm dev` - override in .env.local for anything beyond that. */
export function getUnsubscribeSecret(env: Partial<NodeJS.ProcessEnv> = process.env): string {
  return env.UNSUBSCRIBE_TOKEN_SECRET || DEV_FALLBACK_SECRET;
}

export function createUnsubscribeToken(userId: string, type: NotificationPreferenceType, secret: string): string {
  return createHmac("sha256", secret).update(`${userId}:${type}`).digest("hex");
}

/** Constant-time compare - this never needs to run fast, only to not leak timing information about how much of the token matched. */
export function verifyUnsubscribeToken(userId: string, type: NotificationPreferenceType, token: string, secret: string): boolean {
  const expected = createUnsubscribeToken(userId, type, secret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const tokenBuf = Buffer.from(token, "utf8");
  if (expectedBuf.length !== tokenBuf.length) return false;
  return timingSafeEqual(expectedBuf, tokenBuf);
}

export function buildUnsubscribeUrl(origin: string, userId: string, type: NotificationPreferenceType, secret: string): string {
  const token = createUnsubscribeToken(userId, type, secret);
  const params = new URLSearchParams({ u: userId, type, s: token });
  return `${origin}/unsubscribe?${params.toString()}`;
}
