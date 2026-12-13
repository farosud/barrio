import { describe, expect, it } from "vitest";
import { buildUnsubscribeUrl, createUnsubscribeToken, getUnsubscribeSecret, verifyUnsubscribeToken } from "./unsubscribe-token";

const SECRET = "test-secret";
const USER_ID = "11111111-1111-1111-1111-111111111111";

describe("createUnsubscribeToken / verifyUnsubscribeToken", () => {
  it("round-trips: a token created for (user, type, secret) verifies for the same inputs", () => {
    const token = createUnsubscribeToken(USER_ID, "reminder", SECRET);
    expect(verifyUnsubscribeToken(USER_ID, "reminder", token, SECRET)).toBe(true);
  });

  it("rejects a token for a different user", () => {
    const token = createUnsubscribeToken(USER_ID, "reminder", SECRET);
    expect(verifyUnsubscribeToken("22222222-2222-2222-2222-222222222222", "reminder", token, SECRET)).toBe(false);
  });

  it("rejects a token for a different preference type", () => {
    const token = createUnsubscribeToken(USER_ID, "reminder", SECRET);
    expect(verifyUnsubscribeToken(USER_ID, "event_cancelled", token, SECRET)).toBe(false);
  });

  it("rejects a token signed with the wrong secret", () => {
    const token = createUnsubscribeToken(USER_ID, "reminder", SECRET);
    expect(verifyUnsubscribeToken(USER_ID, "reminder", token, "wrong-secret")).toBe(false);
  });

  it("rejects a tampered token of a different length", () => {
    const token = createUnsubscribeToken(USER_ID, "reminder", SECRET);
    expect(verifyUnsubscribeToken(USER_ID, "reminder", token + "a", SECRET)).toBe(false);
  });
});

describe("getUnsubscribeSecret", () => {
  it("falls back to a documented local-dev value when unset", () => {
    expect(getUnsubscribeSecret({})).toBe("barrio-local-dev-unsubscribe-secret");
  });

  it("reads an override from env", () => {
    expect(getUnsubscribeSecret({ UNSUBSCRIBE_TOKEN_SECRET: "custom" })).toBe("custom");
  });
});

describe("buildUnsubscribeUrl", () => {
  it("builds a /unsubscribe url whose token verifies", () => {
    const url = buildUnsubscribeUrl("http://127.0.0.1:3000", USER_ID, "feedback_request", SECRET);
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/unsubscribe");
    expect(parsed.searchParams.get("u")).toBe(USER_ID);
    expect(parsed.searchParams.get("type")).toBe("feedback_request");
    const token = parsed.searchParams.get("s")!;
    expect(verifyUnsubscribeToken(USER_ID, "feedback_request", token, SECRET)).toBe(true);
  });
});
