# ux2-06: the plan skeleton matches the plan page

## Problem
`PlanSkeleton` (the loading state of /c/[slug]/events/[id]) still drew the pre-#106 layout: a 256px image band inset by the page padding, a title and three lines. The real page has a full-bleed 300px hero with back and "..." buttons, chips, a two-line title and the host line, then a 2x2 facts card, who is going and the main button. On a slow connection the page jumped when it loaded (known leftover from the first pass).

## Change
`PlanSkeleton` mirrors #106: hero (min-h 300, safe-area top padding, round back/"..." placeholders, chips, two title lines, host row), facts card in a 2x2 grid, attendee avatars, description block and a full-width button, plus the decorative tab bar.

Side by side with the real page at 390x844: /workspace/barrio-qa/ux-1214/retest/admin/before-after/pr-plan-skeleton.png (left: skeleton, right: real plan).
