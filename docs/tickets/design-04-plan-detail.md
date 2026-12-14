# design-04: plan detail (mockup 05)

## Scope
- Full-bleed hero: uploaded cover or a CSS gradient per plan type, back and "⋯" floating on top, type / format / "también en luma" chips, big title, host line with avatar.
- Key facts card (cuándo, dónde, cupo, tipo) replaces the badge row and loose lines; the address note lives under "dónde".
- "quién va" as overlapping 44px avatars (each links to the person, where report/block lives) plus "van X, Y y N más".
- Reason card as the light frosted card; description below.
- One primary action: until the member answers, quizás / voy are pinned above the tab bar ("voy" is the white primary button). After answering it sits inline.
- The pile of underlined links and disclosures moves into a "más opciones" bottom sheet (components/ui/action-sheet.tsx): calendar, no me interesa, menos de esto, ocultar planes de quien organiza, cancelar plan, reportar este plan, reportar o bloquear a quien organiza, bloquear, importado de.
- Host tools in one "tu plan" block: editar plan, proposal status, scout summary, check-in, feedback aggregate, co-hosts. The host summary (feat/host-plan-summary) is styled inside this block.
- Ticket, help and feedback entry points as tappable rows.

## Acceptance
- No underlined text links left in the plan body at 390px; nothing overflows.
- e2e: cancel and report flows open "más opciones" first (same intent).
