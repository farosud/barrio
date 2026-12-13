// Shared secret check for the scheduled-job routes (app/api/cron/*).
//
// Vercel cron sends `Authorization: Bearer ${CRON_SECRET}` by itself when the
// CRON_SECRET env var is set on the project; the GitHub Actions schedule
// (.github/workflows/scheduled-jobs.yml) sends the same header. With no
// CRON_SECRET configured every request is refused, so a missing env var can
// never leave a job route open.
import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** True only when the header is exactly `Bearer <secret>` and a non-empty secret is configured. */
export function isAuthorizedCronRequest(authorization: string | null, secret: string | undefined = process.env.CRON_SECRET): boolean {
  if (!secret || !authorization) return false;
  const match = /^Bearer (.+)$/.exec(authorization.trim());
  if (!match) return false;
  // Compare fixed-length digests so neither the length nor the content leaks through timing.
  return timingSafeEqual(digest(match[1]), digest(secret));
}
