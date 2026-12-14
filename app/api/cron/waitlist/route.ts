import { runWaitlistCron } from "@/lib/waitlist/job";
import { runCronJob } from "@/lib/cron/handler";

// Expires waitlist offers and "¿seguís yendo?" prompts past their 6h/4h
// windows (advancing the waitlist / demoting to "maybe" as needed) and
// sends any new offer or prompt that just became due (spec 3.6/3.9, ticket
// P0G-14). Idempotent, same as every other job here.
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "waitlist", async (supabase) => ({ ...(await runWaitlistCron(supabase)) }));
}
