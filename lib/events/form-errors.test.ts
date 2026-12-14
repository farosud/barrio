import { describe, expect, it } from "vitest";
import { withoutFieldError } from "./form-errors";

describe("withoutFieldError", () => {
  it("drops only the edited field's message", () => {
    const errors = { title: "ponele un nombre al plan", address: "contanos el lugar" };
    expect(withoutFieldError(errors, "address")).toEqual({ title: "ponele un nombre al plan" });
    expect(errors.address).toBe("contanos el lugar");
  });

  it("returns the same object when the field has no message", () => {
    const errors = { title: "ponele un nombre al plan" };
    expect(withoutFieldError(errors, "address" as keyof typeof errors)).toBe(errors);
  });
});
