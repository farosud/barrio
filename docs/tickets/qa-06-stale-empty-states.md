# Ticket QA-06 — Empty-state text that contradicts the new secret

**Status:** in review
**Branch:** `fix/stale-empty-state-copy`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

Two screens show a secret once, from a client action, and never refreshed the server-rendered text around it:

- `/profile/calendar`: after "generar mi link" the card said "todavía no generaste un link" above the new link.
- `/profile/agent-access`: after "crear token" the list said "todavía no creaste ningún token" under the new token.

## Scope

- `revalidatePath` in `rotateCalendarFeedTokenAction` and `createAgentTokenAction`. The secret stays in client state, never in a URL.

## Acceptance criteria

- After generating, the calendar card says "tenés un link activo" (`e2e/reminders-ics.spec.ts`).
- After creating a token, the list shows it and the empty-state line is gone (`e2e/agent-access.spec.ts`).
