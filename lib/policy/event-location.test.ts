import { describe, expect, it } from "vitest";
import {
  isValidEventLocation,
  isValidMaxPeople,
  isValidOnlineUrl,
  requiresOnlineUrl,
} from "./event-location";

describe("isValidMaxPeople", () => {
  it("accepts whole numbers from 1 to 9999", () => {
    expect(isValidMaxPeople(1)).toBe(true);
    expect(isValidMaxPeople(6)).toBe(true);
    expect(isValidMaxPeople(9999)).toBe(true);
  });

  it("rejects zero, negatives, non-integers and values over 9999", () => {
    expect(isValidMaxPeople(0)).toBe(false);
    expect(isValidMaxPeople(-1)).toBe(false);
    expect(isValidMaxPeople(1.5)).toBe(false);
    expect(isValidMaxPeople(10000)).toBe(false);
  });
});

describe("requiresOnlineUrl", () => {
  it("is required for online and híbrido, not presencial", () => {
    expect(requiresOnlineUrl("online")).toBe(true);
    expect(requiresOnlineUrl("hybrid")).toBe(true);
    expect(requiresOnlineUrl("in_person")).toBe(false);
  });
});

describe("isValidOnlineUrl", () => {
  it("accepts http(s) URLs", () => {
    expect(isValidOnlineUrl("https://meet.google.com/abc-defg-hij")).toBe(true);
    expect(isValidOnlineUrl("http://example.com/stream")).toBe(true);
  });

  it("rejects non-http(s) and malformed URLs", () => {
    expect(isValidOnlineUrl("not a url")).toBe(false);
    expect(isValidOnlineUrl("ftp://example.com/file")).toBe(false);
    expect(isValidOnlineUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("isValidEventLocation", () => {
  it("presencial never needs a link", () => {
    expect(isValidEventLocation({ locationType: "in_person", onlineUrl: null })).toBe(true);
  });

  it("online and híbrido need a valid http(s) link", () => {
    expect(isValidEventLocation({ locationType: "online", onlineUrl: "https://zoom.us/j/123" })).toBe(true);
    expect(isValidEventLocation({ locationType: "hybrid", onlineUrl: "https://zoom.us/j/123" })).toBe(true);
    expect(isValidEventLocation({ locationType: "online", onlineUrl: null })).toBe(false);
    expect(isValidEventLocation({ locationType: "hybrid", onlineUrl: "not a url" })).toBe(false);
  });
});
