import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Client as PgClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// lib/mcp/auth.ts (production code, also used by the real `next dev` route
// handler) reads NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_ANON_KEY,
// same as every other server-side module (lib/supabase/env.ts) - populated
// by `.env.local` under Next, but not under plain vitest. scripts/test-
// integration.mjs instead exposes the running stack's own values as
// SUPABASE_API_URL/SUPABASE_ANON_KEY (see every other *.integration.test.ts
// here); bridge the two names before importing anything that reads them.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_API_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

const { createSupabaseForMember, mintMemberJwt } = await import("./auth");
const { createAgentToken, revokeAgentToken } = await import("@/lib/agent-tokens/service");
const { DELETE, GET, POST } = await import("@/app/mcp/route");

// A server-side-shaped client is what lib/agent-tokens/service.ts expects;
// createSupabaseForMember() returns a plain @supabase/supabase-js client
// that is runtime compatible but doesn't structurally match @supabase/ssr's
// server client type - same cast-once-through-an-alias approach as
// lib/invites/service.integration.test.ts.
type ServerClient = Parameters<typeof createAgentToken>[0];

const DB_URL = process.env.SUPABASE_DB_URL;
if (!DB_URL) {
  throw new Error("Missing SUPABASE_DB_URL - run via `pnpm test:db`, not vitest directly.");
}

function uniqueSlug(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Routes the MCP SDK's own HTTP client transport straight into the Next.js route handler - no real socket, but a real MCP Client talking real streamable HTTP to the real handler, per the ticket's "the handler invoked directly." */
function mcpFetch(bearerToken: string | null): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (bearerToken) headers.set("authorization", `Bearer ${bearerToken}`);
    const req = new Request(input instanceof Request ? input.url : input, { ...init, headers });
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "POST") return POST(req);
    if (method === "DELETE") return DELETE(req);
    return GET(req);
  }) as unknown as typeof fetch;
}

