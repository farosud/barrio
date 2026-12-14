import { expect, test, type Page } from "@playwright/test";
import { getPushPreference, getPushSubscriptionEndpoints, joinFaroAndVerify } from "./helpers";
import { PUSH_OFF_BASE_URL } from "./push-off-server";

// Ticket 024: web push opt in / opt out in /profile/notifications, the
// per-type "push" switch, and the "not enabled in this environment" state.
//
// No real push service is ever contacted. The browser's push APIs
// (Notification, navigator.serviceWorker, PushManager) are replaced in the
// page by stubBrowserPush() below, so "subscribing" produces a made-up
// endpoint on the reserved .invalid domain. What the test verifies is the
// app's own part: the permission is only asked after the button, the
// subscription is stored for the member, and opting out removes it. The
// server runs with a throwaway VAPID public key and no private key
// (scripts/test-e2e.mjs), so it could not send a push even if asked.

type PushCalls = {
  permissionRequests: number;
  registered: string[];
  subscribeOptions: { userVisibleOnly: boolean; keyLength: number | null } | null;
};

/**
 * Runs in the page before any app code (page.addInitScript). The fake
 * subscription lives in localStorage so it survives a reload, like a real
 * one does.
 */
function stubBrowserPush({ endpoint }: { endpoint: string }) {
  const SUBSCRIPTION_KEY = "__e2e_push_subscription";
  const REGISTERED_KEY = "__e2e_sw_registered";
  const calls: PushCalls = { permissionRequests: 0, registered: [], subscribeOptions: null };
  (window as unknown as { __e2ePush: PushCalls }).__e2ePush = calls;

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
    subscribe: async (options: { userVisibleOnly?: boolean; applicationServerKey?: { byteLength?: number } }) => {
      calls.subscribeOptions = {
        userVisibleOnly: options.userVisibleOnly === true,
        keyLength: options.applicationServerKey?.byteLength ?? null,
      };
      // Made-up, well-formed values - not keys to anything.
      const json: SubscriptionJson = { endpoint, expirationTime: null, keys: { p256dh: "ZTJlLXAyNTZkaC1mYWtl", auth: "ZTJlLWF1dGgtZmFrZQ" } };
      window.localStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(json));
      return toSubscription(json);
    },
  };

  const registration = { scope: `${window.location.origin}/`, pushManager, unregister: async () => true };

  const container = {
    register: async (url: string) => {
      calls.registered.push(String(url));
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

  const FakeNotification = function Notification() {} as unknown as { permission: string; requestPermission: () => Promise<string> };
  FakeNotification.permission = "default";
  FakeNotification.requestPermission = async () => {
    calls.permissionRequests += 1;
    FakeNotification.permission = "granted";
    return "granted";
  };
  Object.defineProperty(window, "Notification", { configurable: true, writable: true, value: FakeNotification });
}

function pushCalls(page: Page): Promise<PushCalls> {
  return page.evaluate(() => (window as unknown as { __e2ePush: PushCalls }).__e2ePush);
}

function uniqueEndpoint(): string {
  return `https://push.invalid/e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

test("a member opts in to push only after pressing the button, the subscription is stored, and opting out removes it", async ({ page }) => {
  const endpoint = uniqueEndpoint();
  await page.addInitScript(stubBrowserPush, { endpoint });
  const email = await joinFaroAndVerify(page, "push-optin");

  await page.goto("/profile/notifications");
  const card = page.getByTestId("push-device-card");
  await expect(card.getByRole("heading", { name: "avisos en este dispositivo" })).toBeVisible();

  // Before the click: no permission prompt, no service worker, nothing stored.
  const enable = card.getByRole("button", { name: "activá los avisos" });
  await expect(enable).toBeVisible();
  await expect(card.getByTestId("push-status")).toHaveText("los avisos están desactivados en este dispositivo.");
  expect(await pushCalls(page)).toEqual({ permissionRequests: 0, registered: [], subscribeOptions: null });
  expect(await getPushSubscriptionEndpoints(email)).toEqual([]);

  await enable.click();

  await expect(card.getByTestId("push-status")).toHaveText("los avisos están activados en este dispositivo.");
  // One permission request, the real service worker path, and a subscribe
  // call made with the server's VAPID public key (an uncompressed P-256
  // point is 65 bytes).
  expect(await pushCalls(page)).toEqual({
    permissionRequests: 1,
    registered: ["/sw.js"],
    subscribeOptions: { userVisibleOnly: true, keyLength: 65 },
  });
  expect(await getPushSubscriptionEndpoints(email)).toEqual([endpoint]);

  // Still on after a reload, with no second prompt.
  await page.reload();
  await expect(card.getByTestId("push-status")).toHaveText("los avisos están activados en este dispositivo.");
  expect((await pushCalls(page)).permissionRequests).toBe(0);

  await card.getByRole("button", { name: "desactivar" }).click();

  await expect(card.getByTestId("push-status")).toHaveText("los avisos están desactivados en este dispositivo.");
  await expect(card.getByRole("button", { name: "activá los avisos" })).toBeVisible();
  expect(await getPushSubscriptionEndpoints(email)).toEqual([]);

  // And it stays off.
  await page.reload();
  await expect(card.getByTestId("push-status")).toHaveText("los avisos están desactivados en este dispositivo.");
});

test("the service worker and the manifest are served", async ({ page }) => {
  await joinFaroAndVerify(page, "push-assets");

  const worker = await page.request.get("/sw.js");
  expect(worker.ok()).toBe(true);
  expect(worker.headers()["content-type"]).toContain("javascript");
  const workerSource = await worker.text();
  expect(workerSource).toContain('addEventListener("push"');
  expect(workerSource).toContain('addEventListener("notificationclick"');

  const manifest = await page.request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ name: "Barrio", start_url: "/", display: "standalone" });

  await page.goto("/profile/notifications");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");

  const icon = await page.request.get("/icons/icon-192.png");
  expect(icon.ok()).toBe(true);
});

test("the push switch per type moves on its own, next to en la app and por email", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "push-switch");

  await page.goto("/profile/notifications");
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*push/, checked: true })).toBeVisible();
  expect(await getPushPreference(email, "reminder")).toBeNull();

  await page.getByRole("switch", { name: /recordatorios antes del plan.*push/, checked: true }).click();

  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*push/, checked: false })).toBeVisible();
  // The other two switches of the same type did not move.
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*en la app/, checked: true })).toBeVisible();
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*por email/, checked: true })).toBeVisible();
  // Nor did another type's push switch.
  await expect(page.getByRole("switch", { name: /avisos cuando un plan se cancela.*push/, checked: true })).toBeVisible();
  expect(await getPushPreference(email, "reminder")).toBe(false);

  // An in-app-only type has a push switch too.
  await page.getByRole("switch", { name: /avisos de quien organiza un plan.*push/, checked: true }).click();
  await expect(page.getByRole("switch", { name: /avisos de quien organiza un plan.*push/, checked: false })).toBeVisible();
  expect(await getPushPreference(email, "announcement")).toBe(false);

  await page.getByRole("switch", { name: /recordatorios antes del plan.*push/, checked: false }).click();
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*push/, checked: true })).toBeVisible();
  expect(await getPushPreference(email, "reminder")).toBe(true);
});

test("with web push off the card says so and nothing is registered", async ({ page }) => {
  // Sign up on the main server; the session cookie is for 127.0.0.1, so it
  // is also valid on the second server, which runs with WEB_PUSH_ENABLED off.
  const email = await joinFaroAndVerify(page, "push-off");

  await page.goto(`${PUSH_OFF_BASE_URL}/profile/notifications`);
  await expect(page.getByRole("heading", { name: "configurar avisos" })).toBeVisible();

  const card = page.getByTestId("push-device-card");
  await expect(card.getByTestId("push-disabled")).toHaveText("los avisos push no están habilitados en este entorno.");
  await expect(card.getByRole("button")).toHaveCount(0);

  // The real browser APIs here, no stubs: no service worker was registered.
  const registrations = await page.evaluate(async () =>
    "serviceWorker" in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  );
  expect(registrations).toBe(0);
  expect(page.context().serviceWorkers()).toHaveLength(0);
  expect(await getPushSubscriptionEndpoints(email)).toEqual([]);

  // The per-type switches are still there: they are preferences, not a subscription.
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*push/, checked: true })).toBeVisible();
});
