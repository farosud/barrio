# Ticket QA-07 — Plain server-action forms give no sign that a tap registered

**Status:** in review
**Branch:** `fix/pending-submit-buttons`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

PR #31 gave the onboarding buttons a pending state. Every other plain `<form action={serverAction}>` still used a normal submit button. On the preview a server action takes about 3 s, so the screen looks frozen and a second tap queues the action again.

## Scope

- Every `<Button type="submit">` in a plain form becomes `SubmitButton` (disables itself via `useFormStatus`).
- Small text/toggle submits (`<button type="submit">`: avisos "marcar como leído", feed "cerrar", profile visibility and notification switches) become the new `PendingSubmit`, which does the same.
- Client forms that already disable while submitting are unchanged.

## Acceptance criteria

- `components/ui/pending-submit-guard.test.ts` fails if a plain submit button comes back.
- Existing unit and e2e tests still pass.
