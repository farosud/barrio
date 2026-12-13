# Ticket QA-08 — Empty agent paste silently reloads

**Status:** in review
**Branch:** `fix/empty-agent-paste-message`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

On `/onboarding/agent`, tapping "ver qué entendimos" with an empty box redirected back to the same screen with no message, so it looked like the button did nothing.

## Scope

- `previewAgentPasteAction` redirects to `/onboarding/agent?error=empty` when the paste is blank.
- The page shows "no pegaste nada. pegá la respuesta de tu agente, o tocá seguir sin pegar."

## Acceptance criteria

- `e2e/agent-paste-empty.spec.ts` sees the message after an empty submit.
