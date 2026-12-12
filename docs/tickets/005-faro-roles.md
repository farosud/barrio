# Ticket 005 — Faro seed, invites, roles and fixed permissions

**Status:** open  
**Branch:** `ticket/005-faro-roles`  
**Depends on:** tickets 002, 003  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Set up Faro as the first invite-only community, with invite links and codes, membership roles, and the fixed default permissions used across the app.

## Scope

- Seed Faro: name, slug, invite-only access, community time zone America/Argentina/Mendoza, es-AR.
- Invite links per inviter and shareable codes, with optional max uses and expiry. Admins can rotate a link.
- Roles: member, trusted host, organizer, admin. Admins and organizers can change roles below admin; every role change is logged with who and why.
- Fixed default event permission matrix from spec section 3.5, implemented in `lib/policy` (ticket 002) and used by propose and approval flows.
- Community switcher shell (mockup 08) showing the member's communities.

## Out of scope

- Create community, waves, join requests, custom roles (P0b).
- Per-community matrix editing (not in P0).
- Automatic trusted-host promotion (P0b or later); organizers grant it manually in P0a.
- Circles (P1).

## Acceptance criteria

- A seeded Faro exists after `pnpm db:reset`, and a member joining with a Faro invite becomes a member of Faro.
- Invite links respect max uses and expiry; a rotated link stops working while existing members keep access.
- Role changes are restricted by role and logged.
- Tests confirm the fixed matrix: members publish casual meetups now and need approval for workshops and dinners; members cannot create paid, home or trip events.

## Spec references

- Section 3.4 (communities, invites), section 3.5 (roles, event permission matrix, action matrix), section 1 (Faro as the launch community), mockups 08, 11.
