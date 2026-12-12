import { describe, expect, it } from "vitest";
import { formatSavedHandle, normalizeSocialHandle } from "./social-handles";

describe("normalizeSocialHandle", () => {
  it("accepts a bare handle", () => {
    expect(normalizeSocialHandle("x", "sofil")).toEqual({ value: "sofil", error: null });
    expect(normalizeSocialHandle("github", "sofi-ledesma")).toEqual({ value: "sofi-ledesma", error: null });
    expect(normalizeSocialHandle("linkedin", "sofi-ledesma")).toEqual({ value: "sofi-ledesma", error: null });
  });

  it("accepts an @handle and strips the @", () => {
    expect(normalizeSocialHandle("x", "@sofil")).toEqual({ value: "sofil", error: null });
  });

  it("accepts a full profile URL and extracts the handle", () => {
    expect(normalizeSocialHandle("linkedin", "https://linkedin.com/in/sofi-ledesma")).toEqual({
      value: "sofi-ledesma",
      error: null,
    });
    expect(normalizeSocialHandle("x", "https://x.com/sofil")).toEqual({ value: "sofil", error: null });
    expect(normalizeSocialHandle("x", "twitter.com/sofil")).toEqual({ value: "sofil", error: null });
    expect(normalizeSocialHandle("github", "github.com/sofi-ledesma")).toEqual({
      value: "sofi-ledesma",
      error: null,
    });
  });

  it("accepts a URL with www. and strips a trailing slash", () => {
    expect(normalizeSocialHandle("github", "https://www.github.com/sofi-ledesma/")).toEqual({
      value: "sofi-ledesma",
      error: null,
    });
  });

  it("accepts a URL with a query string", () => {
    expect(normalizeSocialHandle("x", "https://x.com/sofil?s=20&t=abc")).toEqual({
      value: "sofil",
      error: null,
    });
    expect(normalizeSocialHandle("linkedin", "https://linkedin.com/in/sofi-ledesma?trk=public_profile")).toEqual({
      value: "sofi-ledesma",
      error: null,
    });
  });

  it("accepts a country-subdomain URL", () => {
    expect(normalizeSocialHandle("linkedin", "https://ar.linkedin.com/in/sofi-ledesma")).toEqual({
      value: "sofi-ledesma",
      error: null,
    });
    expect(normalizeSocialHandle("linkedin", "uk.linkedin.com/in/sofi-ledesma")).toEqual({
      value: "sofi-ledesma",
      error: null,
    });
  });

  it("rejects a URL from another network with a short message", () => {
    expect(normalizeSocialHandle("x", "https://linkedin.com/in/sofi-ledesma")).toEqual({
      value: "",
      error: "ese link no parece de X",
    });
    expect(normalizeSocialHandle("github", "https://x.com/sofil")).toEqual({
      value: "",
      error: "ese link no parece de GitHub",
    });
    expect(normalizeSocialHandle("linkedin", "https://github.com/sofi-ledesma")).toEqual({
      value: "",
      error: "ese link no parece de LinkedIn",
    });
  });

  it("rejects spaces or invalid characters", () => {
    expect(normalizeSocialHandle("x", "sofi ledesma")).toMatchObject({ value: "", error: expect.any(String) });
    expect(normalizeSocialHandle("github", "sofi!ledesma")).toMatchObject({ value: "", error: expect.any(String) });
  });

  it("rejects an X handle longer than 15 characters", () => {
    expect(normalizeSocialHandle("x", "a".repeat(16))).toMatchObject({ value: "", error: expect.any(String) });
    expect(normalizeSocialHandle("x", "a".repeat(15))).toEqual({ value: "a".repeat(15), error: null });
  });

  it("treats an empty field as nothing to save, not an error", () => {
    expect(normalizeSocialHandle("x", "")).toEqual({ value: "", error: null });
    expect(normalizeSocialHandle("x", "   ")).toEqual({ value: "", error: null });
  });
});

describe("formatSavedHandle", () => {
  it("prefixes @ for x and github but not linkedin", () => {
    expect(formatSavedHandle("x", "sofil")).toBe("@sofil");
    expect(formatSavedHandle("github", "sofi-ledesma")).toBe("@sofi-ledesma");
    expect(formatSavedHandle("linkedin", "sofi-ledesma")).toBe("sofi-ledesma");
  });
});
