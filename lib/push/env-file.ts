// Reading and writing the WEB_PUSH_* lines of .env.local (ticket 024).
// Pure string functions: scripts/generate-vapid-keys.ts and the job scripts
// do the file I/O. Node only (node:util) - never imported by app code.
//
// The job scripts are plain tsx scripts, so unlike `next dev` they do not
// load .env.local on their own. They read ONLY the WEB_PUSH_* names from
// it, which leaves how every other variable reaches them (the real
// environment, see docs/reminders.md) exactly as it was.
import { parseEnv } from "node:util";

export const WEB_PUSH_ENV_NAMES = [
  "WEB_PUSH_ENABLED",
  "WEB_PUSH_VAPID_PUBLIC_KEY",
  "WEB_PUSH_VAPID_PRIVATE_KEY",
  "WEB_PUSH_SUBJECT",
] as const;

type WebPushEnvName = (typeof WEB_PUSH_ENV_NAMES)[number];

/** The non-empty WEB_PUSH_* values found in a .env file's text. */
export function readWebPushEnv(fileText: string): Partial<Record<WebPushEnvName, string>> {
  const parsed = parseEnv(fileText);
  const result: Partial<Record<WebPushEnvName, string>> = {};
  for (const name of WEB_PUSH_ENV_NAMES) {
    const value = parsed[name];
    if (typeof value === "string" && value.trim()) result[name] = value.trim();
  }
  return result;
}

/** process.env wins over the file, the same precedence Next gives .env.local. */
export function mergeWebPushEnv(
  env: Partial<NodeJS.ProcessEnv>,
  fileText: string | null,
): Partial<NodeJS.ProcessEnv> {
  if (fileText === null) return env;
  const merged: Partial<NodeJS.ProcessEnv> = { ...env };
  for (const [name, value] of Object.entries(readWebPushEnv(fileText))) {
    if (!merged[name]) merged[name] = value;
  }
  return merged;
}

/**
 * Returns `fileText` with each given NAME=value set: an existing line for
 * that name is replaced in place, a new name is appended. Every other
 * line - comments, other variables, blank lines - is kept as it is.
 */
export function upsertEnvValues(fileText: string, values: Record<string, string>): string {
  const lines = fileText === "" ? [] : fileText.replace(/\n$/, "").split("\n");
  const remaining = new Map(Object.entries(values));

  const updated = lines.map((line) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (!match || !remaining.has(match[1])) return line;
    const next = `${match[1]}=${remaining.get(match[1])}`;
    remaining.delete(match[1]);
    return next;
  });

  for (const [name, value] of remaining) updated.push(`${name}=${value}`);
  return `${updated.join("\n")}\n`;
}
