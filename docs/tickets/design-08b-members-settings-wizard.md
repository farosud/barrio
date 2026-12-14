# Ticket design-08b — members, ajustes, requests, waves, invites, reports and the community wizard

**Status:** in review. Branch `ticket/design-08b-members-settings`. Follows design-08a. Styling and layout only; every server action and query is unchanged.
**Why:** mockups 11, 12, 22 and the admin tester report (native radios in ajustes, blank-looking member rows, a card-in-a-card wizard with "seguir" below the fold).

## What changed

- **Members** (`panel/miembros`): rows with an `Avatar`, name, role and join date, a warning `Badge` for suspended members, and "gestionar" as a 44px disclosure that opens the same forms as before in a bordered panel. Search is one row (field + button). Removed members are rows too, and "no encontramos a nadie" is an empty state.
- **Ajustes** (`panel/ajustes`): new `RadioCard` (a tappable row with the radio at the right and a white border when chosen) for who can enter, host-promotion mode and invite limits; new `SwatchRadio` (tap the color, white ring) for the community color; the CSV exports are list rows.
- **Solicitudes**: a card per person with avatar, the date they asked, their answer in its own block and two equal buttons; empty state; the question field uses the shared field style.
- **Tandas**: waves first (status badge, progress bar of joined / size), "nueva tanda" below them.
- **Invitaciones / reportes**: equal buttons, status badges, empty states.
- **Community wizard** (`comunidades/nueva`): same shell as onboarding (segmented progress, "atrás", 40px title, no card), "seguir" pinned at the bottom (`StickyCta`), larger access-mode rows, done screen restyled.

## Not in this PR

The propose form and the feed / plan detail (other designers). Desktop layout.
