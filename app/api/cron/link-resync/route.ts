import { resyncImportedEvents } from "@/lib/events/resync-job";
import { runCronJob } from "@/lib/cron/handler";

// Re-reads the public page of upcoming imported plans and pulls in a changed start or end time (spec 3.6, every ~6 hours).
// GET, because that is what Vercel cron sends. Needs `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "link-resync", async (supabase) => ({ ...(await resyncImportedEvents(supabase)) }));
}
