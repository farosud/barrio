import { createClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeEmailVerification } from "./service";

// Hits the real local Supabase stack (pnpm db:start) over HTTP: Auth API,
// Postgres (via RLS/RPC) and Mailpit. Run through `pnpm test:db`
// (scripts/test-integration.mjs), never through `pnpm test`.
const SUPABASE_URL = process.env.SUPABASE_API_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const MAILPIT_URL = process.env.SUPABASE_MAILPIT_URL;
const DB_URL = process.env.SUPABASE_DB_URL;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !MAILPIT_URL || !DB_URL) {
  throw new Error("Missing SUPABASE_* env vars - run via `pnpm test:db`, not vitest directly.");
}

function uniqueEmail(label: string): string {
  return `${label}+${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

async function fetchVerificationCode(email: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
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

async function createVerifiedTestFixture(
  psql: (sql: string) => Promise<void>,
  options: { communitySlug: string; inviteCode: string; expired?: boolean },
): Promise<void> {
  const expiry = options.expired ? "now() - interval '1 hour'" : "now() + interval '1 day'";
  await psql(`
    do $$
    declare
      inviter_id uuid;
      community_id uuid;
    begin
      insert into public.communities (slug, name) values ('${options.communitySlug}', '${options.communitySlug}')
        on conflict (slug) do nothing;
      select id into community_id from public.communities where slug = '${options.communitySlug}';

      select test_helpers.create_user('inviter') into inviter_id;
      insert into public.memberships (community_id, user_id, role) values (community_id, inviter_id, 'organizer');
      insert into public.invites (community_id, created_by, code, expires_at)
        values (community_id, inviter_id, '${options.inviteCode}', ${expiry});
    end $$;
  `);
}

describe("auth integration (local Supabase stack)", () => {
  const pgClient = new PgClient({ connectionString: DB_URL });
  const runPsql = async (sql: string) => {
    await pgClient.query(sql);
  };

  beforeAll(async () => {
    await pgClient.connect();
  });

  afterAll(async () => {
    await pgClient.end();
  });

  it("sign-up grants an immediate session and starts unverified", async () => {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const email = uniqueEmail("signup");
    const { data, error } = await supabase.auth.signUp({
      email,
      password: "testpassword123",
      options: { data: { is_adult_confirmed: true } },
    });

    expect(error).toBeNull();
    expect(data.session).not.toBeNull();

    const { data: userRow } = await supabase.from("users").select("email_verified_at").single();
    expect(userRow?.email_verified_at).toBeNull();
  });

  it("the 6-digit code from Mailpit verifies the email and sets email_verified_at", async () => {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const email = uniqueEmail("verify");

    await supabase.auth.signUp({ email, password: "testpassword123" });
    await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });

    const code = await fetchVerificationCode(email);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    expect(verifyError).toBeNull();

    const result = await completeEmailVerification(supabase, null);
    expect(result.invite).toEqual({ attempted: false });

    const { data: userRow } = await supabase
      .from("users")
      .select("email_verified_at")
      .eq("id", result.userId)
      .single();
    expect(userRow?.email_verified_at).not.toBeNull();
  });

  it("an incorrect code is rejected", async () => {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const email = uniqueEmail("wrongcode");

    await supabase.auth.signUp({ email, password: "testpassword123" });
    await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    await fetchVerificationCode(email); // wait for the real email so the OTP row exists

    const { error } = await supabase.auth.verifyOtp({ email, token: "000000", type: "email" });
    expect(error).not.toBeNull();
  });

  it("wrong password and a non-existent account get the identical neutral error", async () => {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const email = uniqueEmail("wrongpw");
    await supabase.auth.signUp({ email, password: "testpassword123" });

    const { error: wrongPasswordError } = await supabase.auth.signInWithPassword({
      email,
      password: "notthepassword",
    });
    const { error: noSuchAccountError } = await supabase.auth.signInWithPassword({
      email: uniqueEmail("doesnotexist"),
      password: "whatever123",
    });

    expect(wrongPasswordError?.message).toBe(noSuchAccountError?.message);
  });

  it("a valid invite code redeemed through completeEmailVerification joins the community", async () => {
    const inviteCode = `ITC${Date.now()}`;
    await createVerifiedTestFixture(runPsql, { communitySlug: "faro-it", inviteCode });

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const email = uniqueEmail("invitejoin");
    await supabase.auth.signUp({ email, password: "testpassword123" });
    await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    const code = await fetchVerificationCode(email);
    await supabase.auth.verifyOtp({ email, token: code, type: "email" });

    const result = await completeEmailVerification(supabase, inviteCode);

    expect(result.invite).toMatchObject({ attempted: true, joined: true, communitySlug: "faro-it" });
  });

  it("an expired invite code does not join the community and says so", async () => {
    const inviteCode = `EXP${Date.now()}`;
    await createVerifiedTestFixture(runPsql, { communitySlug: "faro-it-expired", inviteCode, expired: true });

    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const email = uniqueEmail("inviteexpired");
    await supabase.auth.signUp({ email, password: "testpassword123" });
    await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    const code = await fetchVerificationCode(email);
    await supabase.auth.verifyOtp({ email, token: code, type: "email" });

    const result = await completeEmailVerification(supabase, inviteCode);

    expect(result.invite).toEqual({ attempted: true, joined: false, reason: "expired" });
  });
});
