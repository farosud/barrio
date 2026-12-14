import { describe, expect, it } from "vitest";
import { PALETTE_KEYS } from "./palette";
import { parseWizardDraft, type WizardDraft } from "./wizard-draft";

const DEFAULTS: WizardDraft = {
  step: 1,
  name: "",
  slug: "",
  slugTouched: false,
  accentKey: PALETTE_KEYS[0],
  accessMode: "invite_only",
  organizerInvites: 0,
  rules: "reglas",
};

describe("parseWizardDraft", () => {
  it("restores a saved draft", () => {
    const raw = JSON.stringify({ ...DEFAULTS, step: 3, name: "Club", slug: "club", slugTouched: true, accessMode: "public", organizerInvites: 2 });
    expect(parseWizardDraft(raw, DEFAULTS)).toMatchObject({ step: 3, name: "Club", slug: "club", slugTouched: true, accessMode: "public", organizerInvites: 2 });
  });

  it("returns null when there is nothing or it is not a draft", () => {
    expect(parseWizardDraft(null, DEFAULTS)).toBeNull();
    expect(parseWizardDraft("{not json", DEFAULTS)).toBeNull();
    expect(parseWizardDraft("42", DEFAULTS)).toBeNull();
  });

  it("falls back to defaults for values that are out of range or the wrong type", () => {
    const parsed = parseWizardDraft(JSON.stringify({ step: 99, accentKey: "nope", accessMode: "x", organizerInvites: 50, name: 5 }), DEFAULTS);
    expect(parsed).toMatchObject({ step: 5, accentKey: DEFAULTS.accentKey, accessMode: "invite_only", organizerInvites: 5, name: "" });
  });
});
