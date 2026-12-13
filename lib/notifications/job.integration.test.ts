import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enqueueDueReminders, sendPendingEmails } from "./job";

// Hits the real local Supabase stack (pnpm db:start): Postgres directly
// (service role bypasses RLS, same as the real `pnpm job:reminders`) and
// Mailpit's API to prove an email actually arrived when
// EMAIL_TO_LOCAL_MAILPIT=true. Run through `pnpm test:db`
// (scripts/test-integration.mjs), never through `vitest` directly.
const SUPABASE_URL = process.env.SUPABASE_API_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MAILPIT_URL = process.env.SUPABASE_MAILPIT_URL;
const DB_URL = process.env.SUPABASE_DB_URL;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !MAILPIT_URL || !DB_URL) {
  throw new Error("Missing SUPABASE_* env vars - run via `pnpm test:db`, not vitest directly.");
}

async function fetchMailpitMessagesTo(email: string): Promise<{ ID: string }[]> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=50`);
    const { messages } = (await res.json()) as { messages: { ID: string; To: { Address: string }[] }[] };
    const matches = messages.filter((m) => m.To.some((to) => to.Address === email));
    if (matches.length > 0) return matches;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return [];
}

describe("reminders job integration (local Supabase stack)", () => {
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const pgClient = new PgClient({ connectionString: DB_URL });
  const label = `jobit${Date.now()}`;
  const email = `${label}@example.test`;

  let communityId: string;
  let userId: string;
  let eventId: string;

  beforeAll(async () => {
    await pgClient.connect();

    const community = await pgClient.query(
      `insert into public.communities (slug, name) values ($1, $1) returning id`,
      [`${label}-faro`],
    );
    communityId = community.rows[0].id;

    const user = await pgClient.query(`select test_helpers.create_user($1) as id`, [label]);
    userId = user.rows[0].id;
    await pgClient.query(`update auth.users set email = $2 where id = $1`, [userId, email]);
    await pgClient.query(`update public.users set email_verified_at = now() where id = $1`, [userId]);
    await pgClient.query(
      `insert into public.memberships (community_id, user_id, role) values ($1, $2, 'member')`,
      [communityId, userId],
    );

    const event = await pgClient.query(
      `insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
       values ($1, $2, 'casual_meetup', 'plan de integracion', now() + interval '90 minutes', 10, 'published')
       returning id`,
      [communityId, userId],
    );
    eventId = event.rows[0].id;

    await pgClient.query(`insert into public.rsvps (event_id, user_id, status) values ($1, $2, 'going')`, [eventId, userId]);
  });

  afterAll(async () => {
    await pgClient.end();
  });

  it("enqueues due reminders and is idempotent end to end", async () => {
    const first = await enqueueDueReminders(supabase, new Date());
    const reminder2h = first.find((r) => r.kind === "reminder_2h");
    expect(reminder2h?.insertedCount).toBeGreaterThanOrEqual(1);

    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("type", "reminder_2h");
    expect(count).toBe(1);

    const second = await enqueueDueReminders(supabase, new Date());
    expect(second.reduce((sum, r) => sum + r.insertedCount, 0)).toBe(0);
  });

  it("delivers an email through the local Mailpit catcher when EMAIL_TO_LOCAL_MAILPIT=true, with a working unsubscribe link", async () => {
    const result = await sendPendingEmails(supabase, {
      origin: "http://127.0.0.1:3100",
      env: { ...process.env, EMAIL_TO_LOCAL_MAILPIT: "true" },
    });
    expect(result.skippedDisabled).toBe(false);
    expect(result.sent).toBeGreaterThanOrEqual(1);

    const messages = await fetchMailpitMessagesTo(email);
    expect(messages.length).toBeGreaterThanOrEqual(1);

    const full = (await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`).then((r) => r.json())) as { Text: string };
    expect(full.Text).toContain("/unsubscribe?");

    const { data: emailedRows } = await supabase.from("notifications").select("emailed_at").eq("user_id", userId);
    expect((emailedRows ?? []).every((row) => row.emailed_at !== null)).toBe(true);
  });

  it("skips sending (but still marks emailed_at) when EMAIL_TO_LOCAL_MAILPIT is not enabled", async () => {
    await supabase.from("notifications").delete().eq("user_id", userId);
    await enqueueDueReminders(supabase, new Date());

    const result = await sendPendingEmails(supabase, { origin: "http://127.0.0.1:3100", env: { ...process.env, EMAIL_TO_LOCAL_MAILPIT: "false" } });
    expect(result.skippedDisabled).toBe(true);
    expect(result.sent).toBe(0);

    const { data: rows } = await supabase.from("notifications").select("emailed_at").eq("user_id", userId);
    expect((rows ?? []).length).toBeGreaterThan(0);
    expect((rows ?? []).every((row) => row.emailed_at !== null)).toBe(true);
  });
});
