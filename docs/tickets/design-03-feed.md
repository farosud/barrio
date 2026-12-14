# design-03: feed (mockup 04)

## Scope
- Day strip: the next 7 days in one 7-column row that always fits (no scroll), a dot per plan (max 3), the chosen day in white; tapping it again goes back to the whole week. The "todos" day chip is gone.
- One format row (todos / presencial / online) as link chips (no more button-inside-link).
- Header: community pill with bell and avatar on the same row (CommunitySwitcher gets a trailing slot); the subtitle and the bottom "proponé un plan" button are gone (the tab bar has proponer).
- Hero card for the top pick: CSS gradient cover per event type (lib/events/cover-style.ts), "para vos" label (never a percentage), title, one meta line, reason line, "voy" pill.
- Compact rows: gradient thumbnail, title, one meta line, one reason line, "voy" pill (components/feed/rsvp-pill.tsx). Answered plans show "vas ✓" / "en espera" / "quizás" linking to the plan, so a stray tap never cancels a spot.
- Socials nudge: one compact row with "sumar" and a 44px × to dismiss.
- Leftovers: tab bar on /profile/notifications; 44px tap targets for chips (::after hit area), segmented tabs (h-11), chip inputs and radios/checkboxes (::after hit area).

## Acceptance
- 390px: strip shows 7 days without horizontal scroll; no element overflows.
- Feed list keeps a reason line on every card and no % anywhere (e2e rsvp-feed).
- "voy" on a row RSVPs going and survives reload.
