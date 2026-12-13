# Ticket QA-05 — Unnamed members and the check-in screen on a phone

**Status:** in review
**Branch:** `fix/blank-member-names`
**Found by:** phone QA sweep of the Vercel preview, 13 Dec 2026

## Problem

Onboarding does not ask for a name, so a new member's profile has none. Three places printed that as nothing:

- the host's check-in guest list (an empty row, and the toast "listo, "),
- the feedback "¿con quién te gustaría cruzarte?" picker (an empty button, so you cannot tell who you are picking),
- the check-in search, which matched an empty string.

On a 390 px phone the "pegá el código" row also pushed its "check-in" button past the right edge of its card and wrapped the label onto two lines.

## Scope

- `memberLabel()` ("sin nombre" for a missing or blank name) used by the check-in screen and the feedback picker, same wording the event page and the panel already use.
- Input gets `min-w-0`, button gets `shrink-0 whitespace-nowrap`.

## Out of scope

- Asking for a name during onboarding (product decision, listed in the QA report).

## Acceptance criteria

- An unnamed guest shows as "sin nombre" in the check-in list and toasts; the paste button stays inside its card at 390 px (Playwright, `e2e/checkin.spec.ts`).