async function connectClient(bearerToken: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL("http://127.0.0.1/mcp"), {
    fetch: mcpFetch(bearerToken),
  });
  const client = new Client({ name: "barrio-mcp-integration-test", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

function textOf(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = result.content as Array<{ type: string; text: string }>;
  return content[0].text;
}

describe("MCP server integration (local Supabase stack, route handler invoked directly)", () => {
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

  async function createCommunity(slug: string): Promise<string> {
    const { rows } = await pg.query<{ create_community: string }>(
      "select test_helpers.create_community($1) as create_community",
      [slug],
    );
    return rows[0].create_community;
  }

  async function addMembership(communityId: string, userId: string): Promise<void> {
    await pg.query("select test_helpers.add_membership($1, $2)", [communityId, userId]);
  }

  it("covers the whole flow: list tools, call each, non-member community error, RSVP-gated online_url, revoked/expired tokens", async () => {
    const communityId = await createCommunity(uniqueSlug("faro-test-011"));
    const otherCommunityId = await createCommunity(uniqueSlug("faro-test-011-other"));
    const ownerId = await createUser("mcp-owner");
    const hostId = await createUser("mcp-host");

    await addMembership(communityId, ownerId);
    await addMembership(communityId, hostId);

    await pg.query("update public.profiles set display_name = $1 where user_id = $2", ["Host Demo Apellido", hostId]);

    const { rows: eventRows } = await pg.query<{ id: string }>(
      `insert into public.events (community_id, host_id, type, title, location_type, zone, start_at, max_people, status)
       values ($1, $2, 'group_call', 'llamada semanal', 'online', 'Palermo', now() + interval '2 days', 20, 'published')
       returning id`,
      [communityId, hostId],
    );
    const eventId = eventRows[0].id;
    await pg.query("insert into public.event_online_links (event_id, online_url) values ($1, $2)", [
      eventId,
      "https://meet.example/mcp-integration",
    ]);

    // The owner's real personal access token, created through the real
    // service function (lib/agent-tokens/service.ts) under their own
    // short-lived member JWT - not a hand-inserted row.
    const ownerJwt = await mintMemberJwt(ownerId);
    const supabaseForOwner = createSupabaseForMember(ownerJwt) as unknown as ServerClient;
    const created = await createAgentToken(supabaseForOwner, ownerId, "integration test token", 30);

    const client = await connectClient(created.token);

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      ["get_event", "get_week", "list_my_communities", "list_my_rsvps"].sort(),
    );

    const communities = JSON.parse(textOf(await client.callTool({ name: "list_my_communities", arguments: {} })));
    expect(communities.communities).toHaveLength(1);
    expect(communities.communities[0]).toMatchObject({ id: communityId, role: "member" });

    const week = JSON.parse(textOf(await client.callTool({ name: "get_week", arguments: {} })));
    expect(week.community.id).toBe(communityId);
    const weekEvent = week.events.find((event: { id: string }) => event.id === eventId);
    expect(weekEvent).toBeTruthy();
    expect(typeof weekEvent.reason).toBe("string");
    expect(weekEvent.reason.length).toBeGreaterThan(0);
    expect(weekEvent).not.toHaveProperty("score");
    expect(JSON.stringify(week)).not.toMatch(/%|\bscore\b/);

    const foreignWeek = await client.callTool({ name: "get_week", arguments: { community_id: otherCommunityId } });
    expect(foreignWeek.isError).toBe(true);
    expect(textOf(foreignWeek)).toMatch(/not a member/);

    const beforeRsvp = JSON.parse(textOf(await client.callTool({ name: "get_event", arguments: { event_id: eventId } })));
    expect(beforeRsvp.hostFirstName).toBe("Host");
    expect(beforeRsvp.onlineUrl).toBeNull();
    expect(beforeRsvp.description).toBeNull();

    await pg.query("insert into public.rsvps (event_id, user_id, status) values ($1, $2, 'going')", [eventId, ownerId]);

    const afterRsvp = JSON.parse(textOf(await client.callTool({ name: "get_event", arguments: { event_id: eventId } })));
    expect(afterRsvp.onlineUrl).toBe("https://meet.example/mcp-integration");

    const rsvps = JSON.parse(textOf(await client.callTool({ name: "list_my_rsvps", arguments: {} })));
    expect(rsvps.rsvps).toHaveLength(1);
    expect(rsvps.rsvps[0]).toMatchObject({ eventId, status: "going" });

    const rsvpsForOtherCommunity = await client.callTool({
      name: "list_my_rsvps",
      arguments: { community_id: otherCommunityId },
    });
    expect(rsvpsForOtherCommunity.isError).toBe(true);

    // Revoked token: rejected outright, no tool ever runs.
    await revokeAgentToken(supabaseForOwner, created.id);
    const revokedResponse = await POST(
      new Request("http://127.0.0.1/mcp", {
        method: "POST",
        headers: { authorization: `Bearer ${created.token}`, "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    expect(revokedResponse.status).toBe(401);

    // Expired token: a second token, backdated past its own expiry.
    const expiredToken = await createAgentToken(supabaseForOwner, ownerId, "expired test token", 7);
    await pg.query("update public.agent_tokens set created_at = now() - interval '10 days', expires_at = now() - interval '1 day' where id = $1", [
      expiredToken.id,
    ]);
    const expiredResponse = await POST(
      new Request("http://127.0.0.1/mcp", {
        method: "POST",
        headers: { authorization: `Bearer ${expiredToken.token}`, "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    expect(expiredResponse.status).toBe(401);

    // No bearer token at all.
    const noAuthResponse = await POST(new Request("http://127.0.0.1/mcp", { method: "POST", body: "{}" }));
    expect(noAuthResponse.status).toBe(401);
  });

  /**
   * Ticket 014: get_week/get_event/list_my_rsvps all run under the
   * calling member's own RLS-scoped client (lib/mcp/tools.ts's
   * McpContext), so blocking should carry straight through without any
   * MCP-specific code - this proves it does, through the real route
   * handler and a real block_user() call, not just by reading the code.
   */
  it("hides a blocked host's plan from get_week, get_event and list_my_rsvps", async () => {
    const communityId = await createCommunity(uniqueSlug("faro-test-014-mcp"));
    const memberId = await createUser("mcp-block-member");
    const hostId = await createUser("mcp-block-host");
    await addMembership(communityId, memberId);
    await addMembership(communityId, hostId);

    const { rows: eventRows } = await pg.query<{ id: string }>(
      `insert into public.events (community_id, host_id, type, title, location_type, start_at, max_people, status)
       values ($1, $2, 'casual_meetup', 'plan bloqueable mcp', 'in_person', now() + interval '2 days', 10, 'published')
       returning id`,
      [communityId, hostId],
    );
    const eventId = eventRows[0].id;
    await pg.query("insert into public.rsvps (event_id, user_id, status) values ($1, $2, 'going')", [eventId, memberId]);

    const memberJwt = await mintMemberJwt(memberId);
    const supabaseForMember = createSupabaseForMember(memberJwt) as unknown as ServerClient;
    const token = await createAgentToken(supabaseForMember, memberId, "block test token", 30);
    const client = await connectClient(token.token);

    const weekBefore = JSON.parse(textOf(await client.callTool({ name: "get_week", arguments: { community_id: communityId } })));
    expect(weekBefore.events.some((event: { id: string }) => event.id === eventId)).toBe(true);

    const rsvpsBefore = JSON.parse(textOf(await client.callTool({ name: "list_my_rsvps", arguments: { community_id: communityId } })));
    expect(rsvpsBefore.rsvps.some((rsvp: { eventId: string }) => rsvp.eventId === eventId)).toBe(true);

    // The member blocks the host through the real RPC, exactly as
    // lib/safety/blocks.ts's blockUserAction does - block_user() reads
    // auth.uid(), so the raw Postgres session needs the same
    // request.jwt.claim.sub + `authenticated` role test_helpers.
    // authenticate_as() sets (not available here, this connection isn't
    // inside a pgTAP transaction).
    await pg.query("begin");
    await pg.query("select set_config('request.jwt.claim.sub', $1, true)", [memberId]);
    await pg.query("set local role authenticated");
    await pg.query("select public.block_user($1::uuid)", [hostId]);
    await pg.query("commit");

    const weekAfter = JSON.parse(textOf(await client.callTool({ name: "get_week", arguments: { community_id: communityId } })));
    expect(weekAfter.events.some((event: { id: string }) => event.id === eventId)).toBe(false);

    const eventAfter = await client.callTool({ name: "get_event", arguments: { event_id: eventId } });
    expect(eventAfter.isError).toBe(true);

    const rsvpsAfter = JSON.parse(textOf(await client.callTool({ name: "list_my_rsvps", arguments: { community_id: communityId } })));
    expect(rsvpsAfter.rsvps.some((rsvp: { eventId: string }) => rsvp.eventId === eventId)).toBe(false);
  });
});
