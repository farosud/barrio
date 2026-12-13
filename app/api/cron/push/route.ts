import { sendPendingPushes } from "@/lib/push/job";
import { runCronJob } from "@/lib/cron/handler";

// Pushes pending notices to opted-in devices, at most once each (same as `pnpm job:push`). Does nothing while WEB_PUSH_ENABLED is not "true".
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "push", async (supabase) => ({ ...(await sendPendingPushes(supabase, { env: process.env, log: () => undefined })) }));
}
