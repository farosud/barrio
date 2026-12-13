# Ticket 015 — Wire the bottom tabs and add mis planes próximos (P0a gap)

**Status:** open, P0a gap found on main 9156201  
**Branch:** `ticket/015-navigation-mis-planes`  
**Depends on:** tickets 004, 008  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Make the bottom tab bar actually navigate, and give members a list of the plans they joined.

## Scope

- The bottom tab bar (`components/ui/bottom-tab-bar.tsx`) renders plain buttons with no links today. Make each tab a link: semana to `/c/[slug]`, proponer to `/c/[slug]/propose`, vos to `/profile`. Keep keyboard focus and `aria-current`.
- explorar is P1: hide it, or show it disabled with "pronto". Pick one and note it.
- "mis planes" on the profile or vos tab with tabs próximos and pasados (pasados exists at `/c/[slug]/planes/pasados`).
- Show the tab bar on the propose, event, queue and planes pages too.

## Out of scope

- Search and discovery (P1).

## Acceptance criteria

- Tapping each tab goes to the right page; the active tab is marked.
- próximos lists the member's future RSVPs (going, maybe, waitlist) with status.

## Tests

- Unit: tab bar renders links with the right hrefs.
- e2e: navigate with the tabs and open mis planes.

## Spec references

- Section 2 (information architecture and navigation).
