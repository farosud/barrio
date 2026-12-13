import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { savePushSubscriptionAction, deletePushSubscriptionAction } = vi.hoisted(() => ({
  savePushSubscriptionAction: vi.fn(),
  deletePushSubscriptionAction: vi.fn(),
}));
vi.mock("@/lib/push/actions", () => ({ savePushSubscriptionAction, deletePushSubscriptionAction }));

import { PushDeviceCard, urlBase64ToUint8Array } from "./push-device-card";

// A placeholder, not a key: the browser APIs are all stubbed below, so
// nothing ever validates it or contacts a push service.
const PUBLIC_KEY = "cGxhY2Vob2xkZXItcHVibGljLWtleQ";
const ENDPOINT = "https://push.invalid/component-test";

type FakeSubscription = {
  endpoint: string;
  toJSON: () => unknown;
  unsubscribe: ReturnType<typeof vi.fn>;
};

/** Stubs Notification, PushManager and navigator.serviceWorker. Nothing is registered until register() is called. */
function stubBrowserPush({ permission = "granted", subscribed = false }: { permission?: NotificationPermission; subscribed?: boolean } = {}) {
  let subscription: FakeSubscription | null = null;
  const makeSubscription = (): FakeSubscription => ({
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: "cDI1NmRo", auth: "YXV0aA" } }),
    unsubscribe: vi.fn(async () => {
      subscription = null;
      return true;
    }),
  });
  if (subscribed) subscription = makeSubscription();

  const pushManager = {
    getSubscription: vi.fn(async () => subscription),
    subscribe: vi.fn(async () => {
      subscription = makeSubscription();
      return subscription;
    }),
  };
  const registration = { pushManager };
  let registered = subscribed;

  const serviceWorker = {
    register: vi.fn(async () => {
      registered = true;
      return registration;
    }),
    getRegistration: vi.fn(async () => (registered ? registration : undefined)),
    ready: Promise.resolve(registration),
  };
  const requestPermission = vi.fn(async () => permission);

  vi.stubGlobal("Notification", { requestPermission, permission: "default" });
  vi.stubGlobal("PushManager", function PushManager() {});
  Object.defineProperty(window.navigator, "serviceWorker", { value: serviceWorker, configurable: true });

  return { serviceWorker, pushManager, requestPermission, current: () => subscription };
}

beforeEach(() => {
  savePushSubscriptionAction.mockReset().mockResolvedValue({ ok: true });
  deletePushSubscriptionAction.mockReset().mockResolvedValue({ ok: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, "serviceWorker");
});

describe("PushDeviceCard", () => {
  it("shows the neutral message and touches no browser API when push is off in this environment", async () => {
    const browser = stubBrowserPush();

    render(<PushDeviceCard vapidPublicKey={null} />);

    expect(screen.getByText("los avisos push no están habilitados en este entorno.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    await Promise.resolve();
    expect(browser.serviceWorker.register).not.toHaveBeenCalled();
    expect(browser.serviceWorker.getRegistration).not.toHaveBeenCalled();
    expect(browser.requestPermission).not.toHaveBeenCalled();
    expect(savePushSubscriptionAction).not.toHaveBeenCalled();
  });

  it("says so when the browser has no push support", async () => {
    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);
    expect(await screen.findByText("este navegador no permite avisos push.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks nothing and registers nothing until the member presses the button", async () => {
    const browser = stubBrowserPush();

    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);

    expect(await screen.findByRole("button", { name: "activá los avisos" })).toBeInTheDocument();
    expect(browser.requestPermission).not.toHaveBeenCalled();
    expect(browser.serviceWorker.register).not.toHaveBeenCalled();
    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
  });

  it("opts in: permission, service worker, subscribe with the public key, then stores the subscription", async () => {
    const browser = stubBrowserPush();
    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);

    fireEvent.click(await screen.findByRole("button", { name: "activá los avisos" }));

    expect(await screen.findByText("los avisos están activados en este dispositivo.")).toBeInTheDocument();
    expect(browser.requestPermission).toHaveBeenCalledTimes(1);
    expect(browser.serviceWorker.register).toHaveBeenCalledWith("/sw.js");
    expect(browser.pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY),
    });
    expect(savePushSubscriptionAction).toHaveBeenCalledWith({
      endpoint: ENDPOINT,
      expirationTime: null,
      keys: { p256dh: "cDI1NmRo", auth: "YXV0aA" },
      userAgent: window.navigator.userAgent,
    });
    expect(screen.getByRole("button", { name: "desactivar" })).toBeInTheDocument();
  });

  it("does not subscribe when the member denies the permission", async () => {
    const browser = stubBrowserPush({ permission: "denied" });
    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);

    fireEvent.click(await screen.findByRole("button", { name: "activá los avisos" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("el navegador tiene bloqueados los avisos de barrio");
    expect(browser.serviceWorker.register).not.toHaveBeenCalled();
    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
    expect(savePushSubscriptionAction).not.toHaveBeenCalled();
  });

  it("unsubscribes the browser again when the server refuses to store the subscription", async () => {
    const browser = stubBrowserPush();
    savePushSubscriptionAction.mockResolvedValue({ ok: false, message: "no pudimos activar los avisos. probá de nuevo." });
    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);

    fireEvent.click(await screen.findByRole("button", { name: "activá los avisos" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("no pudimos activar los avisos");
    expect(browser.current()).toBeNull();
    expect(screen.getByRole("button", { name: "activá los avisos" })).toBeInTheDocument();
  });

  it("shows a device that is already subscribed as on, and opting out deletes the stored subscription and unsubscribes", async () => {
    const browser = stubBrowserPush({ subscribed: true });
    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);

    fireEvent.click(await screen.findByRole("button", { name: "desactivar" }));

    expect(await screen.findByText("los avisos están desactivados en este dispositivo.")).toBeInTheDocument();
    expect(deletePushSubscriptionAction).toHaveBeenCalledWith(ENDPOINT);
    expect(browser.current()).toBeNull();
    expect(browser.requestPermission).not.toHaveBeenCalled();
  });

  it("stays on when the server could not delete the subscription", async () => {
    const browser = stubBrowserPush({ subscribed: true });
    deletePushSubscriptionAction.mockResolvedValue({ ok: false, message: "no pudimos desactivar los avisos. probá de nuevo." });
    render(<PushDeviceCard vapidPublicKey={PUBLIC_KEY} />);

    fireEvent.click(await screen.findByRole("button", { name: "desactivar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("no pudimos desactivar los avisos");
    await waitFor(() => expect(screen.getByRole("button", { name: "desactivar" })).toBeEnabled());
    expect(browser.current()).not.toBeNull();
  });
});

describe("urlBase64ToUint8Array", () => {
  it("decodes base64url with or without padding", () => {
    expect(Array.from(urlBase64ToUint8Array("AQID"))).toEqual([1, 2, 3]);
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });
});
