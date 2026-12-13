import { describe, expect, it } from "vitest";
import { getPublicPushConfig, getVapidDetails, isWebPushEnabled } from "./config";

// Placeholder strings, not keys: these functions only check presence.
const FULL = {
  WEB_PUSH_ENABLED: "true",
  WEB_PUSH_VAPID_PUBLIC_KEY: "public-placeholder",
  WEB_PUSH_VAPID_PRIVATE_KEY: "private-placeholder",
  WEB_PUSH_SUBJECT: "mailto:dev@example.test",
};

describe("isWebPushEnabled", () => {
  it("is on only for exactly \"true\"", () => {
    expect(isWebPushEnabled({ WEB_PUSH_ENABLED: "true" })).toBe(true);
    for (const value of [undefined, "", "false", "TRUE", "1", "yes", " true"]) {
      expect(isWebPushEnabled({ WEB_PUSH_ENABLED: value })).toBe(false);
    }
  });
});

describe("getPublicPushConfig", () => {
  it("is off by default", () => {
    expect(getPublicPushConfig({})).toEqual({ enabled: false, vapidPublicKey: null });
  });

  it("is off when the flag is on but there is no public key", () => {
    expect(getPublicPushConfig({ WEB_PUSH_ENABLED: "true" })).toEqual({ enabled: false, vapidPublicKey: null });
    expect(getPublicPushConfig({ WEB_PUSH_ENABLED: "true", WEB_PUSH_VAPID_PUBLIC_KEY: "  " })).toEqual({
      enabled: false,
      vapidPublicKey: null,
    });
  });

  it("is off when the keys exist but the flag is not \"true\"", () => {
    expect(getPublicPushConfig({ ...FULL, WEB_PUSH_ENABLED: "false" })).toEqual({ enabled: false, vapidPublicKey: null });
  });

  it("gives the browser the public key and never the private one", () => {
    const config = getPublicPushConfig(FULL);
    expect(config).toEqual({ enabled: true, vapidPublicKey: "public-placeholder" });
    expect(JSON.stringify(config)).not.toContain("private-placeholder");
  });
});

describe("getVapidDetails", () => {
  it("returns all three values when push is on", () => {
    expect(getVapidDetails(FULL)).toEqual({
      subject: "mailto:dev@example.test",
      publicKey: "public-placeholder",
      privateKey: "private-placeholder",
    });
  });

  it("is null when the flag is off or any value is missing", () => {
    expect(getVapidDetails({})).toBeNull();
    expect(getVapidDetails({ ...FULL, WEB_PUSH_ENABLED: undefined })).toBeNull();
    expect(getVapidDetails({ ...FULL, WEB_PUSH_VAPID_PUBLIC_KEY: "" })).toBeNull();
    expect(getVapidDetails({ ...FULL, WEB_PUSH_VAPID_PRIVATE_KEY: undefined })).toBeNull();
    expect(getVapidDetails({ ...FULL, WEB_PUSH_SUBJECT: "" })).toBeNull();
  });
});
