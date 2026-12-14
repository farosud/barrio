import { sendWeeklyDigests } from "@/lib/digest/job";
import { runCronJob } from "@/lib/cron/handler";

// Scans every member and sends one combined in-app (and push) weekly
// digest (spec 3.10) to whoever's local time is currently Monday 09:00 -
// hourly, not once, since members are spread across time zones. GET,
// because that is what Vercel cron / the GitHub schedule send. Needs
// `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "digest", async (supabase) => ({ ...(await sendWeeklyDigests(supabase)) }));
}
