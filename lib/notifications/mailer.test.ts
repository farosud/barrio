import { describe, expect, it } from "vitest";
import { assertLoopbackSmtpHost, getMailpitSmtpTarget, isEmailToMailpitEnabled } from "./mailer";

describe("assertLoopbackSmtpHost", () => {
  it("accepts 127.0.0.1, other 127.x addresses, localhost and ::1", () => {
    expect(() => assertLoopbackSmtpHost("127.0.0.1")).not.toThrow();
    expect(() => assertLoopbackSmtpHost("127.1.2.3")).not.toThrow();
    expect(() => assertLoopbackSmtpHost("localhost")).not.toThrow();
    expect(() => assertLoopbackSmtpHost("::1")).not.toThrow();
  });

  it("rejects a real SMTP provider host", () => {
    expect(() => assertLoopbackSmtpHost("smtp.sendgrid.net")).toThrow(/non-loopback/);
  });

  it("rejects 0.0.0.0 and a public IP - not loopback even though they sound local-ish", () => {
    expect(() => assertLoopbackSmtpHost("0.0.0.0")).toThrow(/non-loopback/);
    expect(() => assertLoopbackSmtpHost("8.8.8.8")).toThrow(/non-loopback/);
  });

  it("rejects an attempt to smuggle a real host through a subdomain-shaped string", () => {
    expect(() => assertLoopbackSmtpHost("localhost.evil.test")).toThrow(/non-loopback/);
    expect(() => assertLoopbackSmtpHost("127.0.0.1.evil.test")).toThrow(/non-loopback/);
  });
});

describe("isEmailToMailpitEnabled", () => {
  it("is false when unset", () => {
    expect(isEmailToMailpitEnabled({})).toBe(false);
  });

  it("is false for any value other than the exact string 'true'", () => {
    expect(isEmailToMailpitEnabled({ EMAIL_TO_LOCAL_MAILPIT: "1" })).toBe(false);
    expect(isEmailToMailpitEnabled({ EMAIL_TO_LOCAL_MAILPIT: "TRUE" })).toBe(false);
    expect(isEmailToMailpitEnabled({ EMAIL_TO_LOCAL_MAILPIT: "false" })).toBe(false);
  });

  it("is true only for the exact string 'true'", () => {
    expect(isEmailToMailpitEnabled({ EMAIL_TO_LOCAL_MAILPIT: "true" })).toBe(true);
  });
});

describe("getMailpitSmtpTarget", () => {
  it("defaults to 127.0.0.1:54325 - the port supabase/config.jsonc exposes Mailpit's SMTP intake on", () => {
    expect(getMailpitSmtpTarget({})).toEqual({ host: "127.0.0.1", port: 54325 });
  });

  it("reads an override from env", () => {
    expect(getMailpitSmtpTarget({ MAILPIT_SMTP_HOST: "127.0.0.2", MAILPIT_SMTP_PORT: "9999" })).toEqual({
      host: "127.0.0.2",
      port: 9999,
    });
  });
});
