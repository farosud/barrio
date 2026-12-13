import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint, parsePushSubscription } from "./validation";

describe("isAllowedPushEndpoint", () => {
  it("accepts https URLs on named hosts, like the real push services", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc123")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://push.invalid/e2e-device")).toBe(true);
  });

  it("refuses anything the job must never POST to", () => {
    for (const value of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://localhost/push",
      "https://app.localhost/push",
      "https://127.0.0.1/push",
      "https://10.0.0.5/push",
      "https://[::1]/push",
      "https://intranet/push",
      "https://db.internal/push",
      "https://printer.local/push",
      "https://user:pass@push.example.test/abc",
      "https://push.example.test:8443/abc",
      "ftp://push.example.test/abc",
      "javascript:alert(1)",
      "not a url",
      "https://push.example.test/a b",
      "",
      `https://push.example.test/${"a".repeat(2100)}`,
    ]) {
      expect(isAllowedPushEndpoint(value), value).toBe(false);
    }
    expect(isAllowedPushEndpoint(null)).toBe(false);
    expect(isAllowedPushEndpoint(42)).toBe(false);
  });
});

describe("parsePushSubscription", () => {
  const valid = {
    endpoint: "https://push.invalid/device-1",
    expirationTime: null,
    keys: { p256dh: "BPl4c2VkLWtleS1ub3QtcmVhbA", auth: "dGhyb3dhd2F5" },
  };

  it("accepts the shape of PushSubscription.toJSON()", () => {
    expect(parsePushSubscription(valid)).toEqual({
      endpoint: "https://push.invalid/device-1",
      p256dh: "BPl4c2VkLWtleS1ub3QtcmVhbA",
      auth: "dGhyb3dhd2F5",
      userAgent: null,
    });
  });

  it("keeps a trimmed, clipped user agent", () => {
    const parsed = parsePushSubscription({ ...valid, userAgent: `  ${"m".repeat(400)}  ` });
    expect(parsed?.userAgent).toHaveLength(300);
  });

  it("returns null for anything else", () => {
    expect(parsePushSubscription(null)).toBeNull();
    expect(parsePushSubscription("https://push.invalid/device-1")).toBeNull();
    expect(parsePushSubscription({ ...valid, endpoint: "http://push.invalid/device-1" })).toBeNull();
    expect(parsePushSubscription({ endpoint: valid.endpoint })).toBeNull();
    expect(parsePushSubscription({ ...valid, keys: { p256dh: "ok", auth: "" } })).toBeNull();
    expect(parsePushSubscription({ ...valid, keys: { p256dh: "has spaces!", auth: "ok" } })).toBeNull();
    expect(parsePushSubscription({ ...valid, keys: { p256dh: "a".repeat(300), auth: "ok" } })).toBeNull();
  });
});
