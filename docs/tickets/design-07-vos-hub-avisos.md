# Ticket design-07 — vos hub, profile editing, notification settings and avisos

**Status:** in review. Branch `ticket/design-07-vos-hub-avisos`. Follows design-01 (#80) and design-02 (#87).
**Why:** the redesign plan's PR-7. "vos" was one long page: a form for every part of the profile stacked on top of each other, then links, then sign out. The notification settings were rows of "activado / desactivado" text buttons, and /avisos had no day grouping or empty state (ux-1214 reports; mockups 14 and 15).

## What changed

- **vos hub** (`app/profile/page.tsx`): a 96px avatar with name and zone, the member's interests as chips, a "tu resumen" card, then sections: **tu perfil** (with a completion bar while under 100%), **tus comunidades** (avatar tile, role, "invitar gente", "crear una comunidad"), **organizar** (only for people with a role: panel, para aprobar, solicitudes, tandas), **ajustes** (avisos with an unread badge, configurar avisos, calendar, agent access, hidden, blocked, reports, download my data, help, conduct), then "cerrar sesión" and "eliminar mi cuenta".
- **Edit screens** (`app/profile/editar/[section]`): datos, redes, intereses, zona, disponibilidad and privacidad each get their own small screen reusing the same server actions; saving returns to the hub with the "guardado" notice. Networks visibility and the scout-suggestions opt-in are now switches. The reliability card lives under "qué ven los demás".
- **Notification settings** (`app/profile/notifications`): digest preview first, then one row per kind of aviso with three real switches (app / email / push). New `Toggle` component (`role="switch"`, 51×31 or 44×26, shows the flipped state while the action runs). Kinds without an email show a dash and "sin email para este aviso" for screen readers.
- **avisos** (`app/avisos`): grouped under hoy / ayer / the day, unread notices lit (dot, bold, card) and read ones quiet, a gear link to the settings, and an empty state with "ver la semana".
- **New shared pieces**: `Toggle`, `ListRow`, `Avatar`, `EmptyState`, `HubSection`, `lib/profile/summary.ts`, `lib/notifications/day-groups.ts`, `lib/profile/sections.ts`.

## e2e

Switch selectors moved from `getByRole("button", { name: /… en la app: activado/ })` to `getByRole("switch", { name: /… en la app/, checked: true })` in avisos, digest, push and announcements specs. Links "configurar avisos" / "ver tus avisos" lost the arrow.

## Not in this PR

- Feed and plan detail (another designer).
- `viewportFit: "cover"` is not set in the root layout, so safe-area insets are 0 on iPhone.
