import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod";
import { getEventTool, getWeekTool, listMyCommunitiesTool, listMyRsvpsTool, type McpContext } from "./tools";

/** The only four tools this server will ever have (AGENTS.md: "never add write tools to the MCP server in P0"). */
export const MCP_TOOL_NAMES = ["list_my_communities", "get_week", "get_event", "list_my_rsvps"] as const;

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

function toolResult(payload: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }] };
}

/**
 * Builds a fresh McpServer per request (stateless mode - see app/mcp/route.ts),
 * bound to one already-verified member via `ctx`. Registers exactly the
 * four read tools from the ticket, every one marked `readOnlyHint`; there
 * is no code path that registers anything else, so an unknown or
 * write-style tool name (`set_rsvp`, `propose_event`, ...) is simply not
 * found - the SDK itself turns that into a standard "unknown tool" error,
 * see lib/mcp/server.test.ts.
 */
export function buildMcpServer(ctx: McpContext): McpServer {
  const server = new McpServer({ name: "barrio-mcp", version: "0.1.0" });

  server.registerTool(
    "list_my_communities",
    {
      title: "List my communities",
      description: "Communities the signed-in member belongs to, with id, slug, name and role.",
      inputSchema: {},
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "List my communities" },
    },
    async () => toolResult(await listMyCommunitiesTool(ctx)),
  );

  server.registerTool(
    "get_week",
    {
      title: "Get this week's feed",
      description:
        "The weekly feed for one community (reason lines, no match score). community_id is optional: defaults to the member's only community, otherwise it is required.",
      inputSchema: {
        community_id: z.string().uuid().optional().describe("Community id - defaults to the member's only community"),
      },
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Get this week's feed" },
    },
    async ({ community_id }) => toolResult(await getWeekTool(ctx, { community_id })),
  );

  server.registerTool(
    "get_event",
    {
      title: "Get event detail",
      description:
        "Detail for one event: time, zone, host first name, counts and source link. The online link and exact address only appear once the member's own RSVP/role already allows it.",
      inputSchema: {
        event_id: z.string().uuid().describe("Event id"),
      },
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Get event detail" },
    },
    async ({ event_id }) => toolResult(await getEventTool(ctx, { event_id })),
  );

  server.registerTool(
    "list_my_rsvps",
    {
      title: "List my upcoming RSVPs",
      description: "The member's own upcoming RSVPs (going, maybe or waitlisted), optionally filtered to one community.",
      inputSchema: {
        community_id: z.string().uuid().optional().describe("Filter to a single community"),
      },
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "List my upcoming RSVPs" },
    },
    async ({ community_id }) => toolResult(await listMyRsvpsTool(ctx, { community_id })),
  );

  return server;
}
