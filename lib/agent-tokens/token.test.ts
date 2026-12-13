import { describe, expect, it } from "vitest";
import {
  TOKEN_PREFIX,
  expiryDateFrom,
  generateAgentToken,
  hashToken,
  isAgentTokenActive,
  isValidExpiryDays,
} from "./token";

describe("generateAgentToken", () => {
  it("starts with the recognizable brio_ prefix", () => {
    const { token } = generateAgentToken();
    expect(token.startsWith(TOKEN_PREFIX)).toBe(true);
  });

  it("is high entropy - 32 random bytes, hex-encoded", () => {
    const { token } = generateAgentToken();
    expect(token).toMatch(/^brio_[0-9a-f]{64}$/);
  });

  it("never repeats across calls", () => {
    const seen = new Set(Array.from({ length: 50 }, () => generateAgentToken().token));
    expect(seen.size).toBe(50);
  });

  it("returns a prefix that is a strict, short prefix of the token - not enough to guess the rest", () => {
    const { token, tokenPrefix } = generateAgentToken();
    expect(token.startsWith(tokenPrefix)).toBe(true);
    expect(tokenPrefix.length).toBeLessThan(token.length / 2);
  });

  it("returns the sha-256 hex digest of the token as tokenHash", () => {
    const { token, tokenHash } = generateAgentToken();
    expect(tokenHash).toBe(hashToken(token));
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("never returns the plaintext token as part of the hash", () => {
    const { token, tokenHash } = generateAgentToken();
    expect(tokenHash).not.toContain(token);
  });
});

describe("hashToken", () => {
  it("is deterministic", () => {
    expect(hashToken("brio_abc")).toBe(hashToken("brio_abc"));
  });

  it("is sensitive to every character", () => {
    expect(hashToken("brio_abc")).not.toBe(hashToken("brio_abd"));
  });
});

describe("isValidExpiryDays", () => {
  it("accepts 7, 30 and 90", () => {
    expect(isValidExpiryDays(7)).toBe(true);
    expect(isValidExpiryDays(30)).toBe(true);
    expect(isValidExpiryDays(90)).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isValidExpiryDays(1)).toBe(false);
    expect(isValidExpiryDays(365)).toBe(false);
    expect(isValidExpiryDays(0)).toBe(false);
    expect(isValidExpiryDays(-7)).toBe(false);
  });
});

describe("expiryDateFrom", () => {
  it("adds exactly N days to the given instant", () => {
    const now = new Date("2026-12-13T00:00:00.000Z");
    expect(expiryDateFrom(7, now).toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(expiryDateFrom(30, now).toISOString()).toBe("2027-01-12T00:00:00.000Z");
    expect(expiryDateFrom(90, now).toISOString()).toBe("2027-03-13T00:00:00.000Z");
  });
});

describe("isAgentTokenActive", () => {
  const now = new Date("2026-12-13T12:00:00.000Z");

  it("is active when not revoked and not yet expired", () => {
    expect(isAgentTokenActive({ revokedAt: null, expiresAt: "2026-12-14T00:00:00.000Z" }, now)).toBe(true);
  });

  it("is inactive once revoked, even if not yet expired", () => {
    expect(isAgentTokenActive({ revokedAt: "2026-12-13T01:00:00.000Z", expiresAt: "2026-12-14T00:00:00.000Z" }, now)).toBe(
      false,
    );
  });

  it("is inactive once expired", () => {
    expect(isAgentTokenActive({ revokedAt: null, expiresAt: "2026-12-13T00:00:00.000Z" }, now)).toBe(false);
  });
});
