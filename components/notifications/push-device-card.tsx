"use client";

// Ticket 024: "avisos en este dispositivo" in /profile/notifications.
//
// Nothing happens until the member presses "activá los avisos": no
// permission prompt, no service worker registration. On mount this only
// LOOKS (getRegistration / getSubscription) to show whether this device is
// already on. When push is off in this environment (`vapidPublicKey` is
// null - see getPublicPushConfig()) it renders the neutral message and
// touches no browser API at all.
//
// The VAPID public key arrives as a prop from the server page. The private
// key never leaves the server.
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form-message";
import { deletePushSubscriptionAction, savePushSubscriptionAction } from "@/lib/push/actions";
import { PUSH_COPY } from "@/lib/push/copy";

export const SERVICE_WORKER_URL = "/sw.js";

type Status = "checking" | "unsupported" | "off" | "on";

/** The VAPID public key (base64url) as the bytes pushManager.subscribe() wants. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export function PushDeviceCard({ vapidPublicKey }: { vapidPublicKey: string | null }) {
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!vapidPublicKey) return;
    let cancelled = false;
    (async () => {
      if (!isPushSupported()) {
        if (!cancelled) setStatus("unsupported");
        return;
      }
      try {
        const subscription = await currentSubscription();
        if (!cancelled) setStatus(subscription ? "on" : "off");
      } catch {
        if (!cancelled) setStatus("off");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey]);

  async function enable() {
    if (!vapidPublicKey) return;
    setError(null);
    setBusy(true);
    try {
      // The browser's permission prompt: only ever from this click.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError(permission === "denied" ? PUSH_COPY.denied : PUSH_COPY.dismissed);
        return;
      }

      const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL);
      await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));

      const result = await savePushSubscriptionAction({ ...subscription.toJSON(), userAgent: navigator.userAgent });
      if (!result.ok) {
        // Not stored on the server: don't leave the browser subscribed to nothing.
        await subscription.unsubscribe().catch(() => undefined);
        setError(result.message);
        return;
      }
      setStatus("on");
    } catch {
      setError(PUSH_COPY.enableFailed);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setError(null);
    setBusy(true);
    try {
      const subscription = await currentSubscription();
      if (subscription) {
        // Server first: if the delete fails the member can press again,
        // and the browser side still matches what is stored.
        const result = await deletePushSubscriptionAction(subscription.endpoint);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        await subscription.unsubscribe();
      }
      setStatus("off");
    } catch {
      setError(PUSH_COPY.disableFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3" data-testid="push-device-card">
      <div className="space-y-1">
        <h2 className="text-row lowercase">{PUSH_COPY.heading}</h2>
        <p className="text-secondary text-text-secondary">{PUSH_COPY.intro}</p>
      </div>

      {!vapidPublicKey ? (
        <p className="text-secondary text-text-secondary" data-testid="push-disabled">
          {PUSH_COPY.disabled}
        </p>
      ) : status === "checking" ? (
        <p className="text-secondary text-text-secondary">{PUSH_COPY.checking}</p>
      ) : status === "unsupported" ? (
        <p className="text-secondary text-text-secondary" data-testid="push-unsupported">
          {PUSH_COPY.unsupported}
        </p>
      ) : status === "on" ? (
        <div className="space-y-3">
          <p role="status" className="text-secondary text-success" data-testid="push-status">
            {PUSH_COPY.on}
          </p>
          <button
            type="button"
            onClick={disable}
            disabled={busy}
            className="rounded-full bg-bg-sheet px-4 py-2 text-label text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none disabled:opacity-50"
          >
            {busy ? PUSH_COPY.disabling : PUSH_COPY.disable}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p role="status" className="text-secondary text-text-secondary" data-testid="push-status">
            {PUSH_COPY.off}
          </p>
          <button
            type="button"
            onClick={enable}
            disabled={busy}
            className="rounded-full bg-white px-4 py-2 text-label text-bg-base focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none disabled:opacity-50"
          >
            {busy ? PUSH_COPY.enabling : PUSH_COPY.enable}
          </button>
        </div>
      )}

      <FormError message={error} />
    </Card>
  );
}
