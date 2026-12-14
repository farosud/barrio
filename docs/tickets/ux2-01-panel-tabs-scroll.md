# ux2-01: the panel's current section is always in view

## Problem
On a phone the organizer panel's eight section pills scroll sideways. Opening `miembros`, `invitaciones`, `tandas` or `ajustes` left the white "you are here" pill cut off at the right edge, so it looked like no section was selected (found in the second organizer/admin UX pass, 14 dec).

## Change
- `SegmentedControl` is a client component that scrolls its track so the current pill is centered on mount (`scrollLeftToCenter`, clamped to the track).
- Unit tests for the clamp math and for the on-mount scroll.

## Not in this PR
Any change to the pills' look, order or labels.
