// Shared helpers for the Playwright suite (pnpm test:e2e) - hits the real
// local Supabase stack's Mailpit catcher the same way
// lib/auth/service.integration.test.ts does, since ticket 004's onboarding
// starts only after a member verifies their email.
import type { Browser, Page } from "@playwright/test";
import { Client as PgClient } from "pg";

const MAILPIT_URL = process.env.SUPABASE_MAILPIT_URL;

export function uniqueEmail(label: string): string {
  return `${label}+${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

export async function fetchVerificationCode(email: string): Promise<string> {
  if (!MAILPIT_URL) {
    throw new Error("Missing SUPABASE_MAILPIT_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=20`);
    const { messages } = (await res.json()) as { messages: { ID: string; To: { Address: string }[] }[] };
    const match = messages.find((m) => m.To.some((to) => to.Address === email));
    if (match) {
      const full = (await fetch(`${MAILPIT_URL}/api/v1/message/${match.ID}`).then((r) => r.json())) as {
        Text: string;
      };
      const code = full.Text.match(/(\d{6})/)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No verification email found for ${email}`);
}

/**
 * Ticket 007: the approval queue needs an organizer/admin, and every path
 * a browser can take (sign-up, invite redemption) only ever creates a
 * plain member - same as ticket 005's change_member_role, which itself
 * requires an existing organizer/admin to call it. Rather than seed a
 * reviewer with a known password (the seed's dummy accounts have none -
 * see supabase/seed.sql), this connects directly to the local Postgres
 * instance (SUPABASE_DB_URL, same approach as
 * lib/invites/service.integration.test.ts) to promote a just-created test
 * member straight to organizer for Faro, bypassing RLS entirely - this is
 * test setup, not something the app itself ever does.
 */
export async function promoteToOrganizer(email: string, communitySlug: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.memberships m
         set role = 'organizer'
         from auth.users u, public.communities c
        where m.user_id = u.id and m.community_id = c.id
          and u.email = $1 and c.slug = $2`,
      [email, communitySlug],
    );
  } finally {
    await client.end();
  }
}

/**
 * P0 gap (community export): the export route and the ajustes section are
 * admin-only, organizers excluded - same reasoning as promoteToOrganizer
 * above (every browser sign-up/invite path only ever creates a plain
 * member), one step further since this needs admin specifically.
 */
export async function promoteToAdmin(email: string, communitySlug: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.memberships m
         set role = 'admin'
         from auth.users u, public.communities c
        where m.user_id = u.id and m.community_id = c.id
          and u.email = $1 and c.slug = $2`,
      [email, communitySlug],
    );
  } finally {
    await client.end();
  }
}

/**
 * Ticket 009: feedback only opens once a plan has ended, and the propose
 * form only ever accepts a future date/time (lib/events/validation.ts) -
 * there is no way to create an already-ended plan through the UI. Same
 * approach as promoteToOrganizer: a direct Postgres connection moves a
 * just-created event's start_at/end_at into the past, test setup only.
 */
export async function backdateEvent(eventId: string, hoursAgo: number): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.events
          set start_at = now() - (($2 + 1) * interval '1 hour'),
              end_at = now() - ($2 * interval '1 hour')
        where id = $1`,
      [eventId, hoursAgo],
    );
  } finally {
    await client.end();
  }
}

// FARO-DEMO-VALID is the seed's always-valid invite code (supabase/seed.sql) -
// unlimited uses, no expiry, safe to redeem repeatedly from e2e tests.
export async function joinFaroAndVerify(page: Page, label: string): Promise<string> {
  return signUpWithInviteCode(page, label, "FARO-DEMO-VALID");
}

/**
 * P0 gap (invite limits, spec 3.5): the same sign-up -> Mailpit code ->
 * verify flow as joinFaroAndVerify, but for any invite code - used to join
 * a community other than Faro (e2e/invite-limits.spec.ts joins a fresh
 * community through a member's own link, not the seed's unlimited Faro
 * one). Does not wait past /onboarding, so it works whether the invite
 * joined the member or was refused (a capped link redirects to
 * /onboarding?error=invite_capped instead - see lib/auth/service.ts).
 */
