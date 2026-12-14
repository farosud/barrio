import { describe, expect, it } from "vitest";
import { parseSuggestionQuery } from "./api";

const q = (s: string) => parseSuggestionQuery(new URLSearchParams(s));
const ID = "0f6b2c1e-1d2a-4c3b-9a8e-1234567890ab";

describe("parseSuggestionQuery", () => {
  it("defaults to the first page of 10", () => {
    expect(q("")).toEqual({ cursor: 0, limit: 10, exclude: [] });
  });
  it("reads cursor, limit and a comma list of ids", () => {
    expect(q(`cursor=20&limit=5&exclude=${ID},${ID.toUpperCase()}`)).toEqual({ cursor: 20, limit: 5, exclude: [ID, ID.toUpperCase()] });
  });
  it("rejects malformed input", () => {
    expect(q("cursor=-1")).toBeNull();
    expect(q("cursor=abc")).toBeNull();
    expect(q("limit=31")).toBeNull();
    expect(q("limit=0")).toBeNull();
    expect(q("exclude=not-a-uuid")).toBeNull();
    expect(q("exclude=" + Array(31).fill(ID).join(","))).toBeNull();
  });
});
