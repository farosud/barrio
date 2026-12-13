#!/usr/bin/env tsx
// `pnpm job:waves` - opens scheduled waves whose open date has passed
// (Emi, 13 Dec 2026: waves open automatically). No hosted cron, no deploy
// config (AGENTS.md): run it by hand, or loop it yourself, e.g.
//   while true; do pnpm job:waves; sleep 300; done
// `pnpm job:reminders` also runs this step.
//
// Idempotent: a wave that is already open is never opened or announced
// twice. Admins can still open a wave by hand.
// `--now=<ISO8601>` overrides the clock, like job:reminders.
import { openDueWaves } from "../lib/waves/job";
import { createJobClient, loadJobEnv, parseNowArg } from "./job-env";

async function main() {
  const env = loadJobEnv();
  const supabase = createJobClient(env);
  const opened = await openDueWaves(supabase, parseNowArg(process.argv.slice(2)));
  console.log(`opened ${opened} due wave(s)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
