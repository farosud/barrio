# ux2-04: wizard step 3 shows all three access options

## Problem
On "¿quién puede entrar?" (390x844) the preview card with its 80px cover banner sat above the options. The three choices were pushed under the pinned "seguir" button: "solo con invitación" was hidden with no hint to scroll, and the square-cornered banner looked off inside the rounded card. Mockup 12 shows the three options first and a compact preview below.

## Change
- `CommunityPreviewCard` gets a `compact` variant (color tile with the community's initial, name, link on one row).
- Step 3 renders the options first and the compact preview after them. Steps 2 keeps the full card.
- Measured at 390x844: the last option now ends at 419px, the pinned button starts at 562px.

## Not in this PR
Step 4's 0-5 chips are 34px to the eye and 44px to the finger (the Chip hit area), as the spec says.
