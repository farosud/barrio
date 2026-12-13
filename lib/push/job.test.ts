import { describe, expect, it, vi } from "vitest";
import { sendNotification as stubbedSendNotification } from "web-push";
import { runPushJob, sendPendingPushes } from "./job";
import { createFakePushSender, createFakePushStore, pendingPush } from "./testing";

// Everything here runs on the fake sender and the in-memory store
// (lib/push/testing.ts). `web-push` itself is the throwing stub from
// vitest.setup.ts: if the job ever built or used the real sender in these
// tests, they would fail.

const N1 = "00000000-0000-4000-8000-000000000001";
const N2 = "00000000-0000-4000-8000-000000000002";

describe("runPushJob", () => {
  it("sends each pending notice to each of the member's devices once", async () => {
    const { store, statusOf } = createFakePushStore([
      pendingPush({ notificationId: N1, subscriptionId: "phone" }),
      pendingPush({ notificationId: N1, subscriptionId: "laptop" }),
      pendingPush({ notificationId: N2, subscriptionId: "phone", type: "reminder_2h" }),
    ]);
    const { sender, sends } = createFakePushSender();

    const result = await runPushJob({ store, sender });

    expect(result).toEqual({ enabled: true, sent: 3, removedSubscriptions: 0, retryLater: 0, failed: 0, skipped: 0, heldForQuietHours: 0 });
    expect(sends.map((s) => `${s.payload.tag}>${s.target.endpoint}`)).toEqual([
      `${N1}>https://push.invalid/phone`,
      `${N1}>https://push.invalid/laptop`,
      `${N2}>https://push.invalid/phone`,
    ]);
    expect(sends[0].payload).toMatchObject({ title: "barrio", body: '"asado de prueba" cambió' });
    expect(statusOf(N1, "phone")).toBe("sent");
  });

  it("is idempotent: running the job again sends nothing more", async () => {
    const { store } = createFakePushStore([
      pendingPush({ notificationId: N1, subscriptionId: "phone" }),
      pendingPush({ notificationId: N2, subscriptionId: "phone" }),
    ]);
    const { sender, sends } = createFakePushSender();

    await runPushJob({ store, sender });
    const second = await runPushJob({ store, sender });
    const third = await runPushJob({ store, sender });

    expect(sends).toHaveLength(2);
    expect(second).toMatchObject({ sent: 0, skipped: 0 });
    expect(third).toMatchObject({ sent: 0, skipped: 0 });
  });

  it("two runs at the same time still send each notice once per device", async () => {
    const { store } = createFakePushStore([
      pendingPush({ notificationId: N1, subscriptionId: "phone" }),
      pendingPush({ notificationId: N2, subscriptionId: "phone" }),
      pendingPush({ notificationId: N1, subscriptionId: "laptop" }),
    ]);
    const { sender, sends } = createFakePushSender();

    const [a, b] = await Promise.all([runPushJob({ store, sender }), runPushJob({ store, sender })]);

    expect(sends).toHaveLength(3);
    expect(new Set(sends.map((s) => `${s.payload.tag}|${s.target.endpoint}`)).size).toBe(3);
    expect(a.sent + b.sent).toBe(3);
    // Both runs read the same three pending rows; whatever one claimed, the other skipped.
    expect(a.skipped + b.skipped).toBe(3);
  });

  it("never sends a pair it could not claim", async () => {
    const { store } = createFakePushStore([pendingPush({ notificationId: N1, subscriptionId: "phone" })]);
    // Another run already has it.
    await store.claim(N1, "phone");
    const stale = { ...store, listPending: async () => [pendingPush({ notificationId: N1, subscriptionId: "phone" })] };
    const { sender, sends } = createFakePushSender();

    const result = await runPushJob({ store: stale, sender });

    expect(sends).toHaveLength(0);
    expect(result).toMatchObject({ sent: 0, skipped: 1 });
  });

  it("deletes a subscription the push service reports gone (410) and skips its other notices", async () => {
    const { store, removedSubscriptions } = createFakePushStore([
      pendingPush({ notificationId: N1, subscriptionId: "old-phone" }),
      pendingPush({ notificationId: N2, subscriptionId: "old-phone" }),
      pendingPush({ notificationId: N1, subscriptionId: "laptop" }),
    ]);
    const { sender, sends } = createFakePushSender(({ target }) =>
      target.endpoint.endsWith("/old-phone") ? { kind: "gone", statusCode: 410 } : { kind: "sent" },
    );

    const result = await runPushJob({ store, sender });

    expect(removedSubscriptions).toEqual(["old-phone"]);
    expect(result).toMatchObject({ sent: 1, removedSubscriptions: 1, failed: 0 });
    // One attempt told us it is gone; the second notice for that device was not tried.
    expect(sends.filter((s) => s.target.endpoint.endsWith("/old-phone"))).toHaveLength(1);

    const again = await runPushJob({ store, sender });
    expect(again).toMatchObject({ sent: 0, removedSubscriptions: 0 });
    expect(sends).toHaveLength(2);
  });

  it("a 404 is cleaned up the same way", async () => {
    const { store, removedSubscriptions } = createFakePushStore([pendingPush({ notificationId: N1, subscriptionId: "gone" })]);
    const { sender } = createFakePushSender(() => ({ kind: "gone", statusCode: 404 }));

    expect(await runPushJob({ store, sender })).toMatchObject({ removedSubscriptions: 1 });
    expect(removedSubscriptions).toEqual(["gone"]);
  });

  it("leaves a 429 unsent for a later run, which then sends it exactly once", async () => {
    const { store, statusOf } = createFakePushStore([pendingPush({ notificationId: N1, subscriptionId: "phone" })]);
    const { sender, sends } = createFakePushSender((_send, call) => (call === 0 ? { kind: "retry", statusCode: 429 } : { kind: "sent" }));

    const first = await runPushJob({ store, sender });
    expect(first).toMatchObject({ sent: 0, retryLater: 1, failed: 0 });
    expect(statusOf(N1, "phone")).toBe("retry");

    const second = await runPushJob({ store, sender });
    expect(second).toMatchObject({ sent: 1, retryLater: 0 });
    expect(statusOf(N1, "phone")).toBe("sent");

    const third = await runPushJob({ store, sender });
    expect(third).toMatchObject({ sent: 0 });
    expect(sends).toHaveLength(2);
  });

  it("does not retry forever: a push service that keeps answering 503 is given up on after three attempts", async () => {
    const { store, statusOf, attemptsOf } = createFakePushStore([pendingPush({ notificationId: N1, subscriptionId: "phone" })]);
    const { sender, sends } = createFakePushSender(() => ({ kind: "retry", statusCode: 503 }));

    for (let run = 0; run < 6; run += 1) await runPushJob({ store, sender });

    expect(sends).toHaveLength(3);
    expect(attemptsOf(N1, "phone")).toBe(3);
    expect(statusOf(N1, "phone")).toBe("failed");
  });

  it("marks any other error failed and never tries it again", async () => {
    const { store, statusOf } = createFakePushStore([pendingPush({ notificationId: N1, subscriptionId: "phone" })]);
    const { sender, sends } = createFakePushSender(() => ({ kind: "failed", statusCode: 403 }));

    expect(await runPushJob({ store, sender })).toMatchObject({ failed: 1, sent: 0 });
    await runPushJob({ store, sender });

    expect(sends).toHaveLength(1);
    expect(statusOf(N1, "phone")).toBe("failed");
  });

  it("a sender that throws is recorded as failed, not sent twice", async () => {
    const { store, statusOf } = createFakePushStore([pendingPush({ notificationId: N1, subscriptionId: "phone" })]);
    const send = vi.fn().mockRejectedValue(new Error("boom"));

    expect(await runPushJob({ store, sender: { send } })).toMatchObject({ failed: 1 });
    await runPushJob({ store, sender: { send } });

    expect(send).toHaveBeenCalledTimes(1);
    expect(statusOf(N1, "phone")).toBe("failed");
  });

  it("passes the limit and the injected clock to the store", async () => {
    const listPending = vi.fn().mockResolvedValue([]);
    const now = new Date("2026-12-20T12:00:00Z");

    await runPushJob({ store: { listPending, claim: vi.fn(), complete: vi.fn() }, sender: createFakePushSender().sender, now, limit: 7 });

    expect(listPending).toHaveBeenCalledWith(7, now);
  });
});

