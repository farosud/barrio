# ux2-07: tandas inputs look like inputs

## Problem
On /c/[slug]/tandas every text input (nombre, etiqueta, tamaño, día, hora) used `SELECT_CLASS`, so each carried a dropdown chevron. On a tanda card the reschedule row squeezed day, hour and "cambiar fecha" into one line and the placeholders were clipped to "d" and "h" (390px). "sumar" next to a link dropdown had no visible context.

## Change
- Text inputs use `FIELD_CLASS`; only the invite `<select>` keeps the chevron.
- Reschedule: day and hour side by side, "cambiar fecha" full width underneath.
- The attach row gets a one-line label: "o sumá un link que ya tenías".
- Accessible names unchanged (e2e/waves.spec.ts untouched).
