import { describe, expect, it } from "vitest";
import { buildCoverPath, COVER_MAX_BYTES, coverErrorMessage, isCoverPath, isCoverPathFor, validateCoverFile } from "./cover";

const COMMUNITY = "11111111-1111-4111-8111-111111111111";
const EVENT = "22222222-2222-4222-8222-222222222222";
const FILE = "33333333-3333-4333-8333-333333333333";

describe("validateCoverFile", () => {
  it("takes JPEG, PNG and WebP up to the size cap", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(validateCoverFile({ type, size: 1024 })).toBeNull();
    }
    expect(validateCoverFile({ type: "image/png", size: COVER_MAX_BYTES })).toBeNull();
  });

  it("refuses other types, empty files and anything over 5 MB", () => {
    expect(validateCoverFile({ type: "image/gif", size: 1024 })).toMatch(/JPG, PNG o WebP/);
    expect(validateCoverFile({ type: "application/pdf", size: 1024 })).not.toBeNull();
    expect(validateCoverFile({ type: "image/png", size: 0 })).toMatch(/vacío/);
    expect(validateCoverFile({ type: "image/png", size: COVER_MAX_BYTES + 1 })).toMatch(/5 MB/);
  });
});

describe("cover paths", () => {
  it("builds the community/event/uuid.ext shape the database policies expect", () => {
    expect(buildCoverPath(COMMUNITY, EVENT, "image/jpeg", FILE)).toBe(`${COMMUNITY}/${EVENT}/${FILE}.jpg`);
    expect(buildCoverPath(COMMUNITY, EVENT, "image/webp", FILE)).toBe(`${COMMUNITY}/${EVENT}/${FILE}.webp`);
    expect(() => buildCoverPath(COMMUNITY, EVENT, "image/gif", FILE)).toThrow();
  });

  it("recognises uploaded covers and nothing else", () => {
    const path = buildCoverPath(COMMUNITY, EVENT, "image/png", FILE);
    expect(isCoverPath(path)).toBe(true);
    expect(isCoverPath(null)).toBe(false);
    expect(isCoverPath("https://example.test/cover.png")).toBe(false);
    expect(isCoverPath(`${COMMUNITY}/${EVENT}/${FILE}.gif`)).toBe(false);
    expect(isCoverPath(`../${path}`)).toBe(false);
  });

  it("checks the path belongs to this event of this community", () => {
    const path = buildCoverPath(COMMUNITY, EVENT, "image/png", FILE);
    expect(isCoverPathFor(path, COMMUNITY, EVENT)).toBe(true);
    expect(isCoverPathFor(path, COMMUNITY, FILE)).toBe(false);
    expect(isCoverPathFor(path, EVENT, EVENT)).toBe(false);
  });
});

describe("coverErrorMessage", () => {
  it("maps the database errors to es-AR copy", () => {
    expect(coverErrorMessage("event_cover_forbidden")).toMatch(/organiza/);
    expect(coverErrorMessage("event_cover_closed")).toMatch(/ya no se puede/);
    expect(coverErrorMessage("boom")).toMatch(/no pudimos/);
  });
});
