# design-10: polish, accessibility and desktop

## Scope
- Desktop (>= 1024px): the bottom tab bar becomes a left sidebar (same nav, data-app-nav), the content column is centered at 640px, organizer screens (panel, aprobar, solicitudes, tandas, and the panel sections) are wrapped in [data-wide] by a segment layout and get a 1080px, two-column main. Rules live in app/polish.css; below 1024px nothing changes.
- Focus: one zero-specificity focus-visible ring for links, buttons, summaries and fields (components' own rings still win).
- prefers-reduced-motion: animations and transitions are cut to ~0 globally.
- Names: the plan page's report and cancel textareas and the queue note textarea got aria-labels; summary and host buttons on the plan page are 44px.
- Page titles: root title template "%s · barrio" plus a title for every segment (layout.tsx with metadata) and the feed.
- Not-found (#101 copy) is a centered screen with a gradient tile and a primary "volver al inicio" button.
- Plan: "la dirección aparece cuando confirmás" is a one-line 12px note with a lock icon.
- Feed: the socials nudge moves under the top pick so the hero's "voy" clears the tab bar on a 390px-wide screen; hero chips use a darker scrim (contrast).

## Contrast (tokens, WCAG AA 4.5:1 for text)
text-primary 15.7+ on every surface; text-sub 5.6+; text-muted 4.6 on bg-raised, 5.2 on bg-card, 5.7 on bg-base; accent-warm, accent-reason, highlight, success, warning 7.4+; danger 5.6+; glass-ink on glass 11.3. Only white on accent-warm fails (2.1), so no white text sits directly on that orange (chips use a dark scrim, the 404 tile uses a darker orange).

## Not in this PR
Mobile styling of organizer screens and loading states (design-08/09) and the propose form (design-06).
