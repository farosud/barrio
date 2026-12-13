// Web push (ticket 024) is OFF unless WEB_PUSH_ENABLED is exactly "true"
// AND the VAPID keys exist - same "off by default, exact match" rule as
// EMAIL_TO_LOCAL_MAILPIT (lib/notifications/mailer.ts). The keys live in
// .env.local only, written by `pnpm vapid:generate`; nothing here has a
// default or a fallback value. See docs/STATUS.md (ticket 024).

type Env = Partial<NodeJS.ProcessEnv>;

/** True only for exactly "true" - unset, "false", "1" and typos all keep push off. */
export function isWebPushEnabled(env: Env = process.env): boolean {
  return env.WEB_PUSH_ENABLED === "true";
}

export type PublicPushConfig =
  | { enabled: true; vapidPublicKey: string }
  | { enabled: false; vapidPublicKey: null };

/**
 * What the browser may know: whether push is on in this environment and
 * the VAPID PUBLIC key to subscribe with. Read on the server per request
 * (app/profile/notifications/page.tsx) and handed to the client component
 * as a prop, so no NEXT_PUBLIC_ copy of the key is needed. Never returns
 * the private key.
 */
export function getPublicPushConfig(env: Env = process.env): PublicPushConfig {
  const vapidPublicKey = env.WEB_PUSH_VAPID_PUBLIC_KEY?.trim();
  if (!isWebPushEnabled(env) || !vapidPublicKey) return { enabled: false, vapidPublicKey: null };
  return { enabled: true, vapidPublicKey };
}

export type VapidDetails = { subject: string; publicKey: string; privateKey: string };

/**
 * The full VAPID details for the sender (server/job only), or null when
 * push is off or anything is missing - in which case no sender is built
 * and the job does nothing.
 */
export function getVapidDetails(env: Env = process.env): VapidDetails | null {
  if (!isWebPushEnabled(env)) return null;
  const publicKey = env.WEB_PUSH_VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.WEB_PUSH_VAPID_PRIVATE_KEY?.trim();
  const subject = env.WEB_PUSH_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { subject, publicKey, privateKey };
}
