#!/usr/bin/env node
// Runs the Playwright suite (playwright.config.ts) against the already-
// running local Supabase stack. Reads the stack's own URL and keys from
// `supabase status -o env` at runtime - never committed, never hardcoded
// (AGENTS.md: no secrets in the repo) - and sets both the SUPABASE_*
// names the test files read directly and the NEXT_PUBLIC_SUPABASE_* names
// the app itself needs to start, mirroring scripts/test-integration.mjs.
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

env.NEXT_PUBLIC_SUPABASE_URL = env.SUPABASE_API_URL;
env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;
env.SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;

const result = spawnSync("pnpm", ["exec", "playwright", "test"], { stdio: "inherit", env });

process.exit(result.status ?? 1);
