# ux2-02: organizer links and buttons reach 44px

## Problem
The second organizer/admin pass (390x844, Playwright) measured these touch targets under 44px:
- "volver a la semana" (solicitudes, tandas) and "ver todas las invitaciones" (tandas): 20px.
- Member names in panel > miembros: 22px.
- "revisar" / "ver" buttons in the panel's "para atender" list: 36px.
- The plan title link on each card of the approvals queue: 20px.

## Change
- Footer links are `min-h-11` rows. The three panel row buttons use the 44px `md` button size.
- Member names and the queue title keep their look; an `::after` hit area (same trick as Chip) extends the tap target to 47-49px.
- Measured with `elementFromPoint` above and below each link: 49px, 47px, 44px, 44px, 44px.

## Not in this PR
Inline links inside a sentence (the proposer's name, the report target): WCAG 2.5.8 exempts them.