export async function signUpWithInviteCode(page: Page, label: string, inviteCode: string): Promise<string> {
  const email = uniqueEmail(label);

  await page.goto(`/sign-up?invite=${encodeURIComponent(inviteCode)}`);
  await page.getByLabel("email").fill(email);
  await page.getByLabel("contraseña").fill("testpassword123");
  await page.getByRole("checkbox", { name: "confirmo que tengo 18 años o más." }).check();
  await page.getByLabel(/leí y acepto el código de conducta/).check();
  await page.getByRole("button", { name: "crear cuenta" }).click();

  await page.waitForURL(/\/verify/);
  const code = await fetchVerificationCode(email);
  await page.getByLabel("código de 6 dígitos").fill(code);
  await page.getByRole("button", { name: "confirmar" }).click();

  await page.waitForURL(/\/onboarding/);
  return email;
}

/**
 * P0G-11: walks a freshly-verified member through every onboarding screen
 * with the fastest valid input (skipping every optional chip/text screen
 * along the way), landing on the member's feed. For specs that need a
 * fully onboarded member but aren't testing onboarding itself -
 * e2e/onboarding.spec.ts exercises each screen's own fields directly
 * instead of calling this.
 */
export async function completeOnboarding(page: Page, label: string): Promise<string> {
  const email = await joinFaroAndVerify(page, label);

  await page.waitForURL(/\/onboarding\/name/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/status/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/interests/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/goals/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/format/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/city/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/availability/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/socials/);
  await page.getByRole("button", { name: "saltar por ahora" }).click();

  await page.waitForURL(/\/onboarding\/agent/);
  await page.getByRole("button", { name: "seguir sin pegar" }).click();

  await page.waitForURL(/\/onboarding\/organize/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/review/);
  await page.getByRole("button", { name: "dale, seguir" }).click();

  await page.waitForURL(/\/onboarding\/picks/);
  await page.getByRole("button", { name: "listo" }).click();

  await page.waitForURL(/\/c\/faro$/);
  return email;
}

/**
 * Ticket 016: simulates a member who joined before the sign-up conduct
 * checkbox existed (every seeded dummy account, really) - there is no way
 * to reach that state through the browser once the checkbox is required,
 * so this clears a just-signed-up member's own acceptance directly, same
 * direct-Postgres approach as promoteToOrganizer/backdateEvent.
 */
export async function clearConductAcceptance(email: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.users set conduct_accepted_at = null, conduct_version = null
         from auth.users au
        where public.users.id = au.id and au.email = $1`,
      [email],
    );
    await client.query(
      `update public.memberships m
          set conduct_accepted_at = null
         from auth.users au
        where m.user_id = au.id and au.email = $1`,
      [email],
    );
  } finally {
    await client.end();
  }
}

/** P0 gap (spec 3.1): simulates a Google sign-in, which never ticks the sign-up age checkbox. */
export async function clearAgeConfirmation(email: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.users set is_adult_confirmed = false
         from auth.users au
        where public.users.id = au.id and au.email = $1`,
      [email],
    );
  } finally {
    await client.end();
  }
}

/**
 * Ticket 020: check-in's window opens 2h before an event starts, but the
 * propose form only ever accepts a future date/time (same constraint
 * backdateEvent works around for ticket 009) - this moves a freshly
 * published event's start_at to 30 minutes ago (no end_at, so the window
 * stays open for hours) so the check-in e2e spec can exercise an actually
 * open window without waiting for real time to pass.
 */
export async function openCheckinWindow(eventId: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(`update public.events set start_at = now() - interval '30 minutes', end_at = null where id = $1`, [eventId]);
  } finally {
    await client.end();
  }
}

