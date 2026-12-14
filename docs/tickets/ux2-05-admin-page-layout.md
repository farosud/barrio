# ux2-05: /admin reads like the rest of the app

## Problem
The platform admin page (second organizer/admin pass, 390x844 and 1440x900) was the one screen the redesign had not touched:
- Every community and every search hit carried its own empty "motivo" field and a "suspender" button, so five communities were five screens of empty inputs.
- No back arrow; on desktop a 560px column with plain text.
- Empty states were one grey sentence; status pills were hand-rolled; community and report links were 17px tall; "1 reportes abiertos".

## Change
- BackBar to the app root, a summary line under the title ("6 comunidades · 4 reportes abiertos").
- Suspending (community and person) sits behind a 44px "suspender …" row (`<details>`); lifting a suspension stays open because it is the only action then.
- `EmptyState` for no communities, no open reports and no search hits; `Badge` for activa/suspendida; proper plurals; 44px hit areas on the community and report links; a 720px column on desktop.
- e2e/admin.spec.ts opens the disclosure before filling the reason.

## Not in this PR
The mockup 20 console (sidebar, stat tiles, charts): a product decision, see the report.
