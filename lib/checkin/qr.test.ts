import { describe, expect, it } from "vitest";
import { buildCheckinPayload, parseCheckinPayload } from "./qr";

const EVENT_ID = "11111111-2222-3333-4444-555555555555";
const TOKEN = "a".repeat(48);

describe("buildCheckinPayload / parseCheckinPayload", () => {
  it("round-trips a valid payload", () => {
    const payload = buildCheckinPayload(EVENT_ID, TOKEN);
    expect(payload).toBe(`barrio:ci:v1:${EVENT_ID}:${TOKEN}`);
    expect(parseCheckinPayload(payload)).toEqual({ eventId: EVENT_ID, token: TOKEN });
  });

  it("accepts a pasted payload with surrounding whitespace", () => {
    const payload = `  ${buildCheckinPayload(EVENT_ID, TOKEN)}\n`;
    expect(parseCheckinPayload(payload)).toEqual({ eventId: EVENT_ID, token: TOKEN });
  });

  it("rejects a wrong scheme", () => {
    expect(parseCheckinPayload(`notbarrio:ci:v1:${EVENT_ID}:${TOKEN}`)).toBeNull();
  });

  it("rejects a wrong kind", () => {
    expect(parseCheckinPayload(`barrio:rsvp:v1:${EVENT_ID}:${TOKEN}`)).toBeNull();
  });

  it("rejects a wrong version", () => {
    expect(parseCheckinPayload(`barrio:ci:v2:${EVENT_ID}:${TOKEN}`)).toBeNull();
  });

  it("rejects a non-uuid event id", () => {
    expect(parseCheckinPayload(`barrio:ci:v1:not-a-uuid:${TOKEN}`)).toBeNull();
  });

  it("rejects a token with non-hex characters (tampered)", () => {
    const tampered = `g${TOKEN.slice(1)}`;
    expect(parseCheckinPayload(`barrio:ci:v1:${EVENT_ID}:${tampered}`)).toBeNull();
  });

  it("rejects a token that is too short (truncated/tampered)", () => {
    expect(parseCheckinPayload(`barrio:ci:v1:${EVENT_ID}:${TOKEN.slice(0, 10)}`)).toBeNull();
  });

  it("rejects missing fields", () => {
    expect(parseCheckinPayload(`barrio:ci:v1:${EVENT_ID}`)).toBeNull();
  });

  it("rejects extra fields", () => {
    expect(parseCheckinPayload(`barrio:ci:v1:${EVENT_ID}:${TOKEN}:extra`)).toBeNull();
  });

  it("rejects an empty or non-string input", () => {
    expect(parseCheckinPayload("")).toBeNull();
    expect(parseCheckinPayload("   ")).toBeNull();
    // @ts-expect-error - exercising a non-string input a paste/scan could hand us
    expect(parseCheckinPayload(null)).toBeNull();
  });

  it("is case-insensitive on the token's hex characters", () => {
    const upper = TOKEN.toUpperCase();
    expect(parseCheckinPayload(`barrio:ci:v1:${EVENT_ID}:${upper}`)).toEqual({ eventId: EVENT_ID, token: upper });
  });
});
