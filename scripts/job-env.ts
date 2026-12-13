// Shared by the local job scripts (job-reminders.ts, job-push.ts): where
// the running stack's URL/service-role key come from, and the --now flag.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mergeWebPushEnv } from "../lib/push/env-file";

function readStatusEnv(): Record<string, string> {
  const output = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], { encoding: "utf8" });
  const env: Record<string, string> = {};
  for (const line of output.split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)="(.*)"$/);
    if (match) env[`SUPABASE_${match[1]}`] = match[2];
  }
  return env;
}

export function parseNowArg(argv: string[]): Date {
  const arg = argv.find((a) => a.startsWith("--now="));
  return arg ? new Date(arg.slice("--now=".length)) : new Date();
}

/**
 * process.env, plus the stack's own values from `supabase status -o env`
 * unless SUPABASE_API_URL/SUPABASE_SERVICE_ROLE_KEY are already set (lets
 * the integration suite point a job at a known stack without shelling out
 * to the CLI again).
 */
export function loadJobEnv(): Partial<NodeJS.ProcessEnv> {
  const statusEnv = process.env.SUPABASE_API_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? {} : readStatusEnv();
  return { ...process.env, ...statusEnv };
}

/**
 * Ticket 024: the same env plus the WEB_PUSH_* names from .env.local -
 * where `pnpm vapid:generate` writes the keys, and which a plain tsx
 * script (unlike `next dev`) does not load by itself. Only those names are
 * read from the file, and the real environment wins.
 */
export function withWebPushEnv(env: Partial<NodeJS.ProcessEnv>): Partial<NodeJS.ProcessEnv> {
  const envPath = resolve(process.cwd(), ".env.local");
  return mergeWebPushEnv(env, existsSync(envPath) ? readFileSync(envPath, "utf8") : null);
}

/** A service-role client for the local stack - background jobs only, never a member's request. */
export function createJobClient(env: Partial<NodeJS.ProcessEnv>): SupabaseClient {
  const url = env.SUPABASE_API_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Missing SUPABASE_API_URL / SUPABASE_SERVICE_ROLE_KEY - run `pnpm db:start` first.");
  }
  return createClient(url, serviceRoleKey);
}
