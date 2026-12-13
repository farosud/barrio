// The body every app/api/cron/<job>/route.ts shares: check the bearer
// secret, build a service-role client, run the job, answer with JSON.
//
// The jobs themselves are the same functions the `pnpm job:*` scripts call
// (lib/waves/job.ts, lib/notifications/job.ts, ...), and every one of them
// is idempotent, so a retried, overlapping or doubled call (Vercel cron and
// the GitHub schedule can both reach the same job) writes nothing twice.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAuthorizedCronRequest } from "./auth";
import { createCronClient } from "./client";

export type CronJob = (supabase: SupabaseClient, request: Request) => Promise<Record<string, unknown>>;

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export async function runCronJob(request: Request, name: string, job: CronJob): Promise<Response> {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"))) {
    return json(401, { error: "unauthorized" });
  }

  const startedAt = new Date();
  try {
    const result = await job(createCronClient(), request);
    return json(200, { job: name, ok: true, ranAt: startedAt.toISOString(), result });
  } catch (error) {
    console.error(`cron job ${name} failed`, error);
    return json(500, { job: name, ok: false, ranAt: startedAt.toISOString(), error: error instanceof Error ? error.message : "job failed" });
  }
}
