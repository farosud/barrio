#!/usr/bin/env tsx
// `pnpm vapid:generate` - ticket 024. Generates a VAPID key pair on this
// machine and writes it into .env.local, and nowhere else:
//   WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY, and
//   WEB_PUSH_SUBJECT if it is not set yet.
// It never prints the private key, never touches WEB_PUSH_ENABLED (push
// stays off until you set it to "true" yourself), refuses to replace
// existing keys unless --force (replacing them invalidates every stored
// subscription), and refuses to write at all unless git ignores .env.local.
// No account, no network: the keys are made locally by web-push.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { generateVAPIDKeys } from "web-push";
import { readWebPushEnv, upsertEnvValues } from "../lib/push/env-file";

const ENV_FILE = ".env.local";
const DEFAULT_SUBJECT = "mailto:dev@example.test";

function isGitIgnored(path: string): boolean {
  try {
    execFileSync("git", ["check-ignore", "--quiet", path], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function main() {
  const force = process.argv.slice(2).includes("--force");
  const envPath = resolve(process.cwd(), ENV_FILE);

  if (!isGitIgnored(ENV_FILE)) {
    throw new Error(`${ENV_FILE} is not ignored by git - refusing to write keys into a file that could be committed. Check .gitignore.`);
  }

  const current = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  const existing = readWebPushEnv(current);

  if ((existing.WEB_PUSH_VAPID_PUBLIC_KEY || existing.WEB_PUSH_VAPID_PRIVATE_KEY) && !force) {
    console.log(
      `${ENV_FILE} already has VAPID keys - left as they are. Run "pnpm vapid:generate --force" to replace them ` +
        "(every device that opted in will have to opt in again).",
    );
    return;
  }

  const keys = generateVAPIDKeys();
  const values: Record<string, string> = {
    WEB_PUSH_VAPID_PUBLIC_KEY: keys.publicKey,
    WEB_PUSH_VAPID_PRIVATE_KEY: keys.privateKey,
  };
  if (!existing.WEB_PUSH_SUBJECT) values.WEB_PUSH_SUBJECT = DEFAULT_SUBJECT;

  // 0600: the file holds a private key.
  writeFileSync(envPath, upsertEnvValues(current, values), { mode: 0o600 });

  console.log(`wrote WEB_PUSH_VAPID_PUBLIC_KEY and WEB_PUSH_VAPID_PRIVATE_KEY to ${ENV_FILE} (the private key is not shown).`);
  if (existing.WEB_PUSH_ENABLED !== "true") {
    console.log(`web push is still off: set WEB_PUSH_ENABLED=true in ${ENV_FILE} to turn it on, then restart "pnpm dev".`);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
