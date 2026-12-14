# Ticket design-05 — Welcome, sign-in/up, password reset and onboarding

**Status:** in review. Branch `ticket/design-05-welcome-auth-onboarding`. Follows design-01 (#80) and design-02 (#87).
**Why:** the redesign plan's PR-5. The first screens a new person sees were a small card on black with 24px titles, orange-outline chips, browser-English validation bubbles and a single thin progress line. The member, host and organizer testers all flagged it (ux-1214 reports: "doesn't look like mockup 01/02").

## What changed

- **Welcome** (`app/welcome`, `components/auth/welcome-scene.tsx`): mockup 01 — full-bleed warm CSS scene (no photo yet, per spec), lowercase "barrio" wordmark, "tu comunidad, fuera de la pantalla", one white pill (Google when it's enabled, otherwise "usar email y contraseña") and one charcoal pill, and a 44px "iniciá sesión" link. An invite carried in the URL says so.
- **Sign-in / sign-up / forgot / reset / verify** (`components/auth/auth-shell.tsx`): no card, a back arrow, a 40px lowercase title, 52px fields, 44px link rows, and the same warm glow as the welcome scene.
- **Spanish validation** (`components/ui/form-validation.tsx`): `<ValidatedForm>` replaces the browser's English bubbles ("Fill out this field") with messages under each field. `TextField` shows them; the server still validates everything.
- **Sign-up checkboxes**: the global 22px custom checkbox inside a 44px tap row.
- **Onboarding** (`components/onboarding/onboarding-shell.tsx`): segmented progress (one 3px segment per step), "← atrás" and "n de 10" ("último paso" on review and picks), a 40px (34px for long questions) lowercase question, answers straight on the page (no card), 44px white-when-selected chips, and a bottom-pinned "seguir →" that clears the iPhone home indicator (`components/ui/sticky-cta.tsx`). Optional screens say "opcional" and offer the skip under the main button.
- **Agent paste** (`app/onboarding/agent`): mockup 03 — prompt card with "copiar prompt" / "ver completo", clear copy that it's optional and an alternative to typing it all, and the result shown as a frosted "lo que tu agente dijo de vos…" card with highlighted keywords.
- **Review**: sections with a headline and a 44px "editar", white answer chips with ×, and a line saying × removes.
- **Picks / "dale, ya casi"**: restyled; the unverified-email screen now has "ingresar código" and "cerrar sesión" instead of no button.

## Copy fixes from the member/organizer reports

- Forgot password said the link lasts 30 minutes; it lasts 15.
- Forgot and reset password had no way back to sign in; both have "volver a iniciar sesión".
- A wrong password cleared the email field too; the email now comes back filled.
- "grupos chico" on the review screen is now "grupos chicos" (and mediano/grande).
- An X username over 15 characters says so instead of the generic "revisá el usuario".
- The agent step no longer says "lo usamos en lugar de preguntarte todo" after every question was already answered.
- Verify has "¿te equivocaste de email? empezar de nuevo".

## Not in this PR

- Moving the agent step to the start of onboarding so it can really replace the questions (a flow change; needs Emi's call).
- The email-code dead end on the preview (no mail sender yet).

## Tests

- Unit: `ValidatedForm` messages (Spanish, cleared on change, no action call), segmented `ProgressBar`, review labels.
- e2e: the welcome heading assertion in the two sign-out specs and "grupos chicos ×" in the onboarding spec.
