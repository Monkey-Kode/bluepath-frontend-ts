# Build the county lines

`public/maps/us-county-lines.geojson` holds the borders between counties in the same state, in
the lower 48. The projects map draws them as thin lines once it zooms in (AC-2.15, D-58).
`lib/mapProjects/outlines.test.ts` checks the file.

Rebuild it only when the Census Bureau publishes a new year or the map needs different detail.

## Source

The source is the Census Bureau's 2024 cartographic boundary file for counties at 1:20,000,000.

- URL: `https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_20m.zip`
- Size: 900,230 bytes
- SHA-256: `c9a54fd95422436b8822e0b070a45a9bc3de08eb13f943cdba66e7a9c2a135ff`

Download it into a new, empty folder outside the repository. Then check the hash and unzip it.

```sh
mkdir -p ~/tmp/census-county && cd ~/tmp/census-county
curl -fsSLO https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_20m.zip
shasum -a 256 cb_2024_us_county_20m.zip
unzip -d shp cb_2024_us_county_20m.zip
```

## Build

Run this from a different folder, such as the repository root. Replace `SHP` with the path to
the unzipped `cb_2024_us_county_20m.shp`. `pnpm dlx` runs mapshaper without adding it to the
lockfile.

```sh
pnpm dlx mapshaper@0.7.101 -i SHP name=counties \
  -filter '["02","15","72"].indexOf(STATEFP) == -1' -proj wgs84 -simplify dp interval=4000 keep-shapes \
  -innerlines where='A.STATEFP == B.STATEFP' \
  -dissolve \
  -each 'county = true' -filter-fields county \
  -o public/maps/us-county-lines.geojson format=geojson rfc7946 precision=0.001 force
```

Then run `pnpm exec vitest run lib/mapProjects/outlines.test.ts`.

On Dec 4, 2026, the command kept 3,109 of the 3,222 counties. It gave a file of 249,842 bytes, or
77,464 bytes with gzip at level 9. Netlify serves it with brotli.

## Choices

- **Alaska, Hawaii, and Puerto Rico are left out.** Alaska and Puerto Rico are off the map. Hawaii's
  counties are islands, so the Hawaii inset needs no lines between them.
- **Only borders inside a state.** `-innerlines where='A.STATEFP == B.STATEFP'` keeps a shared edge
  only when both counties sit in the same state. The state outlines already draw the borders
  between states.
- **One feature.** `-dissolve` joins every line into one MultiLineString with `county: true`, so
  the map styles and toggles a single feature.
- **Douglas-Peucker at 4,000 m.** This matches the state outlines, so the lines meet the state
  borders closely. It keeps the file under the 100 KB compressed budget in NFR-008.
- **The map loads the file late.** The file is four times the size of the state outlines. The map
  fetches it only the first time it zooms in far enough to show the lines (NFR-008).
