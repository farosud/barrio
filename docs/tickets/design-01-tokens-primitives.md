# Ticket design-01 — Design tokens and shared component restyle

**Status:** in review. Branch `ticket/design-01-tokens-primitives`.
**Plan:** first PR of the redesign pass (design plan, 14 Dec 2026). Emi: "the whole layout looks really bad… this has to be intuitive and easy to use".

## Goal

Make every screen match spec section 7 and the approved mockups at the token and primitive level, without changing page layouts yet (that is design-02).

## What changed

- `app/globals.css`: tokens corrected to spec/mockups. New `bg-raised` (#232326), `line` / `line-strong` hairlines, `text-sub`, `accent-reason`, `danger`. Glass is now the spec's light frosted glass (rgba(245,240,232,.86) + #1A1A1C ink). Success is #7EE2A8. Warnings use the spec's warm orange surface (rgba(255,154,77,.10) + .25 line) instead of yellow. Radius tokens (card 24, hero 28, frost 26, field 16) and two shadows. Type utilities `text-display`, `text-title-1`, `text-title-2`, `text-headline`, `text-body`, `text-meta`. Body is 15px/1.4.
- `color-scheme: dark` (native date/time pickers, selects and scrollbars render dark) and white `accent-color` for native radios/checkboxes.
- `app/layout.tsx`: `viewport-fit=cover`, so `env(safe-area-inset-*)` works on iPhone.
- Button: sizes (lg 54 / md 44 / sm 36) and variants primary, secondary (#232326, now visible on cards), ghost, danger. `buttonClassName()` + new `ButtonLink`.
- Chip and ChipInput: selected = white with dark text (spec), unselected = faint pill. 34px.
- New `Badge` (non-interactive labels) and styled native `Select`.
- Card: 24px radius + hairline border, `data-slot="card"` (e2e locators use it instead of Tailwind classes).
- TextField / Textarea: 52px, 16px radius, 13px labels, shared `FIELD_CLASS`. Raw selects in panel/miembros and tandas use `SELECT_CLASS`.
- FrostedCard: spec glass with dark text and `<mark>` highlights. Feed's socials nudge moved to a plain Card.
- Form messages and auth messages: shared warning/notice styles.
- Progress bar: white on #2C2C30, 3px (mockup 02).
- Times are 24h everywhere ("19:00", not "07:00 p. m."): `formatClock`, panel dates, email templates, tandas, check-in.
- /ayuda: removed the "si estás en un plan… tocá necesito ayuda" card, since the button is hidden behind HELP_BUTTON_ENABLED.

## Tests

- Unit: button tests for the raised secondary and sizes; time tests now expect 24h.
- e2e: card locators moved from `.rounded-2xl.bg-bg-card` to `[data-slot="card"]` (same intent: the card that contains the text).
