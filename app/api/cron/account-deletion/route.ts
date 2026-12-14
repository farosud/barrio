import { hardDeleteDueAccounts } from "@/lib/account/hard-delete-job";
import { runCronJob } from "@/lib/cron/handler";

// Permanently removes any account whose 14-day deletion grace has passed
// (spec 3.1, P0G-11). GET, like every other scheduled job. Needs
// `Authorization: Bearer ${CRON_SECRET}`.
export const maxDuration = 60;

export function GET(request: Request): Promise<Response> {
  return runCronJob(request, "account-deletion", async (supabase) => ({ ...(await hardDeleteDueAccounts(supabase)) }));
}
