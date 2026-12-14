import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DELETION_GRACE_DAYS,
  daysUntilAccountDeletion,
  isAccountDeletionDue,
  isValidPassword,
  meetsAgeRequirement,
  meetsConductRequirement,
  MIN_PASSWORD_LENGTH,
} from "./account";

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

describe("isAccountDeletionDue", () => {
  const requestedAt = new Date("2026-12-01T00:00:00Z");

  it("is false before the 14 days are up", () => {
    const now = new Date(requestedAt.getTime() + (ACCOUNT_DELETION_GRACE_DAYS - 1) * 24 * 60 * 60 * 1000);
    expect(isAccountDeletionDue(requestedAt, now)).toBe(false);
  });

  it("is false right up to the boundary", () => {
    const oneSecondShort = new Date(requestedAt.getTime() + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000 - 1000);
    expect(isAccountDeletionDue(requestedAt, oneSecondShort)).toBe(false);
  });

  it("is true exactly at 14 days and after", () => {
    const exactly = new Date(requestedAt.getTime() + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000);
    expect(isAccountDeletionDue(requestedAt, exactly)).toBe(true);
    expect(isAccountDeletionDue(requestedAt, new Date(exactly.getTime() + 60_000))).toBe(true);
  });

  it("accepts an ISO string the same as a Date", () => {
    expect(isAccountDeletionDue(requestedAt.toISOString(), new Date(requestedAt.getTime() + 15 * 24 * 60 * 60 * 1000))).toBe(true);
  });
});

describe("daysUntilAccountDeletion", () => {
  const requestedAt = new Date("2026-12-01T00:00:00Z");

  it("counts down from 14", () => {
    expect(daysUntilAccountDeletion(requestedAt, requestedAt)).toBe(14);
  });

  it("never goes negative once the grace period has passed", () => {
    const wayAfter = new Date(requestedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    expect(daysUntilAccountDeletion(requestedAt, wayAfter)).toBe(0);
  });

  it("is 0 exactly at the deadline", () => {
    const exactly = new Date(requestedAt.getTime() + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000);
    expect(daysUntilAccountDeletion(requestedAt, exactly)).toBe(0);
  });
});
