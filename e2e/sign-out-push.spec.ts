import { expect, test } from "@playwright/test";
import { getPushSubscriptionEndpoints, joinFaroAndVerify } from "./helpers";

// Decision 7 (Emi, 13 Dec 2026): signing out removes this device's push
// subscription. Same browser stub as e2e/push.spec.ts: no real push service
// is contacted, and the endpoint is on the reserved .invalid domain.

function stubBrowserPush({ endpoint }: { endpoint: string }) {
  const SUBSCRIPTION_KEY = "__e2e_push_subscription";
  const REGISTERED_KEY = "__e2e_sw_registered";

  type SubscriptionJson = { endpoint: string; expirationTime: null; keys: { p256dh: string; auth: string } };
  const readStored = (): SubscriptionJson | null => {
    try {
      return JSON.parse(window.localStorage.getItem(SUBSCRIPTION_KEY) ?? "null");
    } catch {
      return null;
    }
  };
  const toSubscription = (json: SubscriptionJson) => ({
    endpoint: json.endpoint,
    expirationTime: null,
    toJSON: () => json,
    unsubscribe: async () => {
      window.localStorage.removeItem(SUBSCRIPTION_KEY);
      return true;
    },
  });
  const pushManager = {
    getSubscription: async () => {
      const stored = readStored();
      return stored ? toSubscription(stored) : null;
    },
    subscribe: async () => {
      const json: SubscriptionJson = {
        endpoint,
        expirationTime: null,
        keys: { p256dh: "ZTJlLXAyNTZkaC1mYWtl", auth: "ZTJlLWF1dGgtZmFrZQ" },
      };
      window.localStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(json));
      return toSubscription(json);
    },
  };
  const registration = { scope: `${window.location.origin}/`, pushManager, unregister: async () => true };
  const container = {
    register: async () => {
      window.localStorage.setItem(REGISTERED_KEY, "1");
      return registration;
    },
    getRegistration: async () => (window.localStorage.getItem(REGISTERED_KEY) ? registration : undefined),
    getRegistrations: async () => (window.localStorage.getItem(REGISTERED_KEY) ? [registration] : []),
    ready: Promise.resolve(registration),
    controller: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  Object.defineProperty(Navigator.prototype, "serviceWorker", { configurable: true, get: () => container });
  if (!("PushManager" in window)) {
    Object.defineProperty(window, "PushManager", { configurable: true, value: function PushManager() {} });
  }
  const FakeNotification = function Notification() {} as unknown as {
    permission: string;
    requestPermission: () => Promise<string>;
  };
  FakeNotification.permission = "default";
  FakeNotification.requestPermission = async () => {
    FakeNotification.permission = "granted";
    return "granted";
  };
  Object.defineProperty(window, "Notification", { configurable: true, writable: true, value: FakeNotification });
}

test("signing out deletes this device's push subscription and unsubscribes the browser", async ({ page }) => {
  const endpoint = `https://push.invalid/e2e-signout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await page.addInitScript(stubBrowserPush, { endpoint });
  const email = await joinFaroAndVerify(page, "sign-out-push");

  await page.goto("/profile/notifications");
  const card = page.getByTestId("push-device-card");
  await card.getByRole("button", { name: "activá los avisos" }).click();
  await expect(card.getByTestId("push-status")).toHaveText("los avisos están activados en este dispositivo.");
  expect(await getPushSubscriptionEndpoints(email)).toEqual([endpoint]);

  await page.goto("/profile");
  await page.getByRole("button", { name: "cerrar sesión" }).click();
  await page.waitForURL(/\/welcome/);

  expect(await getPushSubscriptionEndpoints(email)).toEqual([]);
  expect(await page.evaluate(() => window.localStorage.getItem("__e2e_push_subscription"))).toBeNull();
});

test("signing out without a push subscription still works", async ({ page }) => {
  await joinFaroAndVerify(page, "sign-out-no-push");
  await page.goto("/profile");
  await page.getByRole("button", { name: "cerrar sesión" }).click();
  await page.waitForURL(/\/welcome/);
  await expect(page.getByRole("heading", { name: "tu comunidad, fuera de la pantalla" })).toBeVisible();
});
