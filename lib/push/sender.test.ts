import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The ONE test file that exercises the real sender's code. It still sends
// nothing: `web-push` is mocked explicitly here (replacing the throwing
// stub from vitest.setup.ts), so sendNotification is a spy that never
// opens a socket. The VAPID keys are throwaway, generated at runtime by
// the real package's generateVAPIDKeys() - never committed, never reused.
const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", () => ({ sendNotification }));

import { classifyPushStatus, createPushSenderFromEnv, createWebPushSender, PUSH_TTL_SECONDS } from "./sender";

const target = { endpoint: "https://push.invalid/device-1", p256dh: "p256dh-key", auth: "auth-key" };
const payload = { title: "barrio", body: '"asado" cambió', url: "/avisos", tag: "n1" };

let vapid: { subject: string; publicKey: string; privateKey: string };

beforeAll(async () => {
  type KeyGenerator = { generateVAPIDKeys: () => { publicKey: string; privateKey: string } };
  const actual = await vi.importActual<KeyGenerator>("web-push");
  const keys = actual.generateVAPIDKeys();
  vapid = { subject: "mailto:dev@example.test", publicKey: keys.publicKey, privateKey: keys.privateKey };
});

beforeEach(() => {
  sendNotification.mockReset();
});

describe("classifyPushStatus", () => {
  it("2xx is sent", () => {
    expect(classifyPushStatus(201)).toEqual({ kind: "sent" });
    expect(classifyPushStatus(200)).toEqual({ kind: "sent" });
  });

  it("404 and 410 mean the subscription is gone", () => {
    expect(classifyPushStatus(404)).toEqual({ kind: "gone", statusCode: 404 });
    expect(classifyPushStatus(410)).toEqual({ kind: "gone", statusCode: 410 });
  });

  it("429, 5xx and no answer are left for a later run", () => {
    expect(classifyPushStatus(429)).toEqual({ kind: "retry", statusCode: 429 });
    expect(classifyPushStatus(500)).toEqual({ kind: "retry", statusCode: 500 });
    expect(classifyPushStatus(503)).toEqual({ kind: "retry", statusCode: 503 });
    expect(classifyPushStatus(null)).toEqual({ kind: "retry", statusCode: null });
    expect(classifyPushStatus(undefined)).toEqual({ kind: "retry", statusCode: null });
  });

  it("any other error is final", () => {
    expect(classifyPushStatus(400)).toEqual({ kind: "failed", statusCode: 400 });
    expect(classifyPushStatus(401)).toEqual({ kind: "failed", statusCode: 401 });
    expect(classifyPushStatus(403)).toEqual({ kind: "failed", statusCode: 403 });
    expect(classifyPushStatus(413)).toEqual({ kind: "failed", statusCode: 413 });
  });
});

describe("createPushSenderFromEnv", () => {
  it("creates no sender by default, with the flag off, or with a value missing", () => {
    expect(createPushSenderFromEnv({})).toBeNull();
    expect(
      createPushSenderFromEnv({
        WEB_PUSH_ENABLED: "false",
        WEB_PUSH_VAPID_PUBLIC_KEY: vapid.publicKey,
        WEB_PUSH_VAPID_PRIVATE_KEY: vapid.privateKey,
        WEB_PUSH_SUBJECT: vapid.subject,
      }),
    ).toBeNull();
    expect(
      createPushSenderFromEnv({ WEB_PUSH_ENABLED: "true", WEB_PUSH_VAPID_PUBLIC_KEY: vapid.publicKey, WEB_PUSH_SUBJECT: vapid.subject }),
    ).toBeNull();
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("creates one only when WEB_PUSH_ENABLED=true and every VAPID value is set", async () => {
    sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });
    const sender = createPushSenderFromEnv({
      WEB_PUSH_ENABLED: "true",
      WEB_PUSH_VAPID_PUBLIC_KEY: vapid.publicKey,
      WEB_PUSH_VAPID_PRIVATE_KEY: vapid.privateKey,
      WEB_PUSH_SUBJECT: vapid.subject,
    });
    expect(sender).not.toBeNull();
    expect(await sender!.send(target, payload)).toEqual({ kind: "sent" });
  });
});

describe("createWebPushSender", () => {
  it("sends the payload as JSON text, signed with the VAPID details, with a one-day TTL", async () => {
    sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });

    expect(await createWebPushSender(vapid).send(target, payload)).toEqual({ kind: "sent" });

    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [subscription, body, options] = sendNotification.mock.calls[0];
    expect(subscription).toEqual({ endpoint: target.endpoint, keys: { p256dh: "p256dh-key", auth: "auth-key" } });
    expect(JSON.parse(body)).toEqual(payload);
    expect(options.vapidDetails).toEqual(vapid);
    expect(options.TTL).toBe(PUSH_TTL_SECONDS);
    // The private key signs the request; it is never part of what the device receives.
    expect(body).not.toContain(vapid.privateKey);
  });

  it("maps a 410 from the push service to gone", async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error("Received unexpected response code"), { statusCode: 410 }));
    expect(await createWebPushSender(vapid).send(target, payload)).toEqual({ kind: "gone", statusCode: 410 });
  });

  it("maps a 404 to gone, a 429 and a 503 to retry, a 403 to failed", async () => {
    const sender = createWebPushSender(vapid);
    for (const [statusCode, expected] of [
      [404, { kind: "gone", statusCode: 404 }],
      [429, { kind: "retry", statusCode: 429 }],
      [503, { kind: "retry", statusCode: 503 }],
      [403, { kind: "failed", statusCode: 403 }],
    ] as const) {
      sendNotification.mockRejectedValueOnce(Object.assign(new Error("push service error"), { statusCode }));
      expect(await sender.send(target, payload)).toEqual(expected);
    }
  });

  it("treats a network error as retry and never throws", async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }));
    expect(await createWebPushSender(vapid).send(target, payload)).toEqual({ kind: "retry", statusCode: null });
  });

  it("refuses an endpoint that is not an https push service, without calling out", async () => {
    const sender = createWebPushSender(vapid);
    for (const endpoint of ["http://push.invalid/device-1", "https://127.0.0.1/hook", "https://localhost/hook"]) {
      expect(await sender.send({ ...target, endpoint }, payload)).toEqual({ kind: "failed", statusCode: null });
    }
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
