/**
 * Basic per-token rate limit on reads (ticket 011). In-memory, fixed
 * window, keyed by the token's hash (never the plaintext) - good enough
 * for one local `next dev` process. It is NOT shared across multiple
 * server processes or restarts: see docs/mcp.md.
 */

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;

type Window = { count: number; windowStart: number };

const hits = new Map<string, Window>();

export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

export function checkRateLimit(tokenHash: string, now: number = Date.now()): RateLimitResult {
  const existing = hits.get(tokenHash);

  if (!existing || now - existing.windowStart >= WINDOW_MS) {
    hits.set(tokenHash, { count: 1, windowStart: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= MAX_REQUESTS_PER_WINDOW) {
    return { allowed: false, retryAfterSeconds: Math.ceil((existing.windowStart + WINDOW_MS - now) / 1000) };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Test-only: clears every tracked window. */
export function resetRateLimitState(): void {
  hits.clear();
}
