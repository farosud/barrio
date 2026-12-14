#!/usr/bin/env tsx
// `pnpm job:digest` - P0G-13's hourly weekly-digest scan (spec 3.10): one
// combined in-app (and push) notice per member whose local wall clock is
// currently Monday 09:00, deduped per ISO week (lib/digest/job.ts). No
// hosted cron, no deploy config (AGENTS.md): run it by hand, or loop it
// yourself, e.g.
//   while true; do pnpm job:digest; sleep 300; done
//
// Building each member's content runs under their own RLS - a short-lived
// JWT minted the same way lib/mcp/auth.ts does it for the MCP server -
// which reads NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY /
// SUPABASE_JWT_SECRET straight from process.env (what the real app reads
// at request time). A plain tsx script has no reason to have those under
// those names already, so they're bridged here from `supabase status -o
// env`'s own names - the same trick lib/mcp/mcp.integration.test.ts uses.
// `--now=<ISO8601>` overrides the clock, like job:reminders.
import { sendWeeklyDigests } from "../lib/digest/job";
import { createJobClient, loadJobEnv, parseNowArg } from "./job-env";

async function main() {
  const env = loadJobEnv();
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= env.SUPABASE_API_URL;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_JWT_SECRET ??= env.SUPABASE_JWT_SECRET;

  const supabase = createJobClient(env);
  const result = await sendWeeklyDigests(supabase, parseNowArg(process.argv.slice(2)));
  console.log(
    `digest: scanned ${result.scanned}, due ${result.due}, sent ${result.sent}, ` +
      `${result.skippedDisabled} turned off, ${result.skippedAlreadySent} already sent this week, ` +
      `${result.heldForQuietHours} held for quiet hours.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
