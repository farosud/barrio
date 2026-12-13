// Ticket 020: the QR payload format - pure functions, no network calls,
// no third-party QR image service. Mirrors the shape check_in_by_token()
// enforces server-side (supabase/migrations/20261213130003_ticket020_checkin_actions.sql):
// this module only validates *structure*, never whether a token is real -
// that's the database's job, so a structurally valid but wrong/tampered/
// unknown token still reaches the same generic "invalid" error there.

const SCHEME = "barrio";
const KIND = "ci";
const VERSION = "v1";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// gen_random_bytes(24) hex-encoded is 48 chars (192 bits); allow some
// slack either side rather than hard-coding exactly 48, in case the token
// length ever changes without this module needing an update too.
const TOKEN_RE = /^[0-9a-f]{32,128}$/i;

export type CheckinPayload = { eventId: string; token: string };

/** Builds the compact string encoded into "mi entrada"'s QR. No PII. */
export function buildCheckinPayload(eventId: string, token: string): string {
  return `${SCHEME}:${KIND}:${VERSION}:${eventId}:${token}`;
}

/**
 * Parses and structurally validates a scanned/pasted code. Returns null
 * for anything that isn't exactly this shape - wrong scheme/kind/version,
 * a non-UUID event id, a malformed token, extra or missing fields - so
 * the caller can show "código inválido" without ever reaching the
 * database for garbage input.
 */
export function parseCheckinPayload(raw: string): CheckinPayload | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(":");
  if (parts.length !== 5) return null;

  const [scheme, kind, version, eventId, token] = parts;
  if (scheme !== SCHEME || kind !== KIND || version !== VERSION) return null;
  if (!UUID_RE.test(eventId)) return null;
  if (!TOKEN_RE.test(token)) return null;

  return { eventId, token };
}
