# ux2-03: panel stat tiles line up

## Problem
The four tiles on the panel home pushed their label and note to the bottom (`justify-between`). When one tile's note wrapped to two lines ("planes esperando tu OK") and its neighbour's didn't ("pendientes"), the two labels in the same row sat at different heights, so the grid looked ragged (second organizer/admin pass).

## Change
Number on top, then label and note directly under it with a fixed gap. Labels in a row now share a baseline; tiles keep their 116px minimum height.
