# Ticket 023 — Organizer and admin panels: members and reports queue (P0b)

**Status:** in review, P0b  
**Branch:** `ticket/023-organizer-panels`  
**Depends on:** tickets 005, 010, 016  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Give organizers and admins a basic panel to manage members and handle reports.

## Scope

- Panel home at `/c/[slug]/panel` for organizers and admins, with links to approvals (exists), reports and members.
- Reports queue: list open reports (people and events), mark in review, resolve with a note; reports against an organizer are visible to admins only.
- Members: list, search by name, change role with a reason (existing `change_member_role`), remove or suspend a member (suspension for 7 days by organizers, removal by admins).
- Roles are the four fixed roles: member, trusted host, organizer, admin.

## Out of scope

- Custom roles (dropped: Emi chose fixed roles).
- Analytics (P1). Platform admin (later).

## Acceptance criteria

- Only organizers and admins open the panel.
- Report status changes are logged with who and when.
- Role changes follow the fixed rules and are logged.

## Tests

- pgTAP: panel permissions, report visibility, suspension effects. Slug `faro-test-023`.
- e2e: organizer resolves a report and changes a role.

## Spec references

- Section 3.16 (moderation), section 3.22 (admin), mockup 09.

**Decided by Emi, 13 Dec 2026:** organizers may grant organizer. On suspension or removal the person gets no notice, and a removed host's plans are not auto-cancelled.
