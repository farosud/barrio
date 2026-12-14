# Ticket design-09 — toasts, loading skeletons and empty states

**Status:** in review. Branch `ticket/design-09-toasts-loading`.
**Why:** the redesign plan's PR-9. Success messages were a green box that pushed the page down, slow screens showed a blank black page, and several lists said one muted sentence when empty.

## What changed

- **Toast** (`components/ui/toast.tsx`): a light success / error message that slides in at the top, stays about five seconds and fades out. It is a server component driven by the same `?saved=` / `?ok=` / `?error=` params as before, ignores taps (never covers the back button) and keeps `role="status"` / `role="alert"`. `FormNotice` now renders it, so every existing green notice becomes a toast with the same text; `FormToastError` is the error version (used for the panel's page-level errors). Field errors stay inline (`FormError`).
- **Skeletons** (`components/ui/skeleton.tsx`): `loading.tsx` for the week (`app/c/[slug]`), a plan, the panel, avisos and vos, plus the list-style screens (queue, solicitudes, tandas, planes, invites, member profile). Same column as the real page and a decorative tab bar (hidden from assistive tech and clicks).
- **Empty states** (`EmptyState`): planes próximos / pasados, agent-access tokens, blocked people, hidden items, my reports and invites.

## Trade-off

A `loading.tsx` streams the page, so a `notFound()` inside it answers HTTP 200 with the "no encontramos esa página" screen instead of status 404 (the person sees the same thing). The two e2e tests that asserted the status (event-help flag off, blocked member's plan) now assert the screen and that the plan title is not shown.

## Not in this PR

The feed and plan detail pages themselves, the propose form (their own designers / fixers). Success toasts for client-side actions (RSVP etc.): those need a client toast provider.
