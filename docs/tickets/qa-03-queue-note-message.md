# Ticket QA-03 — Say why a decline or change request was refused

**Status:** in review
**Branch:** `fix/queue-note-required`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

On the approval queue, "rechazar" and "pedir cambios" need a note (`decide_approval()` refuses without one). With the note empty, the page said "no pudimos guardar esa decisión. probá de nuevo." Retrying never works, and nothing says a note is missing.

## Scope

- The action catches the empty note before calling the database and redirects with `?error=note_required`.
- The queue shows "para rechazar o pedir cambios, escribí una nota para quien propuso."

## Acceptance criteria

- Declining with an empty note shows that message and keeps the proposal in the queue (Playwright, `e2e/queue.spec.ts`).
- Approving without a note still works.
