# Ticket QA-02 — Sign out

**Status:** in review
**Branch:** `fix/sign-out`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

Nothing in the app signs you out. Switching accounts on a shared phone, or leaving a stuck state (suspended, or "todavía no sos parte de ninguna comunidad"), means clearing cookies by hand.

## Scope

- `signOutAction` ends the Supabase session and sends the person to `/welcome`.
- A "cerrar sesión" button at the bottom of `/profile`, and on the two dead-end screens at `/` (suspended, no community yet).

## Out of scope

- A confirm step, or "sign out everywhere".

## Acceptance criteria

- Tapping "cerrar sesión" lands on the welcome screen and `/c/faro` bounces back to it (Playwright, `e2e/sign-out.spec.ts`).
