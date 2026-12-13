import { describe, expect, it } from "vitest";
import { isReservedSlug, isValidSlug, isValidSlugFormat, RESERVED_SLUGS, slugify } from "./slug";

describe("isValidSlugFormat", () => {
  it("accepts lowercase letters, numbers and single hyphens, 3 to 30 characters", () => {
    expect(isValidSlugFormat("faro")).toBe(true);
    expect(isValidSlugFormat("runners-del-bosque")).toBe(true);
    expect(isValidSlugFormat("foo-123")).toBe(true);
    expect(isValidSlugFormat("abc")).toBe(true);
    expect(isValidSlugFormat("a".repeat(30))).toBe(true);
  });

  it("rejects fewer than 3 or more than 30 characters", () => {
    expect(isValidSlugFormat("ab")).toBe(false);
    expect(isValidSlugFormat("a".repeat(31))).toBe(false);
  });

  it("rejects uppercase letters", () => {
    expect(isValidSlugFormat("Faro")).toBe(false);
  });

  it("rejects a leading, trailing or double hyphen", () => {
    expect(isValidSlugFormat("-faro")).toBe(false);
    expect(isValidSlugFormat("faro-")).toBe(false);
    expect(isValidSlugFormat("fa--ro")).toBe(false);
  });

  it("rejects spaces and other symbols", () => {
    expect(isValidSlugFormat("faro club")).toBe(false);
    expect(isValidSlugFormat("faro_club")).toBe(false);
    expect(isValidSlugFormat("faro.club")).toBe(false);
  });
});

describe("isReservedSlug", () => {
  it("flags every reserved slug", () => {
    for (const reserved of RESERVED_SLUGS) {
      expect(isReservedSlug(reserved)).toBe(true);
    }
  });

  it("does not flag an unreserved slug", () => {
    expect(isReservedSlug("runners-del-bosque")).toBe(false);
    expect(isReservedSlug("faro")).toBe(false);
  });
});

describe("isValidSlug", () => {
  it("is true only when the format is valid and the slug is not reserved", () => {
    expect(isValidSlug("runners-del-bosque")).toBe(true);
    expect(isValidSlug("admin")).toBe(false);
    expect(isValidSlug("ab")).toBe(false);
  });
});

describe("slugify", () => {
  it("lowercases and hyphenates a plain name", () => {
    expect(slugify("Runners del Bosque")).toBe("runners-del-bosque");
  });

  it("strips accents", () => {
    expect(slugify("Peña de Mañana")).toBe("pena-de-manana");
  });

  it("collapses symbols and trims leading/trailing hyphens", () => {
    expect(slugify("¡Café & Código!")).toBe("cafe-codigo");
  });

  it("truncates to 30 characters without leaving a trailing hyphen", () => {
    const long = "una comunidad con un nombre extremadamente largo y detallado";
    const result = slugify(long);
    expect(result.length).toBeLessThanOrEqual(30);
    expect(result.endsWith("-")).toBe(false);
  });
});
