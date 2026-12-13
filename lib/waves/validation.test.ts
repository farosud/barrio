import { describe, expect, it } from "vitest";
import {
  isWaitOutcome,
  isWaveLinkReason,
  knownWaveMessage,
  normalizeCohortTag,
  parseCreateWaveForm,
  parseOpensAt,
  WAVE_LINK_MESSAGES,
  WAIT_OUTCOMES,
} from "./validation";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("normalizeCohortTag", () => {
  it("trims and lowercases", () => {
    expect(normalizeCohortTag("  Founders ")).toBe("founders");
  });

  it("accepts digits and single hyphens", () => {
    expect(normalizeCohortTag("ola-2")).toBe("ola-2");
  });

  it.each(["", "   ", "dos palabras", "a--b", "-a", "a-", "ñandú", "x".repeat(31)])("rejects %j", (raw) => {
    expect(normalizeCohortTag(raw)).toBeNull();
  });
});

describe("parseOpensAt", () => {
  it("reads empty as no date", () => {
    expect(parseOpensAt("")).toEqual({ ok: true, value: null });
    expect(parseOpensAt(null)).toEqual({ ok: true, value: null });
  });

  it("reads a form value as Argentina time (UTC-3)", () => {
    expect(parseOpensAt("2026-12-20T18:30")).toEqual({ ok: true, value: "2026-12-20T21:30:00.000Z" });
  });

  it.each(["mañana", "2026-12-20", "2026-13-40T10:00", "2026-12-20T25:00"])("rejects %j", (raw) => {
    expect(parseOpensAt(raw)).toEqual({ ok: false });
  });
});

describe("parseCreateWaveForm", () => {
  const valid = { name: " Ola uno ", cohort_tag: "Founders", size: "200", opens_at: "2026-12-20T18:30" };

  it("returns clean input", () => {
    expect(parseCreateWaveForm(form(valid))).toEqual({
      ok: true,
      input: { name: "Ola uno", cohortTag: "founders", size: 200, opensAt: "2026-12-20T21:30:00.000Z" },
    });
  });

  it("allows no date", () => {
    const result = parseCreateWaveForm(form({ ...valid, opens_at: "" }));
    expect(result.ok && result.input.opensAt).toBeNull();
  });

  it("names the first bad field", () => {
    expect(parseCreateWaveForm(form({ ...valid, name: "  " }))).toEqual({ ok: false, error: "name" });
    expect(parseCreateWaveForm(form({ ...valid, name: "x".repeat(61) }))).toEqual({ ok: false, error: "name" });
    expect(parseCreateWaveForm(form({ ...valid, cohort_tag: "dos palabras" }))).toEqual({ ok: false, error: "tag" });
    expect(parseCreateWaveForm(form({ ...valid, size: "0" }))).toEqual({ ok: false, error: "size" });
    expect(parseCreateWaveForm(form({ ...valid, size: "5001" }))).toEqual({ ok: false, error: "size" });
    expect(parseCreateWaveForm(form({ ...valid, size: "12.5" }))).toEqual({ ok: false, error: "size" });
    expect(parseCreateWaveForm(form({ ...valid, opens_at: "pronto" }))).toEqual({ ok: false, error: "date" });
  });
});

describe("knownWaveMessage", () => {
  it("passes only messages the pages may show", () => {
    expect(knownWaveMessage("ya hay una tanda con ese nombre")).toBe("ya hay una tanda con ese nombre");
    expect(knownWaveMessage("el tamaño va de 1 a 5000.")).toBe("el tamaño va de 1 a 5000.");
    expect(knownWaveMessage("escribinos a http://malo.example")).toBeNull();
    expect(knownWaveMessage(undefined)).toBeNull();
  });
});

describe("outcomes and reasons", () => {
  it("knows the wait outcomes, and no others", () => {
    for (const outcome of WAIT_OUTCOMES) expect(isWaitOutcome(outcome)).toBe(true);
    expect(isWaitOutcome("hacked")).toBe(false);
    expect(isWaitOutcome(undefined)).toBe(false);
  });

  it("has copy for every wave link reason, and only those are wave reasons", () => {
    for (const reason of Object.keys(WAVE_LINK_MESSAGES)) expect(isWaveLinkReason(reason)).toBe(true);
    expect(isWaveLinkReason("expired")).toBe(false);
  });
});
