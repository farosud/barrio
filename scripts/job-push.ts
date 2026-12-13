#!/usr/bin/env tsx
// `pnpm job:push` - ticket 024's local job: pushes each pending notice to
// the devices its member opted in on, at most once per notice per device
// (see lib/push/job.ts and the ticket 024 migrations). No hosted cron, no
// deploy config (AGENTS.md): run it by hand, or loop it yourself, e.g.
//   while true; do pnpm job:push; sleep 60; done
// `pnpm job:reminders` also runs this as its last step.
//
// Does nothing but log "web push disabled" unless WEB_PUSH_ENABLED=true
// and the VAPID keys are set (.env.local, written by `pnpm vapid:generate`).
// `--now=<ISO8601>` overrides the clock, like job:reminders.
import { sendPendingPushes } from "../lib/push/job";
import { createJobClient, loadJobEnv, parseNowArg, withWebPushEnv } from "./job-env";

async function main() {
  const env = withWebPushEnv(loadJobEnv());
  const supabase = createJobClient(env);
  await sendPendingPushes(supabase, { env, now: parseNowArg(process.argv.slice(2)) });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
