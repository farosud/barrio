# Ticket 011 — Read-only MCP server

**Status:** open  
**Branch:** `ticket/011-mcp-readonly`  
**Depends on:** tickets 005, 008  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let a member's own AI agent read their Barrio plans through a small read-only MCP server. **One server for all communities**; the community is chosen per call.

## Scope

- MCP server in TypeScript (official MCP SDK) over streamable HTTP, served locally (for example a Next.js route handler at `/mcp`).
- Read tools only:
  - `list_my_communities` — communities the member belongs to, with id and slug.
  - `get_week` — weekly feed for a community chosen per call (`community_id` optional; default the member's only or last community), with reason lines, no scores.
  - `get_event` — event detail: time, zone, host first name, counts, source link.
  - `list_my_rsvps` — the member's upcoming RSVPs, optionally filtered by community.
- Tools call the same service layer and `lib/policy` as the app, under the member's identity, so RLS applies.
- P0a authentication: a personal access token created locally for the member (scoped read-only, expiring, stored hashed). OAuth 2.1 for MCP clients comes in P1.
- Privacy: other members appear as first names and counts only; no addresses before RSVP, no reliability score, no directories.
- Tool results mark event descriptions as user content.
- Basic rate limit on reads.

## Out of scope

- Any write tool: RSVP, cancel, propose, ideas, feedback, profile updates (P1/P2).
- OAuth 2.1 consent flow and dynamic client registration (P1).
- Connected agents settings screen (P1).
- REST API (later).
- Per-community MCP endpoints. There is one server.

## Acceptance criteria

- An MCP client connected locally with a valid token can list the four tools and call each one successfully.
- A token can only read data its member can see; calls for a community the member doesn't belong to return an error, tested.
- No tool changes data; the server rejects unknown or write-style tool names.
- Revoked or expired tokens are rejected.
- Feed results from `get_week` include reason lines and no match percentage.

## Spec references

- Section 4 (agent access: surfaces, scopes, tools, guardrails), mockup 19. Approved decisions: small read-only MCP in P0; one MCP server, community chosen per call.
