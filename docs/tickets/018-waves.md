# Ticket 018 — Waves and wave scheduling (P0b)

**Status:** open, P0b  
**Branch:** `ticket/018-waves`  
**Depends on:** tickets 005, 017  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let admins open a community in waves: scheduled batches of invites with cohort tags.

## Scope

- Wave = community, name, cohort tag, size, open date, status (scheduled, open, closed).
- Admin screens: create, schedule, open and close a wave; attach invite links to a wave.
- Members who joined through a wave carry its tag.
- Opening a wave makes its links usable; in-app notification rows only (email delivery follows ticket 010).

## Out of scope

- Bulk CSV or WhatsApp import (later).
- Sending email (ticket 010).

## Acceptance criteria

- A scheduled wave's links do not work before it opens.
- Opening a wave enables its links in one action.
- Joined members keep the wave tag.

## Tests

- pgTAP: link validity by wave status, tag stored, only admins manage waves. Slug `faro-test-018`.
- e2e: schedule and open a wave as admin.

## Spec references

- Section 3.4 (waves).

**Decided by Emi, 13 Dec 2026:** waves open automatically on their open date.
