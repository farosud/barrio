import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMcpServer, MCP_TOOL_NAMES } from "./server";
import type { McpContext } from "./tools";

// Every tool call in these tests either needs no Supabase access
// (list_my_communities is called with no rows) or is rejected before ever
// reaching a handler (unknown/write-style names) - a minimal stub is
// enough, and keeps this file free of the local stack.
function fakeContext(): McpContext {
  const supabase = {
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order() {
          return Promise.resolve({ data: [], error: null });
        },
      };
    },
  } as unknown as SupabaseClient;

  return { supabase, userId: "11111111-1111-1111-1111-111111111111" };
}

async function connectedClient(ctx: McpContext = fakeContext()) {
  const server = buildMcpServer(ctx);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

describe("buildMcpServer", () => {
  it("registers exactly the four read tools from the ticket - nothing else", async () => {
    const client = await connectedClient();
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name).sort();
    expect(names).toEqual([...MCP_TOOL_NAMES].sort());
  });

  it("marks every tool readOnlyHint", async () => {
    const client = await connectedClient();
    const { tools } = await client.listTools();
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
    }
  });

  it.each(["set_rsvp", "propose_event", "cancel_rsvp", "create_event", "delete_event", "update_profile"])(
    "rejects the write-style tool name %s - it was never registered",
    async (name) => {
      const client = await connectedClient();
      const result = await client.callTool({ name, arguments: {} });
      expect(result.isError).toBe(true);
    },
  );

  it("rejects a nonsense unknown tool name", async () => {
    const client = await connectedClient();
    const result = await client.callTool({ name: "does_not_exist", arguments: {} });
    expect(result.isError).toBe(true);
  });

  it("list_my_communities succeeds and returns no communities for a member with none", async () => {
    const client = await connectedClient();
    const result = await client.callTool({ name: "list_my_communities", arguments: {} });
    expect(result.isError).toBeFalsy();
    const text = (result.content as Array<{ type: string; text: string }>)[0].text;
    expect(JSON.parse(text)).toEqual({ communities: [] });
  });
});
