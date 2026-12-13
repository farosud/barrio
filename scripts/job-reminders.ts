#!/usr/bin/env tsx
// `pnpm job:reminders` - ticket 010's local scheduled job. No hosted cron,
// no deploy config (AGENTS.md): run this by hand, or loop it yourself, e.g.
//   while true; do pnpm job:reminders; sleep 300; done
// See docs/reminders.md for the full local setup (including Mailpit).
//
// Reads the running stack's own URL/service-role key from
// `supabase status -o env` (same approach as scripts/test-integration.mjs),
// unless SUPABASE_API_URL/SUPABASE_SERVICE_ROLE_KEY are already set (lets
// the integration test suite point this at a known stack without shelling
// out to the CLI again).
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { enqueueDueReminders, sendPendingEmails } from "../lib/notifications/job";
import { markDueNoShows } from "../lib/reliability/job";
import { promoteTrustedHosts } from "../lib/promotion/job";
import { sendPendingPushes } from "../lib/push/job";
import { openDueWaves } from "../lib/waves/job";
import { withWebPushEnv } from "./job-env";

function readStatusEnv(): Record<string, string> {
  const output = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], { encoding: "utf8" });
  const env: Record<string, string> = {};
  for (const line of output.split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)="(.*)"$/);
    if (match) env[`SUPABASE_${match[1]}`] = match[2];
  }
  return env;
}

function parseNowArg(argv: string[]): Date {
  const arg = argv.find((a) => a.startsWith("--now="));
  return arg ? new Date(arg.slice("--now=".length)) : new Date();
}

async function main() {
  const statusEnv = process.env.SUPABASE_API_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? {} : readStatusEnv();
  const env = { ...process.env, ...statusEnv };

  const url = env.SUPABASE_API_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing SUPABASE_API_URL / SUPABASE_SERVICE_ROLE_KEY - run `pnpm db:start` first.");
  }

  const supabase = createClient(url, serviceRoleKey);
  const now = parseNowArg(process.argv.slice(2));

  const enqueued = await enqueueDueReminders(supabase, now);
  for (const result of enqueued) {
    console.log(`enqueued ${result.insertedCount} new "${result.kind}" notification(s)`);
  }

  // Ticket 022: the same loop also writes automatic no-show marks (idempotent).
  const markedNoShows = await markDueNoShows(supabase, now);
  console.log(`marked ${markedNoShows} new no-show(s)`);

  // Waves open on their open date (Emi, 13 Dec 2026). Idempotent.
  const openedWaves = await openDueWaves(supabase, now);
  console.log(`opened ${openedWaves} due wave(s)`);

  // Ticket 026: the nightly trusted-host promotion (idempotent; manual communities are skipped).
  const promoted = await promoteTrustedHosts(supabase, now);
  console.log(`promoted ${promoted} member(s) to trusted host`);

  const origin = env.APP_BASE_URL || "http://127.0.0.1:3000";
  const emailResult = await sendPendingEmails(supabase, { origin, env });
  if (emailResult.skippedDisabled) {
    console.log("EMAIL_TO_LOCAL_MAILPIT is not \"true\" - left every pending notification in-app only.");
  } else {
    console.log(`sent ${emailResult.sent} email(s), skipped ${emailResult.skippedByPreference} by preference.`);
  }

  // Ticket 024: last, so the notices this run just wrote can be pushed too.
  // Logs "web push disabled" and does nothing unless WEB_PUSH_ENABLED=true
  // and the VAPID keys are set (.env.local). At most once per notice per
  // device, however often this or `pnpm job:push` runs.
  await sendPendingPushes(supabase, { env: withWebPushEnv(env), now });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
