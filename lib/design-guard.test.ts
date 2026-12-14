import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Typography guard (docs/design-spec.md): text is sized by a role class (text-title, text-row, text-caption...),
 * never by a raw Tailwind size or a pixel value, and greys come from the two text tokens. This test keeps the
 * sweep from rotting: a new arbitrary size or an old grey fails here with the file and line.
 */
const ROOTS = ["app", "components"];
const EXCLUDED_FILES = new Set<string>([
  // Avatar initials scale with the avatar's own size, not with a text role.
  "components/ui/avatar.tsx",
]);

const FORBIDDEN: { name: string; pattern: RegExp; use: string }[] = [
  { name: "arbitrary pixel text size", pattern: /(?<![\w-])!?text-\[\d+(\.\d+)?px\]/, use: "a role: text-title, text-heading, text-row, text-body, text-secondary, text-caption..." },
  { name: "Tailwind text size", pattern: /(?<![\w-])text-(xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/, use: "a role from app/globals.css" },
  { name: "legacy role name", pattern: /(?<![\w-])text-(title-1|title-2|headline|meta)(?![\w-])/, use: "text-title, text-title-detail, text-heading, text-caption" },
  { name: "legacy grey", pattern: /text-text-(sub|muted)/, use: "text-text-secondary or text-text-tertiary" },
  { name: "text grey with opacity", pattern: /text-text-(secondary|tertiary)\/\d+/, use: "the grey with no opacity (AA contrast)" },
  { name: "bold weight", pattern: /(?<![\w-])font-bold(?![\w-])/, use: "a role (700 is only text-stat and text-wordmark)" },
  { name: "uppercase section labels", pattern: /(?<![\w-])uppercase(?![\w-])/, use: "SectionLabel (lowercase, tracked)" },
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("typography guard", () => {
  const files = ROOTS.flatMap(sourceFiles).filter((file) => !EXCLUDED_FILES.has(file));

  it("scans the app", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  for (const rule of FORBIDDEN) {
    it(`has no ${rule.name}`, () => {
      const hits: string[] = [];
      for (const file of files) {
        readFileSync(file, "utf8")
          .split("\n")
          .forEach((line, index) => {
            if (rule.pattern.test(line)) hits.push(`${file}:${index + 1}`);
          });
      }
      expect(hits, `use ${rule.use}`).toEqual([]);
    });
  }
});
