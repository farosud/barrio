# Ticket 001 — Bootstrap, design tokens and CI

**Status:** open  
**Branch:** `ticket/001-bootstrap`  
**Depends on:** ticket 000  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Scaffold the Next.js app so later tickets have a working base: TypeScript strict, pnpm, Tailwind with the Barrio design tokens, base UI components, and CI running for real.

## Scope

- Next.js App Router app with TypeScript strict, pnpm, ESLint, Vitest.
- Scripts: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm dev`.
- Design tokens from spec section 7 as CSS variables / Tailwind theme: `bg.base #0D0D0F`, `bg.card #18181B`, `bg.sheet #141416`, `text.primary #FFFFFF`, `text.muted #8B8B92`, `accent.warm #FF9A4D`, `highlight #FFD9A8`, glass surface, success, warning surface. Inter for text, Geist Mono for prompts and codes.
- Base components: pill button (primary white, secondary charcoal, 54 px), chip, card, frosted card, bottom sheet, progress bar, bottom tab bar shell (semana, explorar, proponer, vos).
- A placeholder home page in es-AR using the tokens.
- `.env.example` with variable names only.
- CI already runs typecheck, lint and test once `package.json` exists; add `pnpm build` to CI in this ticket.

## Out of scope

- Auth, database, any product feature.
- PWA install/push setup (P0b for push).
- Any deploy or hosting.

## Acceptance criteria

- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` pass locally and in CI.
- The placeholder page renders the dark theme with the tokens above.
- Components respect reduced motion and have visible focus states.
- No secrets committed.

## Spec references

- Section 6 (stack), section 7 (design system and voice), section 3.21 (accessibility).
