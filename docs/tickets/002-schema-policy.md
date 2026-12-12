# Ticket 002 — Schema, row level security and policy module

**Status:** open  
**Branch:** `ticket/002-schema-policy`  
**Depends on:** ticket 001  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Add local Supabase and the P0a data model, with row level security on every table and one policy module that every surface uses for permission decisions.

## Scope

- Supabase CLI config for **local** development (`supabase init`, local Docker stack). Scripts `pnpm db:start` and `pnpm db:reset`.
- Migrations for P0a entities: `users`, `profiles`, `communities`, `memberships` (role: member, trusted host, organizer, admin), `invites`, `events` (including a `repeat_weekly` flag and a `repeat_group_id`), `event_sources`, `approvals`, `rsvps`, `feedback`, `reports`, `blocks`, `notifications` and preferences.
- Row level security policies on every table: members only see communities they belong to and content visible to them; private profile fields stay private; blocks hide content both ways.
- `lib/policy`: typed functions for the fixed default permission matrix (can propose/publish an event type, can approve, can manage roles) and visibility checks. Pure functions, unit tested.
- Seed helpers for tests.

## Out of scope

- Tiers, subscriptions, payments, payouts, invoices (P2).
- Series, ideas, circles, venues (P1).
- Per-community permission matrix editing (not in P0).
- Hosted Supabase projects.

## Acceptance criteria

- `pnpm db:reset` applies all migrations and seed on a fresh local stack.
- Every table has RLS enabled, checked by a test.
- RLS tests prove a member of one community cannot read another community's events or memberships, and cannot read another member's private profile fields.
- Policy module tests cover every cell of the default event permission matrix for the P0a event types.
- CI runs these tests (local Supabase in CI is fine; no hosted service).

## Spec references

- Section 5 (data model), section 6 (security: RLS, one policy module), section 3.5 (roles and permissions).
