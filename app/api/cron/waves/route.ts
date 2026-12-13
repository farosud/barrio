import { openDueWaves } from "@/lib/waves/job";
import { runCronJob } from "@/lib/cron/handler";

// Opens scheduled waves whose open date has passed (same as `pnpm job:waves`).
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "waves", async (supabase) => ({ opened: await openDueWaves(supabase) }));
}
