import { describe, expect, it } from "vitest";
import { calendarFeedUrl, generateCalendarToken, hashCalendarToken, stripIcsExtension } from "./tokens";

describe("generateCalendarToken", () => {
  it("returns 64 hex characters (256 bits of entropy)", () => {
    const token = generateCalendarToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("never repeats across calls", () => {
    const tokens = new Set(Array.from({ length: 20 }, () => generateCalendarToken()));
    expect(tokens.size).toBe(20);
  });
});

describe("hashCalendarToken", () => {
  it("is deterministic sha-256 hex", () => {
    expect(hashCalendarToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("differs for different input and never returns the plaintext back", () => {
    const token = generateCalendarToken();
    const hash = hashCalendarToken(token);
    expect(hash).not.toBe(token);
    expect(hashCalendarToken("something-else")).not.toBe(hash);
  });
});

describe("calendarFeedUrl / stripIcsExtension", () => {
  it("builds the /calendar/<token>.ics shape and round-trips through stripIcsExtension", () => {
    const token = generateCalendarToken();
    const url = calendarFeedUrl("http://127.0.0.1:3000", token);
    expect(url).toBe(`http://127.0.0.1:3000/calendar/${token}.ics`);
    const routeParam = url.split("/calendar/")[1];
    expect(stripIcsExtension(routeParam)).toBe(token);
  });

  it("leaves a param with no .ics suffix untouched", () => {
    expect(stripIcsExtension("abc123")).toBe("abc123");
  });
});
