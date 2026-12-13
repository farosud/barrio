import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_API_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

const { createSupabaseForMember, mintMemberJwt } = await import("@/lib/mcp/auth");
const { createAgentToken, listMyAgentTokens, revokeAgentToken } = await import("./service");
const { verifyAgentTokenForMcp } = await import("@/lib/mcp/auth");

type ServerClient = Parameters<typeof createAgentToken>[0];

const DB_URL = process.env.SUPABASE_DB_URL;
if (!DB_URL) {
  throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:db`, not vitest directly.");
}

describe("agent-tokens service integration (local Supabase stack)", () => {
  const pg = new PgClient({ connectionString: DB_URL });

  beforeAll(async () => {
    await pg.connect();
  });

  afterAll(async () => {
    await pg.end();
  });

  async function createUser(label: string): Promise<string> {
    const { rows } = await pg.query<{ create_user: string }>("select test_helpers.create_user($1) as create_user", [label]);
    return rows[0].create_user;
  }

  async function clientFor(userId: string): Promise<ServerClient> {
    const jwt = await mintMemberJwt(userId);
    return createSupabaseForMember(jwt) as unknown as ServerClient;
  }

  it("creates a token the member can verify, then lists it without ever exposing the hash", async () => {
    const userId = await createUser("svc-owner");
    const supabase = await clientFor(userId);

    const created = await createAgentToken(supabase, userId, "my agent", 7);
    expect(created.token).toMatch(/^brio_[0-9a-f]{64}$/);

    const verification = await verifyAgentTokenForMcp(created.token);
    expect(verification).toEqual({ ok: true, userId });

    const listed = await listMyAgentTokens(supabase);
    const summary = listed.find((t) => t.id === created.id);
    expect(summary).toMatchObject({ name: "my agent", tokenPrefix: created.tokenPrefix, revokedAt: null });
    expect(summary).not.toHaveProperty("token");
    expect(summary).not.toHaveProperty("tokenHash");
    expect(JSON.stringify(summary)).not.toContain(created.token);
  });

  it("revoking a token makes it fail verification immediately", async () => {
    const userId = await createUser("svc-owner-revoke");
    const supabase = await clientFor(userId);

    const created = await createAgentToken(supabase, userId, "to be revoked", 7);
    expect((await verifyAgentTokenForMcp(created.token)).ok).toBe(true);

    await revokeAgentToken(supabase, created.id);

    expect(await verifyAgentTokenForMcp(created.token)).toEqual({ ok: false });

    const listed = await listMyAgentTokens(supabase);
    const summary = listed.find((t) => t.id === created.id);
    expect(summary?.revokedAt).not.toBeNull();
  });

  it("a member cannot see another member's tokens", async () => {
    const ownerId = await createUser("svc-owner-isolated");
    const otherId = await createUser("svc-other-isolated");
    const ownerSupabase = await clientFor(ownerId);
    const otherSupabase = await clientFor(otherId);

    await createAgentToken(ownerSupabase, ownerId, "owner's token", 7);

    const otherTokens = await listMyAgentTokens(otherSupabase);
    expect(otherTokens).toHaveLength(0);
  });
});
