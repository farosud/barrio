import { describe, expect, it } from "vitest";
import { isValidPassword, meetsAgeRequirement, meetsConductRequirement, MIN_PASSWORD_LENGTH } from "./account";

describe("isValidPassword", () => {
  it("rejects passwords shorter than the minimum", () => {
    expect(isValidPassword("short1")).toBe(false);
    expect(isValidPassword("a".repeat(MIN_PASSWORD_LENGTH - 1))).toBe(false);
  });

  it("accepts passwords at or above the minimum", () => {
    expect(isValidPassword("a".repeat(MIN_PASSWORD_LENGTH))).toBe(true);
    expect(isValidPassword("averylongpassword123")).toBe(true);
  });
});

describe("meetsAgeRequirement", () => {
  it("is true only when the member confirmed they are an adult", () => {
    expect(meetsAgeRequirement(true)).toBe(true);
    expect(meetsAgeRequirement(false)).toBe(false);
  });
});

describe("meetsConductRequirement", () => {
  it("is true only when the member checked the code of conduct box", () => {
    expect(meetsConductRequirement(true)).toBe(true);
    expect(meetsConductRequirement(false)).toBe(false);
  });
});
