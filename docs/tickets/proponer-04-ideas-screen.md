# proponer-04: ideas screen

PM ticket BPB-42. Spec sections 1, 2, 5-8 and section 12 PR 4. Mock A (full-bleed snap).

## Scope
- `/c/[slug]/propose` is the "ideas para vos" scroll when `PROPONER_SCROLL_ENABLED` is on. It's on unless set to `0`/`false`/`off`, so flipping back is one env var. The custom form moved to `/c/[slug]/propose/form` (and it's still `/propose` when the flag is off).
- The scroll is an inner container, `calc(100dvh - tab bar)` tall, with `snap-y mandatory` and `overscroll-contain`. Each card is `snap-start snap-always` and exactly one container tall.
- The first page is server-rendered. An IntersectionObserver tracks the active card and fetches the next 10 when the active card is 3 from the end. Only active ±2 is mounted (5 cards); the rest are empty shells of the same height.
- States: a skeleton card (same box as a real card), a divider every 6th slot, empty, error with retry, and an offline chip.
- The header has a glass + that opens "armar desde cero" / "pegar un link". Keyboard: ↑/↓ and j/k.
- Covers: the venue photo when the source gives one (hotlinked, `referrerpolicy="no-referrer"`, falling back on error), otherwise a colour gradient with the venue's initial.
- The deck now also keeps the same idea at most once per 3 cards.

## Tests
`e2e/ideas.spec.ts` covers inner snap scroller, no horizontal drift at 390/360, body not scrolling, ≤5 mounted, prefetch, CLS < 0.01, the + menu and offline. The old-form specs now go to `/propose/form`. The navigation spec expects the ideas screen on the proponer tab.
