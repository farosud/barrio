#!/usr/bin/env node
// Runs the integration test suite (vitest.integration.config.ts) against
// the already-running local Supabase stack. Reads the stack's own URL and
// anon key from `supabase status -o env` at runtime - never committed,
// never hardcoded (ticket 003/AGENTS.md: no secrets in the repo).
import { execFileSync, spawnSync } from "node:child_process";

const statusOutput = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
  encoding: "utf8",
});

const env = { ...process.env };
for (const line of statusOutput.split("\n")) {
  const match = line.match(/^([A-Z0-9_]+)="(.*)"$/);
  if (!match) continue;
  env[`SUPABASE_${match[1]}`] = match[2];
}

const result = spawnSync(
  "pnpm",
  ["exec", "vitest", "run", "--config", "vitest.integration.config.ts"],
  { stdio: "inherit", env },
);

process.exit(result.status ?? 1);
