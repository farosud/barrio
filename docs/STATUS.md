# Status

All times America/Mendoza.

## Shipped

- Ticket 000 — Repo setup: agent docs, CI, brief, P0a tickets 001 to 011. Merged to `main`.
- Ticket 001 — Bootstrap: Next.js app, design tokens, CI. Merged to `main`.

## In review

- Ticket 002 — Schema, row level security and policy module. Branch `ticket/002-schema-policy`. Not merged.
  - Local Supabase (CLI as a devDependency, Docker stack) with migrations for every P0a entity: users, profiles (public-within-community fields) and profile_private (owner-only: zones, availability, agent summary/preferences, scout switch, raw social handles), preferences, communities, memberships, invites, events (location_type, max_people 1-9999, audience, repeat_weekly/repeat_group_id), event_online_links, event_cohosts, event_invites, event_sources, approvals, rsvps, feedback, reports, blocks, notifications.
  - Row level security on every table. `online_url` lives in its own RLS-protected table, readable only by a "going" RSVP, the host, a co-host or an organizer/admin. Social handles are private by default and exposed to other members only through `get_visible_social_links()`, gated by each handle's own visibility toggle. Blocks hide profiles both ways.
  - `lib/policy`: the fixed P0a event permission matrix and visibility checks, unit tested (`pnpm test`, no Docker).
  - `pnpm db:start` / `pnpm db:reset` (local Supabase) and `pnpm test:db` (pgTAP RLS tests against the running stack, 6 files / 32 assertions). New CI job `db` runs start, reset and test:db; the existing `ci` job (typecheck, lint, test, build) stays Docker-free.
  - Open decision for Emi: the full event-type x role permission matrix in spec section 3.5 lives outside this repo. `lib/policy` encodes the one rule ticket 005 states explicitly (members publish casual meetups now, need approval for workshops/dinners, cannot create paid/home/trip) extended to every other P0a event type and role; please confirm it matches section 3.5 before this ships past review.

## Open

- P0a tickets 003 to 011 (see `docs/tickets/`). Ticket 003 can start once ticket 002 is merged.
- P0b backlog: `docs/tickets/README.md`.

## Decisions

- 12 Dec 2026: kickoff brief approved. P0a first, P0b later; small read-only MCP in P0; local only; `farosud/barrio` private; fixed default permissions; reason line without match %; "repeat weekly" in P0a; one MCP server. Details in `docs/brief.md`.

## Blocked

- None.

- 12 Dec 2026: Emi moved ticket 012 (recommended plan ideas and scout) into P0a after 008, and set scout invites to opt-out by default with a profile switch.
