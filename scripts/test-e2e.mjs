#!/usr/bin/env node
// Runs the Playwright suite (playwright.config.ts) against the already-
// running local Supabase stack. Reads the stack's own URL and keys from
// `supabase status -o env` at runtime - never committed, never hardcoded
// (AGENTS.md: no secrets in the repo) - and sets both the SUPABASE_*
// names the test files read directly and the NEXT_PUBLIC_SUPABASE_* names
// the app itself needs to start, mirroring scripts/test-integration.mjs.
import { execFileSync, spawnSync } from "node:child_process";
import { generateVAPIDKeys } from "web-push";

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

// Ticket 024: web push ON for the main e2e server, for this run only. The
// VAPID key pair is generated here, at runtime, and only its PUBLIC half
// is handed to the app (the browser needs it to subscribe; e2e/push.spec.ts
// stubs the browser's push APIs, so no push service is contacted). The
// private half is dropped: with no private key the app cannot build a
// sender, so this run can never send a push. Nothing is written to disk.
env.WEB_PUSH_ENABLED = "true";
env.WEB_PUSH_VAPID_PUBLIC_KEY = generateVAPIDKeys().publicKey;
delete env.WEB_PUSH_VAPID_PRIVATE_KEY;
delete env.WEB_PUSH_SUBJECT;

// "necesito ayuda" is hidden by default (HELP_BUTTON_ENABLED unset). The main
// e2e server runs with it on so e2e/event-help.spec.ts still covers the flow;
// the second server (push off) keeps the default, and the same spec checks
// there that the card is hidden and the screen is a 404.
env.HELP_BUTTON_ENABLED = "true";

const result = spawnSync("pnpm", ["exec", "playwright", "test", ...process.argv.slice(2)], { stdio: "inherit", env });

process.exit(result.status ?? 1);
