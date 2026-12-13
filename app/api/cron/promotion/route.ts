import { promoteTrustedHosts } from "@/lib/promotion/job";
import { runCronJob } from "@/lib/cron/handler";

// Promotes members who meet the trusted-host rules in communities on automatic promotion (the promotion step of `pnpm job:reminders`).
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "promotion", async (supabase) => ({ promoted: await promoteTrustedHosts(supabase) }));
}
