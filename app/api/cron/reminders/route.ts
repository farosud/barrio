import { enqueueDueReminders, sendPendingEmails } from "@/lib/notifications/job";
import { runCronJob } from "@/lib/cron/handler";

// Writes the due 24h/2h reminders and feedback requests, then the (off by default) email step (the first half of `pnpm job:reminders`).
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "reminders", async (supabase, req) => {
    const enqueued = await enqueueDueReminders(supabase);
    const emails = await sendPendingEmails(supabase, { origin: process.env.APP_BASE_URL || new URL(req.url).origin, env: process.env });
    return { enqueued, emails };
  });
}
