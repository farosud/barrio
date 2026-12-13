import { describe, expect, it } from "vitest";
import {
  hasCreateCommunityFormErrors,
  isCommunityAccessMode,
  MAX_NAME_LENGTH,
  MAX_ORGANIZER_INVITES,
  MAX_RULES_LENGTH,
  MIN_NAME_LENGTH,
  validateAccessModeStep,
  validateCreateCommunityForm,
  validateNameStep,
  validateOrganizerInvitesStep,
  validatePaletteStep,
  validateRulesStep,
  validateSlugStep,
} from "./create-community-validation";

describe("validateNameStep", () => {
  it("accepts a name within range", () => {
    expect(validateNameStep("runners del bosque")).toBeNull();
  });

  it("rejects a name shorter than the minimum", () => {
    expect(validateNameStep("a")).not.toBeNull();
    expect(validateNameStep("  ")).not.toBeNull();
  });

  it("rejects a name longer than the maximum", () => {
    expect(validateNameStep("a".repeat(MAX_NAME_LENGTH + 1))).not.toBeNull();
  });

  it("trims before checking length", () => {
    expect(validateNameStep(`  ${"a".repeat(MIN_NAME_LENGTH)}  `)).toBeNull();
  });
});

describe("validateSlugStep", () => {
  it("accepts a well-formed, unreserved slug", () => {
    expect(validateSlugStep("runners-del-bosque")).toBeNull();
  });

  it("rejects a badly formatted slug", () => {
    expect(validateSlugStep("ab")).not.toBeNull();
    expect(validateSlugStep("Mal Formato")).not.toBeNull();
  });

  it("rejects a reserved slug", () => {
    expect(validateSlugStep("admin")).not.toBeNull();
    expect(validateSlugStep("comunidades")).not.toBeNull();
  });
});

describe("validatePaletteStep", () => {
  it("accepts a curated palette key", () => {
    expect(validatePaletteStep("sunset")).toBeNull();
  });

  it("rejects anything outside the curated palette", () => {
    expect(validatePaletteStep("neon")).not.toBeNull();
    expect(validatePaletteStep("")).not.toBeNull();
  });
});

describe("isCommunityAccessMode / validateAccessModeStep", () => {
  it("accepts the three fixed access modes", () => {
    expect(isCommunityAccessMode("public")).toBe(true);
    expect(isCommunityAccessMode("request")).toBe(true);
    expect(isCommunityAccessMode("invite_only")).toBe(true);
    expect(validateAccessModeStep("invite_only")).toBeNull();
  });

  it("rejects anything else, including a custom role name", () => {
    expect(isCommunityAccessMode("organizer")).toBe(false);
    expect(validateAccessModeStep("secret")).not.toBeNull();
  });
});

describe("validateOrganizerInvitesStep", () => {
  it("accepts every integer from 0 to the maximum", () => {
    for (let n = 0; n <= MAX_ORGANIZER_INVITES; n++) {
      expect(validateOrganizerInvitesStep(n)).toBeNull();
    }
  });

  it("rejects a negative count, a count over the maximum, and a non-integer", () => {
    expect(validateOrganizerInvitesStep(-1)).not.toBeNull();
    expect(validateOrganizerInvitesStep(MAX_ORGANIZER_INVITES + 1)).not.toBeNull();
    expect(validateOrganizerInvitesStep(1.5)).not.toBeNull();
  });
});

describe("validateRulesStep", () => {
  it("accepts rules within the length limit, including empty", () => {
    expect(validateRulesStep("")).toBeNull();
    expect(validateRulesStep("respeto\nnada de acoso")).toBeNull();
  });

  it("rejects rules over the length limit", () => {
    expect(validateRulesStep("a".repeat(MAX_RULES_LENGTH + 1))).not.toBeNull();
  });
});

describe("validateCreateCommunityForm", () => {
  const validInput = {
    name: "runners del bosque",
    slug: "runners-del-bosque",
    accentKey: "sunset",
    accessMode: "invite_only",
    organizerInvites: 2,
    rules: "respeto\nnada de acoso",
  };

  it("has no errors for a fully valid form", () => {
    const errors = validateCreateCommunityForm(validInput);
    expect(hasCreateCommunityFormErrors(errors)).toBe(false);
  });

  it("collects one error per invalid field", () => {
    const errors = validateCreateCommunityForm({
      ...validInput,
      name: "a",
      slug: "ab",
      accentKey: "neon",
      accessMode: "secret",
      organizerInvites: 9,
      rules: "a".repeat(MAX_RULES_LENGTH + 1),
    });
    expect(errors.name).toBeDefined();
    expect(errors.slug).toBeDefined();
    expect(errors.accentKey).toBeDefined();
    expect(errors.accessMode).toBeDefined();
    expect(errors.organizerInvites).toBeDefined();
    expect(errors.rules).toBeDefined();
    expect(hasCreateCommunityFormErrors(errors)).toBe(true);
  });
});
