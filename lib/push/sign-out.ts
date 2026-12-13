// Signing out removes this device's push subscription (Emi, 13 Dec 2026;
// before, ticket 024 kept it). Runs in the browser, before the session ends,
// so the server action can still delete the member's own row.
//
// Best effort: nothing here may stop the sign-out. A browser without push,
// a hung service worker lookup, or a failed delete all fall through.
import { currentPushSubscription } from "./browser";

type DeleteResult = { ok: true } | { ok: false; message: string };

export type SignOutPushDeps = {
  getSubscription: () => Promise<Pick<PushSubscription, "endpoint" | "unsubscribe"> | null>;
  deleteOnServer: (endpoint: string) => Promise<DeleteResult>;
  timeoutMs?: number;
};

export const SIGN_OUT_PUSH_TIMEOUT_MS = 3000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/**
 * Deletes this browser's push subscription row for the signed-in member and
 * unsubscribes in the browser. The server delete goes first, while the
 * session still exists. Resolves either way.
 */
export async function removeDevicePushOnSignOut(deps?: Partial<SignOutPushDeps>): Promise<void> {
  const getSubscription = deps?.getSubscription ?? currentPushSubscription;
  const timeoutMs = deps?.timeoutMs ?? SIGN_OUT_PUSH_TIMEOUT_MS;
  try {
    const subscription = await withTimeout(Promise.resolve().then(getSubscription), timeoutMs);
    if (!subscription) return;

    if (deps?.deleteOnServer) {
      await withTimeout(Promise.resolve().then(() => deps.deleteOnServer!(subscription.endpoint)), timeoutMs);
    }
    await withTimeout(Promise.resolve().then(() => subscription.unsubscribe()), timeoutMs);
  } catch {
    // Never block signing out.
  }
}
