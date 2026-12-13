import { describe, expect, it } from "vitest";
import { MAX_ACCESSIBILITY_NOTES, hasEventExtrasErrors, validateEventExtras } from "./extras";

describe("validateEventExtras", () => {
  it("accepts blank values", () => {
    expect(hasEventExtrasErrors(validateEventExtras({}))).toBe(false);
    expect(hasEventExtrasErrors(validateEventExtras({ accessibilityNotes: "  ", whatsappUrl: " " }))).toBe(false);
  });

  it("accepts WhatsApp group and wa.me links", () => {
    expect(validateEventExtras({ whatsappUrl: "https://chat.whatsapp.com/AbCdEf123" }).whatsappUrl).toBeUndefined();
    expect(validateEventExtras({ whatsappUrl: "https://wa.me/message/ABC" }).whatsappUrl).toBeUndefined();
  });

  it("rejects other links, http and look-alike hosts", () => {
    expect(validateEventExtras({ whatsappUrl: "https://example.test/x" }).whatsappUrl).toBeTruthy();
    expect(validateEventExtras({ whatsappUrl: "http://chat.whatsapp.com/abc" }).whatsappUrl).toBeTruthy();
    expect(validateEventExtras({ whatsappUrl: "https://chat.whatsapp.com.evil.test/abc" }).whatsappUrl).toBeTruthy();
  });

  it("limits the accessibility notes", () => {
    expect(validateEventExtras({ accessibilityNotes: "a".repeat(MAX_ACCESSIBILITY_NOTES) }).accessibilityNotes).toBeUndefined();
    expect(validateEventExtras({ accessibilityNotes: "a".repeat(MAX_ACCESSIBILITY_NOTES + 1) }).accessibilityNotes).toBeTruthy();
  });
});
