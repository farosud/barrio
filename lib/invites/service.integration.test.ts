import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rotateInviteLink } from "./service";

// A server-side-shaped client is what lib/invites/service.ts's functions
// expect; a plain createClient() from @supabase/supabase-js is runtime
// compatible (same rpc()/from() methods) but its default generics don't
// structurally match @supabase/ssr's server client type, so every call
// into that service layer casts through this alias once instead of
// scattering `any` through the test.
type ServerClient = Parameters<typeof rotateInviteLink>[0];

type RedeemInviteResult = {
  joined: boolean;
  reason: "not_found" | "expired" | "revoked" | "maxed_out" | null;
  community_id: string | null;
  community_name: string | null;
  community_slug: string | null;
};

async function redeemInvite(client: SupabaseClient, code: string): Promise<RedeemInviteResult | null> {
  const serverShaped = client as unknown as ServerClient;
  const { data } = await serverShaped.rpc("redeem_invite", { invite_code: code }).single();
  return data as RedeemInviteResult | null;
}

// Ticket 005 acceptance: sign up -> redeem a Faro invite -> member of Faro
// with role member; expired/maxed/revoked/rotated codes are rejected; a
// member who joined before a rotation keeps their membership after it.
// Hits the real local Supabase stack (pnpm db:start) over HTTP, same shape
// as lib/auth/service.integration.test.ts. Run through `pnpm test:db`.
const SUPABASE_URL = process.env.SUPABASE_API_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const DB_URL = process.env.SUPABASE_DB_URL;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !DB_URL) {
  throw new Error("Missing SUPABASE_* env vars - run via `pnpm test:db`, not vitest directly.");
}

function uniqueEmail(label: string): string {
  return `${label}+${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

function uniqueSlug(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

describe("invite management integration (local Supabase stack)", () => {
  const pgClient = new PgClient({ connectionString: DB_URL });

  beforeAll(async () => {
    await pgClient.connect();
  });

  afterAll(async () => {
    await pgClient.end();
  });

  /** Creates a community and an invite row for it directly over SQL - a test fixture, same approach as lib/auth's own integration test. */
  async function createInviteFixture(options: {
    communitySlug: string;
    inviteCode: string;
    createdBy: string;
    maxUses?: number | null;
    useCount?: number;
    expired?: boolean;
    revoked?: boolean;
  }): Promise<{ communityId: string }> {
    const { rows } = await pgClient.query<{ id: string }>(
      "insert into public.communities (slug, name) values ($1, $1) returning id",
      [options.communitySlug],
    );
    const communityId = rows[0].id;

    await pgClient.query(
      `insert into public.invites (community_id, created_by, code, max_uses, use_count, expires_at, revoked_at)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        communityId,
        options.createdBy,
        options.inviteCode,
        options.maxUses ?? null,
        options.useCount ?? 0,
        options.expired ? new Date(Date.now() - 60 * 60 * 1000).toISOString() : null,
        options.revoked ? new Date().toISOString() : null,
      ],
    );

    return { communityId };
  }

  /** A real signed-up member, usable both as an inviter (to call invite-management RPCs under their own session) and as a plain joining member. */
  async function signUpMember(label: string) {
    const client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!);
    const email = uniqueEmail(label);
    const password = "testpassword123";
    const { data, error } = await client.auth.signUp({ email, password });
    if (error || !data.user) throw new Error(`sign-up failed for ${label}: ${error?.message}`);
    return { userId: data.user.id, client };
  }

  it("sign-up then redeeming a valid Faro invite joins the community with role member", async () => {
    const inviter = await signUpMember("inviter");
    const slug = uniqueSlug("faro-it");
    const code = `VALID${Date.now()}`;
    const { communityId } = await createInviteFixture({ communitySlug: slug, inviteCode: code, createdBy: inviter.userId });

    const member = await signUpMember("joiner");
    const data = await redeemInvite(member.client, code);

    expect(data).toMatchObject({ joined: true, community_slug: slug });

    const { data: membership } = (await member.client
      .from("memberships")
      .select("role")
      .eq("community_id", communityId)
      .eq("user_id", member.userId)
      .single()) as { data: { role: string } | null };
    expect(membership?.role).toBe("member");
  });

  it("an expired code is rejected", async () => {
    const inviter = await signUpMember("inviter");
    const slug = uniqueSlug("faro-it-expired");
    const code = `EXP${Date.now()}`;
    await createInviteFixture({ communitySlug: slug, inviteCode: code, createdBy: inviter.userId, expired: true });

    const member = await signUpMember("joiner");
    const data = await redeemInvite(member.client, code);

    expect(data).toMatchObject({ joined: false, reason: "expired" });
  });

  it("a maxed-out code is rejected", async () => {
    const inviter = await signUpMember("inviter");
    const slug = uniqueSlug("faro-it-maxed");
    const code = `MAXED${Date.now()}`;
    await createInviteFixture({
      communitySlug: slug,
      inviteCode: code,
      createdBy: inviter.userId,
      maxUses: 1,
      useCount: 1,
    });

    const member = await signUpMember("joiner");
    const data = await redeemInvite(member.client, code);

    expect(data).toMatchObject({ joined: false, reason: "maxed_out" });
  });

  it("a revoked code is rejected", async () => {
    const inviter = await signUpMember("inviter");
    const slug = uniqueSlug("faro-it-revoked");
    const code = `REV${Date.now()}`;
    await createInviteFixture({ communitySlug: slug, inviteCode: code, createdBy: inviter.userId, revoked: true });

    const member = await signUpMember("joiner");
    const data = await redeemInvite(member.client, code);

    expect(data).toMatchObject({ joined: false, reason: "revoked" });
  });

  it("rotating a link invalidates the old code while members who already joined keep their access", async () => {
    const inviter = await signUpMember("inviter");
    const slug = uniqueSlug("faro-it-rotate");
    const oldCode = `OLD${Date.now()}`;
    const { communityId } = await createInviteFixture({ communitySlug: slug, inviteCode: oldCode, createdBy: inviter.userId });

    // Make the inviter an organizer so they're allowed to rotate (any
    // member could rotate their own invite too, but exercising the
    // organizer path here covers more of the real flow).
    await pgClient.query("update public.memberships set role = 'organizer' where community_id = $1 and user_id = $2", [
      communityId,
      inviter.userId,
    ]);

    const existingMember = await signUpMember("early-joiner");
    const joinResult = await redeemInvite(existingMember.client, oldCode);
    expect(joinResult).toMatchObject({ joined: true });

    const inviteRow = await pgClient.query<{ id: string }>("select id from public.invites where code = $1", [oldCode]);
    const rotated = await rotateInviteLink(inviter.client as unknown as ServerClient, inviteRow.rows[0].id);

    expect(rotated.code).not.toBe(oldCode);

    const lateJoiner = await signUpMember("late-joiner");
    const oldCodeResult = await redeemInvite(lateJoiner.client, oldCode);
    expect(oldCodeResult).toMatchObject({ joined: false, reason: "revoked" });

    const newCodeResult = await redeemInvite(lateJoiner.client, rotated.code);
    expect(newCodeResult).toMatchObject({ joined: true, community_slug: slug });

    const { rows: stillMember } = await pgClient.query(
      "select 1 from public.memberships where community_id = $1 and user_id = $2",
      [communityId, existingMember.userId],
    );
    expect(stillMember).toHaveLength(1);
  });
});
