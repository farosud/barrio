# Ticket design-08a — organizer panel home and approvals queue

**Status:** in review. Branch `ticket/design-08a-panel-home-queue`. Styling and layout only; the panel counts and queue data come from the same services as before.
**Why:** mockups 09 and 10, and the admin tester report ("the panel home hides what needs attention", "the queue is a wall of text").

## What changed

- **Panel home**: four stat tiles (`StatTile`): para aprobar, solicitudes (when the community takes requests or has pending ones), tandas, miembros (reportes takes the fourth slot when there are no requests). Each is a number, a label and a one-line status, and the whole tile is a link.
- A "para atender" list with one row per thing that needs a person (plans waiting, people asking to enter, open reports), each with a button; reportes and invitaciones as list rows; "últimos movimientos" as a quiet list with an empty state.
- The page title is "panel de <comunidad>" (was "panel" plus a caption saying the same).
- **Approvals queue**: each card has a gradient tile for the plan type, a 17px title, and a one-line note field (it grows as you type) with the "obligatoria" rule as text under it. The three buttons stay in an equal grid.

## Not in this PR

Members, ajustes, solicitudes, tandas, invitaciones, reportes and the community wizard (design-08b). A bar chart for attendance (no data source yet).
