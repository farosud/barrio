import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createSupabaseForMember, mintMemberJwt, verifyAgentTokenForMcp } from "@/lib/mcp/auth";
import { checkRateLimit } from "@/lib/mcp/rate-limit";
import { buildMcpServer } from "@/lib/mcp/server";
import { hashToken } from "@/lib/agent-tokens/token";

function jsonErrorResponse(status: number, message: string, extraHeaders?: HeadersInit): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json", ...extraHeaders },
  });
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * The read-only MCP server (ticket 011), served locally at POST/GET/DELETE
 * /mcp over streamable HTTP (official SDK, Web Standard transport - see
 * docs/mcp.md for the full request flow and how to connect a client).
 *
 * Stateless: a fresh McpServer + transport per request, bound to whichever
 * member the bearer token verifies as. No write tools exist anywhere in
 * this module or lib/mcp/server.ts, so there is nothing for an unknown or
 * write-style tool name to reach.
 */
async function handleMcpRequest(req: Request): Promise<Response> {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    return jsonErrorResponse(401, "missing bearer token");
  }

  const rateLimit = checkRateLimit(hashToken(rawToken));
  if (!rateLimit.allowed) {
    return jsonErrorResponse(429, "rate limit exceeded, try again shortly", {
      "retry-after": String(rateLimit.retryAfterSeconds),
    });
  }

  const verification = await verifyAgentTokenForMcp(rawToken);
  if (!verification.ok) {
    return jsonErrorResponse(401, "invalid, expired or revoked token");
  }

  const memberJwt = await mintMemberJwt(verification.userId);
  const supabase = createSupabaseForMember(memberJwt);
  const server = buildMcpServer({ supabase, userId: verification.userId });
  const transport = new WebStandardStreamableHTTPServerTransport();

  await server.connect(transport);
  return transport.handleRequest(req);
}

export async function POST(req: Request): Promise<Response> {
  return handleMcpRequest(req);
}

export async function GET(req: Request): Promise<Response> {
  return handleMcpRequest(req);
}

export async function DELETE(req: Request): Promise<Response> {
  return handleMcpRequest(req);
}
