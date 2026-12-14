import { afterEach, describe, expect, it } from "vitest";
import { isHelpButtonEnabled } from "./help-flag";

const original = process.env.HELP_BUTTON_ENABLED;
afterEach(() => {
  if (original === undefined) delete process.env.HELP_BUTTON_ENABLED;
  else process.env.HELP_BUTTON_ENABLED = original;
});

describe("isHelpButtonEnabled", () => {
  it("is off when unset", () => {
    delete process.env.HELP_BUTTON_ENABLED;
    expect(isHelpButtonEnabled()).toBe(false);
  });
  it("is on only for exactly 'true'", () => {
    process.env.HELP_BUTTON_ENABLED = "true";
    expect(isHelpButtonEnabled()).toBe(true);
    for (const value of ["false", "1", "TRUE", ""]) {
      process.env.HELP_BUTTON_ENABLED = value;
      expect(isHelpButtonEnabled()).toBe(false);
    }
  });
});
