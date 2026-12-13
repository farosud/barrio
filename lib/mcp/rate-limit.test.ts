import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimitState } from "./rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetRateLimitState();
  });

  it("allows requests under the limit", () => {
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit("token-a", 0).allowed).toBe(true);
    }
  });

  it("blocks once a token exceeds the per-window limit", () => {
    let result = { allowed: true, retryAfterSeconds: 0 };
    for (let i = 0; i < 61; i++) {
      result = checkRateLimit("token-b", 0);
    }
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("tracks separate tokens independently", () => {
    for (let i = 0; i < 60; i++) checkRateLimit("token-c", 0);
    expect(checkRateLimit("token-c", 0).allowed).toBe(false);
    expect(checkRateLimit("token-d", 0).allowed).toBe(true);
  });

  it("resets the window after it elapses", () => {
    for (let i = 0; i < 60; i++) checkRateLimit("token-e", 0);
    expect(checkRateLimit("token-e", 0).allowed).toBe(false);
    expect(checkRateLimit("token-e", 61_000).allowed).toBe(true);
  });
});
