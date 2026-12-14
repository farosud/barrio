import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EMAIL_LINK_LIFETIME_MINUTES } from "./email-link-lifetime";

describe("email link lifetime", () => {
  it("matches the otp_expiry the auth server is configured with", () => {
    const config = readFileSync(path.join(process.cwd(), "supabase", "config.jsonc"), "utf8");
    const seconds = Number(/^\s*"otp_expiry":\s*(\d+)/m.exec(config)?.[1]);
    expect(seconds).toBe(EMAIL_LINK_LIFETIME_MINUTES * 60);
  });
});