/** Ticket 020: sets a member's display name directly, since joinFaroAndVerify stops right after verification (before onboarding would ever set one) and the check-in guest list needs a real name to locate a row by. */
export async function setDisplayName(email: string, displayName: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.profiles set display_name = $1
         from auth.users u
        where profiles.user_id = u.id and u.email = $2`,
      [displayName, email],
    );
  } finally {
    await client.end();
  }
}

/** Ticket 010: the unsubscribe-link e2e spec needs the signed-up member's own id to build a token for them - same direct-Postgres approach as promoteToOrganizer. */
export async function getUserIdByEmail(email: string): Promise<string> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(`select id from auth.users where email = $1`, [email]);
    return rows[0].id;
  } finally {
    await client.end();
  }
}

/**
 * A published plan hosted by a different, freshly signed-up member (inserted
 * directly, like createPublishedGoingEvent) - for specs where the member under
 * test needs to RSVP to a plan that is not their own: hosts no longer RSVP to
 * their own plans (they get a host summary instead). Returns the event id.
 */
export async function createPlanByAnotherMember(browser: Browser, communitySlug: string, title: string): Promise<string> {
  const context = await browser.newContext();
  try {
    const hostPage = await context.newPage();
    const hostEmail = await joinFaroAndVerify(hostPage, "other-host");
    return await createPublishedGoingEvent(hostEmail, communitySlug, title);
  } finally {
    await context.close();
  }
}

/**
 * Ticket 010: the ICS/calendar-feed e2e spec needs a published event the
 * signed-up member is "going" to, and the propose+approve UI flow is
 * already covered by e2e/propose.spec.ts and queue.spec.ts - same direct
 * Postgres approach as promoteToOrganizer/backdateEvent (test setup only).
 */
export async function createPublishedGoingEvent(email: string, communitySlug: string, title: string): Promise<string> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `select u.id as user_id, c.id as community_id
         from auth.users u, public.communities c
        where u.email = $1 and c.slug = $2`,
      [email, communitySlug],
    );
    const { user_id: userId, community_id: communityId } = rows[0];

    const eventResult = await client.query(
      `insert into public.events (community_id, host_id, type, title, start_at, max_people, status)
       values ($1, $2, 'casual_meetup', $3, now() + interval '2 days', 10, 'published')
       returning id`,
      [communityId, userId, title],
    );
    const eventId = eventResult.rows[0].id;

    await client.query(`insert into public.rsvps (event_id, user_id, status) values ($1, $2, 'going')`, [eventId, userId]);

    return eventId;
  } finally {
    await client.end();
  }
}

/**
 * Ticket 021: the inbox e2e spec needs specific notices in a member's
 * inbox (a changed plan, a reminder, a notice whose plan no longer exists).
 * The app has no client path that writes one - only the security definer
 * producers do, and each already has its own tests - so this inserts the
 * row directly, same direct-Postgres approach as promoteToOrganizer (test
 * setup only). Returns the new notice's id.
 */
export async function insertNotice(email: string, type: string, payload: Record<string, unknown>): Promise<string> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `insert into public.notifications (user_id, type, payload)
       select u.id, $2, $3::jsonb from auth.users u where u.email = $1
       returning id`,
      [email, type, JSON.stringify(payload)],
    );
    return rows[0].id;
  } finally {
    await client.end();
  }
}


/**
 * Ticket 019: the join-request e2e spec needs communities in each access
 * mode with a known admin. Creating them through the 5-step wizard is
 * already covered by e2e/create-community.spec.ts, so this inserts one
 * directly (same direct-Postgres approach as promoteToOrganizer; test setup
 * only) and makes the given just-verified member its admin.
 */
export async function createCommunityDirect(
  adminEmail: string,
  slug: string,
  name: string,
  accessMode: "public" | "request" | "invite_only",
  rules: string,
): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `insert into public.communities (slug, name, access_mode, rules, created_by)
       select $1, $2, $3::public.community_access_mode, $4, u.id from auth.users u where u.email = $5
       returning id, created_by`,
      [slug, name, accessMode, rules, adminEmail],
    );
    await client.query(
      `insert into public.memberships (community_id, user_id, role, conduct_accepted_at)
       values ($1, $2, 'admin', (select conduct_accepted_at from public.users where id = $2))`,
      [rows[0].id, rows[0].created_by],
    );
  } finally {
    await client.end();
  }
}

/**
 * P0 gap (invite limits, spec 3.5): an invite link created by `creatorEmail`
 * for `communitySlug`, with a fixed, known `code` - so the e2e spec can hand
 * that code to signUpWithInviteCode() without going through the invites
 * page UI (already covered separately). Same direct-Postgres approach as
 * createCommunityDirect.
 */
export async function createDirectInvite(creatorEmail: string, communitySlug: string, code: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `insert into public.invites (community_id, created_by, code)
       select c.id, u.id, $3
         from public.communities c, auth.users u
        where c.slug = $1 and u.email = $2`,
      [communitySlug, creatorEmail, code],
    );
  } finally {
    await client.end();
  }
}

/**
 * P0 gap (invite limits, spec 3.5): fills an inviter's monthly quota
 * without actually running `count` real sign-ups through the browser -
 * inserts `count` extra memberships this calendar month, each attributed
 * to `inviteCode` (so they count toward that invite's own creator, same as
 * a real join would), one freshly-created dummy user per row. Test setup
 * only - same direct-Postgres approach as backdateEvent/openCheckinWindow;
 * the counting and cap-enforcement logic itself is covered end to end by
 * supabase/tests/invite_limits_test.sql.
 */
export async function seedMonthlyInviteJoins(communitySlug: string, inviteCode: string, count: number): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `insert into public.memberships (community_id, user_id, role, joined_via_invite_id)
       select c.id, test_helpers.create_user('seed-invite-join-' || gs), 'member', i.id
         from public.communities c
         join public.invites i on i.community_id = c.id and i.code = $2
         cross join generate_series(1, $3) as gs
        where c.slug = $1`,
      [communitySlug, inviteCode, count],
    );
  } finally {
    await client.end();
  }
}

/**
 * Ticket 024: the push e2e spec checks what the opt-in button actually
 * stored. A member can only read their own subscriptions through the app,
 * and the page never prints an endpoint, so this reads the table directly -
 * same direct-Postgres approach as getUserIdByEmail (test verification
 * only). Returns the member's stored endpoints, sorted.
 */
export async function getPushSubscriptionEndpoints(email: string): Promise<string[]> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `select s.endpoint
         from public.push_subscriptions s
         join auth.users u on u.id = s.user_id
        where u.email = $1
        order by s.endpoint`,
      [email],
    );
    return rows.map((row) => row.endpoint as string);
  } finally {
    await client.end();
  }
}

/** Ticket 024: the member's stored push switch for one preference type - null when there is no row yet (which means on). */
export async function getPushPreference(email: string, type: string): Promise<boolean | null> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `select p.push_enabled
         from public.notification_preferences p
         join auth.users u on u.id = p.user_id
        where u.email = $1 and p.type = $2`,
      [email, type],
    );
    return rows.length > 0 ? (rows[0].push_enabled as boolean) : null;
  } finally {
    await client.end();
  }
}

/**
 * Ticket 023: files a report about a person straight in Postgres (the UI
 * path is covered by safety.spec.ts) so the panel spec can start from a
 * known open report. Test setup only; the reports trigger fills community_id.
 */
export async function insertUserReport(reporterEmail: string, targetEmail: string, communitySlug: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `insert into public.reports (reporter_id, target_type, target_id, community_id, reason, details)
       select r.id, 'user', t.id, c.id, 'harassment', 'reporte e2e del panel'
         from auth.users r, auth.users t, public.communities c
        where r.email = $1 and t.email = $2 and c.slug = $3`,
      [reporterEmail, targetEmail, communitySlug],
    );
  } finally {
    await client.end();
  }
}

/**
 * Ticket p0g-12: there is no browser path to becoming platform staff on
 * purpose (staff are granted by direct SQL, see the ticket file) - this is
 * the e2e equivalent of that SQL snippet, same direct-Postgres approach as
 * promoteToOrganizer.
 */
export async function addPlatformStaff(email: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `insert into public.platform_staff (user_id)
       select id from auth.users where email = $1
       on conflict (user_id) do nothing`,
      [email],
    );
  } finally {
    await client.end();
  }
}

/**
 * Ticket P0G-14: waiting a real 6 hours for a waitlist offer to expire
 * isn't practical in e2e - same direct-Postgres approach as backdateEvent.
 * Moves every still-pending offer for the plan 7h into the past (both
 * offered_at and expires_at), so the next page view's on-demand sync
 * resolves it as expired and moves to the next waitlisted member.
 */
export async function expireWaitlistOffer(eventId: string): Promise<void> {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    await client.query(
      `update public.waitlist_offers
          set offered_at = offered_at - interval '7 hours',
              expires_at = expires_at - interval '7 hours'
        where event_id = $1 and status = 'pending'`,
      [eventId],
    );
  } finally {
    await client.end();
  }
}
