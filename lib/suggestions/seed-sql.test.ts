import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_VENUES } from "./seed-source";

// supabase/seed.sql loads the same invented venues into public.venues so the
// deck's venue refs resolve on a local or preview database.
describe("seed.sql venues", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/seed.sql"), "utf8");
  it("lists every seed venue with the same ref and name", () => {
    for (const v of SEED_VENUES) {
      expect(sql).toContain(`('seed', '${v.sourceRef}', '${v.name.replace(/'/g, "''")}'`);
    }
  });
});
