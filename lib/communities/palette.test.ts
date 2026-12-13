import { describe, expect, it } from "vitest";
import { isPaletteKey, PALETTE, PALETTE_KEYS, paletteGradientStyle } from "./palette";

describe("PALETTE_KEYS", () => {
  it("has exactly 8 curated keys", () => {
    expect(PALETTE_KEYS).toHaveLength(8);
  });

  it("every key has a matching palette entry with a label and two colors", () => {
    for (const key of PALETTE_KEYS) {
      const entry = PALETTE[key];
      expect(entry.key).toBe(key);
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.from).toMatch(/^#[0-9a-f]{6}$/i);
      expect(entry.to).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe("isPaletteKey", () => {
  it("accepts every curated key", () => {
    for (const key of PALETTE_KEYS) {
      expect(isPaletteKey(key)).toBe(true);
    }
  });

  it("rejects an arbitrary string", () => {
    expect(isPaletteKey("neon")).toBe(false);
    expect(isPaletteKey("")).toBe(false);
  });
});

describe("paletteGradientStyle", () => {
  it("builds a linear-gradient using the key's from/to colors", () => {
    const style = paletteGradientStyle("sunset");
    expect(style.backgroundImage).toBe(`linear-gradient(135deg, ${PALETTE.sunset.from}, ${PALETTE.sunset.to})`);
  });
});
