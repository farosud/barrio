import { markDueNoShows } from "@/lib/reliability/job";
import { runCronJob } from "@/lib/cron/handler";

// Writes the automatic no-show marks once check-in has closed (the no-show step of `pnpm job:reminders`).
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "no-shows", async (supabase) => ({ marked: await markDueNoShows(supabase) }));
}
