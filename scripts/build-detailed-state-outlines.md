# Build the detailed state outlines

`lib/mapProjects/us-states-detailed.geojson` holds a finer outline of each state on the map. A
case study page draws one state large beside its stats, with a pin at the project (AC-5.3, D-62).
The projects map's file, `public/maps/us-states.geojson`, is too coarse for that. It gives
Massachusetts 52 points, which flattens Cape Cod and drops the Elizabeth Islands.

The server build bundles the file as JSON, through the `*.geojson` rule in `next.config.ts`.
`lib/mapProjects/serverOutlines.ts` loads it, and its `server-only` import keeps it out of the
browser's code. The file sits outside `public/`, so the site doesn't serve it.

Rebuild it only when the Census Bureau publishes a new year or the drawing needs different detail.

## Source

The source is the Census Bureau's 2024 cartographic boundary file for states at 1:500,000.

- URL: `https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip`
- Size: 3,242,450 bytes
- SHA-256: `3e81cbb6cf5f60d9b01ef3e730afa14d61ce5f784252a0b33a696135e71447bc`

Download it into a new, empty folder outside the repository. Then check the hash and unzip it.

```sh
mkdir ~/tmp/census-state && cd ~/tmp/census-state
curl -fsSLO https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip
shasum -a 256 cb_2024_us_state_500k.zip
unzip -d shp cb_2024_us_state_500k.zip
```

## Build

Run this from the repository root, `bluepath/`. Replace `SHP` with the path to the unzipped
`cb_2024_us_state_500k.shp`. `pnpm dlx` runs mapshaper without adding it to the lockfile.

```sh
pnpm dlx mapshaper@0.7.101 -i SHP name=states \
  -filter '!["PR","AK","VI","GU","MP","AS"].includes(STUSPS)' \
  -proj wgs84 -simplify dp interval=200 keep-shapes \
  -erase bbox=-180,18,-161,30 \
  -rename-fields name=NAME -filter-fields name \
  -o bluepath-frontend-ts/lib/mapProjects/us-states-detailed.geojson \
  format=geojson rfc7946 precision=0.001 force
```

Then run `pnpm exec vitest run lib/mapProjects/stateShape.test.ts` from `bluepath-frontend-ts`.

On Dec 11, 2026, the command without the `-erase` step gave a file of 799,591 bytes. Mapshaper
reported that it repaired 3 intersections. Massachusetts came out with 29 polygons and 895
points.

The `-erase` step came later that day, after the download was gone. It ran on that file instead:

```sh
pnpm dlx mapshaper@0.7.101 -i bluepath-frontend-ts/lib/mapProjects/us-states-detailed.geojson \
  name=states -erase bbox=-180,18,-161,30 \
  -o bluepath-frontend-ts/lib/mapProjects/us-states-detailed.geojson \
  format=geojson rfc7946 precision=0.001 force
```

The result is 798,857 bytes, or 213,711 bytes with gzip. Hawaii went from 19 polygons to 12. Every
other state kept the same polygons and points. Mapshaper listed some states' polygons in a new
order, which draws the same. A rebuild from the download may order them differently again.

## Choices

- **The same states as the projects map.** The filter keeps the 50 states and DC, less Alaska,
  as `MAP_STATES` in `lib/mapProjects/outlines.ts` does (D-54). The test checks the file against
  `MAP_STATES`.
- **Douglas-Peucker at 200 m.** A case study draws the state's longer side at 288 CSS pixels on a
  tablet or wider. On a 2x screen, each pixel then covers about 510 m of Massachusetts, so 200 m
  stays under half a pixel. Each pixel covers about 170 m of Rhode Island, so its edges can move
  about a pixel. At 100 m the file grows to 1.4 MB.
- **DC draws coarse.** DC's longer side is 23 km, so each pixel covers about 40 m, and DC keeps
  only 17 points. If a case study ever sits in DC, rebuild DC alone at a finer interval.
- **Small islands stay.** `keep-shapes` stops simplification from deleting islands such as
  Nantucket and Martha's Vineyard.
- **Hawaii keeps only its main islands.** The Census file adds the Northwestern Hawaiian Islands,
  out to longitude -178. They would stretch Hawaii's drawing so far west that the main islands
  fill only its right fifth, under the pin. The `-erase` box covers longitudes -180 to -161 and
  latitudes 18 to 30 north, which hold no other state. The projects map's file and its Hawaii inset
  leave those islands out too.
- **No mask.** The case study draws one state alone, so the file needs no mask feature.
- **Coordinates keep 3 decimal places, about 100 m,** as the projects map's file does.
