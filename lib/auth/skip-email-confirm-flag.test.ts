import { describe, expect, it, vi } from "vitest";
import { isSkipEmailConfirmEnabled, warnSkipEmailConfirmOnStartup } from "./skip-email-confirm-flag";

describe("isSkipEmailConfirmEnabled", () => {
  it("is off by default (unset)", () => {
    expect(isSkipEmailConfirmEnabled({})).toBe(false);
  });

  it("is on only for exactly '1'", () => {
    expect(isSkipEmailConfirmEnabled({ AUTH_SKIP_EMAIL_CONFIRM: "1" })).toBe(true);
    for (const value of ["", "0", "true", "TRUE", "yes", " 1"]) {
      expect(isSkipEmailConfirmEnabled({ AUTH_SKIP_EMAIL_CONFIRM: value })).toBe(false);
    }
  });

  it("is on for local production builds (next start) such as the Mac live build", () => {
    expect(isSkipEmailConfirmEnabled({ AUTH_SKIP_EMAIL_CONFIRM: "1", NODE_ENV: "production" })).toBe(true);
  });

  it("is on for a Vercel preview deployment", () => {
    expect(isSkipEmailConfirmEnabled({ AUTH_SKIP_EMAIL_CONFIRM: "1", VERCEL_ENV: "preview" })).toBe(true);
  });

  it("refuses to turn on in Vercel production", () => {
    expect(isSkipEmailConfirmEnabled({ AUTH_SKIP_EMAIL_CONFIRM: "1", VERCEL_ENV: "production" })).toBe(false);
  });
});

describe("warnSkipEmailConfirmOnStartup", () => {
  it("stays quiet when the flag is off", () => {
    const log = vi.fn();
    warnSkipEmailConfirmOnStartup({}, log);
    expect(log).not.toHaveBeenCalled();
  });

  it("warns when the flag is on", () => {
    const log = vi.fn();
    warnSkipEmailConfirmOnStartup({ AUTH_SKIP_EMAIL_CONFIRM: "1" }, log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("AUTH_SKIP_EMAIL_CONFIRM=1");
  });

  it("says the flag is ignored in Vercel production", () => {
    const log = vi.fn();
    warnSkipEmailConfirmOnStartup({ AUTH_SKIP_EMAIL_CONFIRM: "1", VERCEL_ENV: "production" }, log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("ignored");
  });
});
