import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// QA-07: every plain server-action form's submit button must disable itself while the
// action is in flight (SubmitButton or PendingSubmit). These two client forms already
// manage their own pending state with disabled={...}.
const ALLOWED = new Set([
  "components/ui/submit-button.tsx",
  "components/ui/pending-submit.tsx",
  "components/agent-tokens/create-token-form.tsx",
  "components/events/announcement-form.tsx",
  // Its "unirme" form only navigates to /invite/<code> on the client - no server action to double-submit.
  "components/communities/community-switcher.tsx",
]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

describe("plain submit buttons", () => {
  it("use SubmitButton or PendingSubmit so a second tap can't queue the action again", () => {
    const offenders = ["app", "components"]
      .flatMap(walk)
      .filter((file) => !ALLOWED.has(file))
      .filter((file) => {
        const src = readFileSync(file, "utf8");
        return /<Button[^>]*type="submit"[\s\S]/.test(src) || /<button[^>]*type="submit"[\s\S]/.test(src);
      });
    expect(offenders).toEqual([]);
  });
});
