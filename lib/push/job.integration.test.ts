import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { runPushJob, sendPendingPushes } from "./job";
import { createSupabasePushStore } from "./store";
import { createFakePushSender, type FakeSend } from "./testing";

// Ticket 024. Hits the real local Supabase stack (pnpm db:start) with the
// service role, like the real `pnpm job:push` - but ALWAYS with the fake
// sender (lib/push/testing.ts): nothing here can reach a push service, and
// every endpoint is on the reserved .invalid domain anyway. Run through
// `pnpm test:db` (scripts/test-integration.mjs), never `vitest` directly.
const SUPABASE_URL = process.env.SUPABASE_API_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DB_URL = process.env.SUPABASE_DB_URL;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !DB_URL) {
  throw new Error("Missing SUPABASE_* env vars - run via `pnpm test:db`, not vitest directly.");
}

describe("push job integration (local Supabase stack, fake sender)", () => {
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const pgClient = new PgClient({ connectionString: DB_URL });
  const label = `pushit${Date.now()}`;
  const phoneEndpoint = `https://push.invalid/${label}-phone`;
  const laptopEndpoint = `https://push.invalid/${label}-laptop`;

  let userId: string;
  let eventId: string;
  let changedNoticeId: string;
  let reminderNoticeId: string;

  /** Only this test's sends: other suites may leave their own rows in the same database. */
  const ours = (sends: FakeSend[]) => sends.filter((send) => send.target.endpoint.includes(label));

  beforeAll(async () => {
    await pgClient.connect();

    const community = await pgClient.query(`insert into public.communities (slug, name) values ($1, $1) returning id`, [
      `${label}-faro`,
    ]);
    const communityId = community.rows[0].id;

    const user = await pgClient.query(`select test_helpers.create_user($1) as id`, [label]);
    userId = user.rows[0].id;
    await pgClient.query(`insert into public.memberships (community_id, user_id, role) values ($1, $2, 'member')`, [communityId, userId]);

    const event = await pgClient.query(
      `insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
       values ($1, $2, 'casual_meetup', 'plan de push', now() + interval '2 days', 10, 'published')
       returning id`,
      [communityId, userId],
    );
    eventId = event.rows[0].id;
    await pgClient.query(`insert into public.rsvps (event_id, user_id, status) values ($1, $2, 'going')`, [eventId, userId]);

    await pgClient.query(
      `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, 'phone-p256dh', 'phone-auth'), ($1, $3, 'laptop-p256dh', 'laptop-auth')`,
      [userId, phoneEndpoint, laptopEndpoint],
    );

    const changed = await pgClient.query(
      `insert into public.notifications (user_id, type, payload, created_at)
       values ($1, 'event_changed', $2::jsonb, now() - interval '2 minutes') returning id`,
      [userId, JSON.stringify({ event_id: eventId, title: "plan de push" })],
    );
    changedNoticeId = changed.rows[0].id;

    const reminder = await pgClient.query(
      `insert into public.notifications (user_id, type, payload, created_at)
       values ($1, 'reminder_24h', $2::jsonb, now() - interval '1 minute') returning id`,
      [userId, JSON.stringify({ event_id: eventId })],
    );
    reminderNoticeId = reminder.rows[0].id;
  });

  afterAll(async () => {
    // Leave no subscription behind for whatever runs against this stack next.
    await pgClient.query(`delete from public.push_subscriptions where user_id = $1`, [userId]);
    await pgClient.end();
  });

  it("does nothing when push is disabled: no claim, no ledger row", async () => {
    const log = vi.fn();
    const result = await sendPendingPushes(supabase, { env: {}, log });

    expect(result.enabled).toBe(false);
    expect(log).toHaveBeenCalledWith("web push disabled");
    const { rows } = await pgClient.query(
      `select count(*)::int as count from public.notification_push_deliveries where notification_id = any($1::uuid[])`,
      [[changedNoticeId, reminderNoticeId]],
    );
    expect(rows[0].count).toBe(0);
  });

  it("running the job twice sends each notice once per subscription", async () => {
    const store = createSupabasePushStore(supabase);
    const { sender, sends } = createFakePushSender();

    await runPushJob({ store, sender });
    const afterFirst = ours(sends).length;
    await runPushJob({ store, sender });

    expect(afterFirst).toBe(4);
    expect(ours(sends)).toHaveLength(4);
    expect(new Set(ours(sends).map((send) => `${send.payload.tag}|${send.target.endpoint}`))).toEqual(
      new Set([
        `${changedNoticeId}|${phoneEndpoint}`,
        `${changedNoticeId}|${laptopEndpoint}`,
        `${reminderNoticeId}|${phoneEndpoint}`,
        `${reminderNoticeId}|${laptopEndpoint}`,
      ]),
    );

    const changed = ours(sends).find((send) => send.payload.tag === changedNoticeId);
    expect(changed?.payload).toMatchObject({
      title: "barrio",
      body: '"plan de push" cambió',
      url: `/c/${label}-faro/events/${eventId}`,
    });

    const { rows } = await pgClient.query(
      `select status, count(*)::int as count from public.notification_push_deliveries
        where notification_id = any($1::uuid[]) group by status`,
      [[changedNoticeId, reminderNoticeId]],
    );
    expect(rows).toEqual([{ status: "sent", count: 4 }]);
  });

  it("two runs at the same time still send a new notice once per subscription", async () => {
    const fresh = await pgClient.query(
      `insert into public.notifications (user_id, type, payload) values ($1, 'rsvp_confirmation', $2::jsonb) returning id`,
      [userId, JSON.stringify({ event_id: eventId })],
    );
    const freshId = fresh.rows[0].id as string;
    const { sender, sends } = createFakePushSender();

    await Promise.all([
      runPushJob({ store: createSupabasePushStore(supabase), sender }),
      runPushJob({ store: createSupabasePushStore(supabase), sender }),
      runPushJob({ store: createSupabasePushStore(supabase), sender }),
    ]);

    const forFresh = ours(sends).filter((send) => send.payload.tag === freshId);
    expect(forFresh.map((send) => send.target.endpoint).sort()).toEqual([laptopEndpoint, phoneEndpoint].sort());
  });

  it("a 429 is left for a later run, which sends it once", async () => {
    const later = await pgClient.query(
      `insert into public.notifications (user_id, type, payload) values ($1, 'feedback_request', $2::jsonb) returning id`,
      [userId, JSON.stringify({ event_id: eventId })],
    );
    const laterId = later.rows[0].id as string;
    const store = createSupabasePushStore(supabase);

    const busy = createFakePushSender(() => ({ kind: "retry", statusCode: 429 }));
    const first = await runPushJob({ store, sender: busy.sender });
    expect(first.retryLater).toBeGreaterThanOrEqual(2);

    const { sender, sends } = createFakePushSender();
    await runPushJob({ store, sender });
    await runPushJob({ store, sender });

    expect(ours(sends).filter((send) => send.payload.tag === laterId)).toHaveLength(2);
    const { rows } = await pgClient.query(
      `select status, attempts from public.notification_push_deliveries where notification_id = $1 order by subscription_id`,
      [laterId],
    );
    expect(rows).toEqual([
      { status: "sent", attempts: 2 },
      { status: "sent", attempts: 2 },
    ]);
  });

  it("a 410 deletes that subscription and leaves the other device alone", async () => {
    const last = await pgClient.query(
      `insert into public.notifications (user_id, type, payload) values ($1, 'event_changed', $2::jsonb) returning id`,
      [userId, JSON.stringify({ event_id: eventId, title: "plan de push" })],
    );
    const lastId = last.rows[0].id as string;
    const { sender, sends } = createFakePushSender(({ target }) =>
      target.endpoint === phoneEndpoint ? { kind: "gone", statusCode: 410 } : { kind: "sent" },
    );

    const result = await runPushJob({ store: createSupabasePushStore(supabase), sender });

    expect(result.removedSubscriptions).toBeGreaterThanOrEqual(1);
    const { rows } = await pgClient.query(`select endpoint from public.push_subscriptions where user_id = $1`, [userId]);
    expect(rows).toEqual([{ endpoint: laptopEndpoint }]);
    expect(ours(sends).filter((send) => send.payload.tag === lastId && send.target.endpoint === laptopEndpoint)).toHaveLength(1);
  });
});
