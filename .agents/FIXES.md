# Fix list

Defects in this repository's code, config, scripts, or tests that a change would prevent.
Sessions do not load this file. `lessons show` prints how many items are open, and consolidation
works them.

One line per item, newest at the bottom: `- YYYY-MM-DD · bluepath-frontend-ts · defect · done when`. Record one
with `lessons fix . "<defect>" "<done when>"`. A repeat bumps its ×N count. Once the done-when
check exists, close the item with `lessons close <id> --by "<what fixed it>"`.

## Open

- 2026-11-16 · bluepath-frontend-ts · Faded legend and key text (#62729a) drops to about 4.07:1 over shaded states through the 85% white overlay, below WCAG AA 4.5:1. · A contrast check of --color-legend-faded composited over each state shade and the map's land color measures at least 4.5:1.
- 2026-11-19 · bluepath-frontend-ts · Safari turns the footer phone number in `components/Footer.tsx` into a `tel:` link before hydration, so React reports a hydration mismatch. · The served `/` HTML includes a `format-detection` meta tag with `telephone=no`, and Safari loads `/` without a hydration error.
- 2026-11-19 · bluepath-frontend-ts · The verify-site skill's `overlap.sh` example lists the map root as an item, so every overlay reports a false overlap. · The skill's `overlap.sh` example matches `features/map-overlap.md`, and running the example on `/projects/` reports no overlaps.
- 2026-11-30 · bluepath-frontend-ts · Without state outlines, `mapLayer.ts` still moves Hawaii markers and ZIP flights into the undrawn inset, so they land in open ocean. · A mapLayer test with null outlines finds the Honolulu marker at its real position.
