import { randomBytes, createHash } from "node:crypto";

/** Every personal access token starts with this, so a leaked token is recognizable at a glance. */
export const TOKEN_PREFIX = "brio_";

/** How many characters of the plaintext (including TOKEN_PREFIX) are kept for display in the token list - not enough to guess the rest. */
const DISPLAY_PREFIX_LENGTH = 13;

/** The only expiry choices the settings screen offers (ticket 011). */
export const TOKEN_EXPIRY_CHOICES_DAYS = [7, 30, 90] as const;
export type TokenExpiryDays = (typeof TOKEN_EXPIRY_CHOICES_DAYS)[number];

export function isValidExpiryDays(value: number): value is TokenExpiryDays {
  return (TOKEN_EXPIRY_CHOICES_DAYS as readonly number[]).includes(value);
}

export type GeneratedAgentToken = {
  /** The plaintext token - shown to the member exactly once, never stored. */
  token: string;
  /** First DISPLAY_PREFIX_LENGTH characters of `token`, stored for display. */
  tokenPrefix: string;
  /** sha-256 hex digest of `token` - the only form stored. */
  tokenHash: string;
};

/** sha-256 hex digest - matches verify_agent_token()'s `encode(digest(p_token, 'sha256'), 'hex')`. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * A high-entropy (32 random bytes, 256 bits) personal access token with a
 * recognizable prefix. Hex-encoded (not base64) so the token is safe to
 * paste into a URL, header or shell variable without escaping.
 */
export function generateAgentToken(): GeneratedAgentToken {
  const token = TOKEN_PREFIX + randomBytes(32).toString("hex");
  return {
    token,
    tokenPrefix: token.slice(0, DISPLAY_PREFIX_LENGTH),
    tokenHash: hashToken(token),
  };
}

export function expiryDateFrom(expiresInDays: TokenExpiryDays, now: Date = new Date()): Date {
  return new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);
}

/** Mirrors verify_agent_token()'s own expiry/revocation check, for the settings screen's own display logic (not a security boundary - RLS and verify_agent_token() are). */
export function isAgentTokenActive(token: { revokedAt: string | null; expiresAt: string }, now: Date = new Date()): boolean {
  if (token.revokedAt !== null) return false;
  return new Date(token.expiresAt).getTime() > now.getTime();
}
