# Fix list

Defects in this repository's code, config, scripts, or tests that a change would prevent.
Sessions do not load this file. `lessons show` prints how many items are open, and consolidation
works them.

One line per item, newest at the bottom: `- YYYY-MM-DD · bluepath-frontend-ts · defect · done when`. Record one
with `lessons fix . "<defect>" "<done when>"`. A repeat bumps its ×N count. Once the done-when
check exists, close the item with `lessons close <id> --by "<what fixed it>"`.

## Open

- 2026-11-16 · bluepath-frontend-ts · Faded legend and key text (`#62729a`) reaches 3.54:1 contrast through the 85% white overlay over the darkest shade, below WCAG AA's 4.5:1. · A contrast check measures at least 4.5:1 for `--color-legend-faded` over every state shade and the map's land color through the 85% white overlay.
- 2026-11-19 · bluepath-frontend-ts · Safari's automatic `tel:` link around the footer phone number in `components/Footer.tsx` before hydration causes a React hydration mismatch. · Safari loads `/` without hydration errors from served HTML that includes a `format-detection` meta tag with `telephone=no`.
- 2026-11-19 · bluepath-frontend-ts · Including the map root as an item in the verify-site skill's `overlap.sh` example causes false overlap reports for every overlay. · After the verify-site skill's `overlap.sh` example matches `features/map-overlap.md`, running the example on `/projects/` reports no overlaps.
- 2026-12-11 · bluepath-frontend-ts · Degrees-to-radians conversion appears four times in `lib/mapProjects`: `radians` helpers in `search.ts` and `inset.ts`, plus inline expressions in `camera.ts` and `stateShape.ts`. · A source scan finds exactly one `Math.PI) / 180` conversion in `lib/mapProjects`, inside an exported `radians` helper.
- 2026-12-11 · bluepath-frontend-ts · After D-62 gave case studies their own template, `ArticleView`'s `kind` prop only receives `'news'`. · After `ArticleView` replaces its `kind` prop with `'news'` arguments to the transition-name helpers, the `ArticleView` tests pass.
- 2026-12-11 · bluepath-frontend-ts · The category legend can omit new map categories that only shade states or separate them from the other categories. · A map rendering test rejects category legends that omit categories that only shade states or separate those categories from other categories.