describe("sendPendingPushes", () => {
  /** A Supabase client stand-in that fails the test if anything touches it. */
  function untouchableSupabase() {
    const rpc = vi.fn(() => {
      throw new Error("the database must not be touched when push is disabled");
    });
    const from = vi.fn(() => {
      throw new Error("the database must not be touched when push is disabled");
    });
    return { client: { rpc, from } as never, rpc, from };
  }

  it("is a no-op that logs \"web push disabled\" by default: no sender, no database, no network", async () => {
    const { client, rpc, from } = untouchableSupabase();
    const log = vi.fn();

    const result = await sendPendingPushes(client, { env: {}, log });

    expect(result).toEqual({ enabled: false, sent: 0, removedSubscriptions: 0, retryLater: 0, failed: 0, skipped: 0, heldForQuietHours: 0 });
    expect(log).toHaveBeenCalledWith("web push disabled");
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("stays off when the flag is on but the keys are missing, and when the keys exist but the flag is off", async () => {
    const log = vi.fn();
    const first = await sendPendingPushes(untouchableSupabase().client, { env: { WEB_PUSH_ENABLED: "true" }, log });
    const second = await sendPendingPushes(untouchableSupabase().client, {
      env: {
        WEB_PUSH_ENABLED: "false",
        WEB_PUSH_VAPID_PUBLIC_KEY: "public-placeholder",
        WEB_PUSH_VAPID_PRIVATE_KEY: "private-placeholder",
        WEB_PUSH_SUBJECT: "mailto:dev@example.test",
      },
      log,
    });

    expect(first.enabled).toBe(false);
    expect(second.enabled).toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenNthCalledWith(1, "web push disabled");
    expect(log).toHaveBeenNthCalledWith(2, "web push disabled");
  });

  it("an explicit null sender is also a no-op", async () => {
    const log = vi.fn();
    const result = await sendPendingPushes(untouchableSupabase().client, { sender: null, log });
    expect(result.enabled).toBe(false);
  });

  it("with a sender, reads pending rows through the service functions and sends through that sender only", async () => {
    const row = {
      notification_id: N1,
      subscription_id: "phone",
      user_id: "user-1",
      type: "rsvp_confirmation",
      payload: { event_id: "11111111-1111-4111-8111-111111111111" },
      endpoint: "https://push.invalid/phone",
      p256dh: "p256dh-key",
      auth: "auth-key",
      event_id: "11111111-1111-4111-8111-111111111111",
      event_title: "asado de prueba",
      event_status: "published",
      community_slug: "faro-test-024",
    };
    const rpc = vi.fn(async (name: string) => {
      if (name === "get_pending_push_deliveries") return { data: [row], error: null };
      if (name === "claim_push_delivery") return { data: true, error: null };
      return { data: null, error: null };
    });
    const { sender, sends } = createFakePushSender();
    const log = vi.fn();
    const now = new Date("2026-12-20T12:00:00Z");

    const result = await sendPendingPushes({ rpc } as never, { sender, log, now, env: {} });

    expect(result).toMatchObject({ enabled: true, sent: 1 });
    expect(sends).toEqual([
      {
        target: { endpoint: "https://push.invalid/phone", p256dh: "p256dh-key", auth: "auth-key" },
        payload: {
          title: "barrio",
          body: 'confirmamos tu lugar en "asado de prueba"',
          url: "/c/faro-test-024/events/11111111-1111-4111-8111-111111111111",
          tag: N1,
        },
      },
    ]);
    expect(rpc.mock.calls).toEqual([
      ["get_pending_push_deliveries", { p_limit: 200, p_now: now.toISOString() }],
      ["claim_push_delivery", { p_notification_id: N1, p_subscription_id: "phone" }],
      ["complete_push_delivery", { p_notification_id: N1, p_subscription_id: "phone", p_outcome: "sent" }],
    ]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("sent 1 push(es)"));
  });

  it("the web-push package in unit tests is a stub that refuses to send", () => {
    expect(() => (stubbedSendNotification as unknown as () => void)()).toThrow(/called from a unit test/);
  });
});

describe("quiet hours in the scheduled job (P0G-04)", () => {
  it("leaves a non-urgent notice pending at 03:00 Mendoza and sends an event change", async () => {
    const { store, statusOf } = createFakePushStore([
      pendingPush({ notificationId: N1, subscriptionId: "phone", type: "reminder_24h" }),
      pendingPush({ notificationId: N2, subscriptionId: "phone", type: "event_changed" }),
    ]);
    const { sender, sends } = createFakePushSender();
    const night = new Date(Date.UTC(2026, 11, 14, 6, 0));

    const result = await runPushJob({ store, sender, now: night, quietHours: true });

    expect(result).toMatchObject({ sent: 1, heldForQuietHours: 1 });
    expect(sends).toHaveLength(1);
    expect(statusOf(N2, "phone")).toBe("sent");
  });
});

