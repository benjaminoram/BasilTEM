# BasilWET hygrothermal analysis

A single-page web app that simulates heat, moisture and mould growth hour by hour through walls, roofs and floors. It follows the method of BS EN 15026:2023.

**Open the app:** https://benjaminoram.github.io/BasilWet/

## What it does

- Guided setup in seven steps, with prompts and sensible defaults.
- 121 constructions, 163 materials and membranes, and 76 climates. Hourly EPW weather files can be loaded.
- Mould index (VTT model), condensation, timber moisture, moisture balance and U-value (BS EN ISO 6946), with suggested fixes.
- Rainscreen walls, with heat loss through “helping hand” cladding brackets added to the U-value (BR 443, clause 4.8.5). They are listed under “Rainscreen on helping hand brackets” in every list of walls, which can be filtered by type.
- Masonry wind posts in cavity walls, by type, steel and spacing (BR 443, clause 4.8.4). Heat loss and the cold spot of angle and channel posts come from a two-dimensional calculation for the wall in use.
- Saved analyses, JSON export and import, daily CSV results and a calculation report.

Everything runs in your browser. Saved analyses stay on your device unless you export them. The page font is loaded from Google Fonts.

## Limits

- It works in one dimension, through the plain area of the element. Corners, joist ends and window reveals need a 2D or 3D study.
- Bracket heat loss values are typical published figures. Use the supplier's 3D calculation (BS EN ISO 10211) for your wall. The cold spot behind a bracket is an estimate, and is not given for insulated frames.
- Wind posts are modelled as a 6 mm angle or a 4 mm channel with 60 mm flanges, with insulation fitted tightly against them. In a filled cavity the flange stops 10 mm short of the outer leaf. Gaps beside a post raise the heat loss.
- It was written from public summaries of BS EN 15026:2023, not the full standard. Check it against the standard before relying on it for compliance.
- Preset weather is generated from climate averages, and material values are typical. Use a local weather file and manufacturers' data for final design.

## Development

There are no build dependencies. The app is `index.html`, which `build.sh` makes from `src/`. Edit `src/`, never `index.html`.

| File | Contents |
| --- | --- |
| `src/engine.js` | Simulation, weather, mould model and benchmark |
| `src/data.js` | Materials, constructions, rooms, exposure and climates |
| `src/weather.js` | Weather background of the header and navigation |
| `VERSION` | Release number, date and checksum of `src/`. `build.sh` writes it |
| `src/app.js`, `app.css`, `head.html`, `body.html` | Interface |
| `src/logo.svg` | Header logo, built into the page |
| `icons/`, `manifest.webmanifest` | Browser tab and home screen icons |
| `tools/` | Scripts that built the climate data. Kept for reference |

```sh
./build.sh
node tests/engine.js          # benchmark and weather checks
node tests/constructions.js   # runs every construction, or only the ids you name
node tests/ui.js              # browser test, needs Playwright. Add general, old, sky, brackets or posts to run one part
node tests/regressions.js     # one browser check for each fault fixed so far
```

## Publishing

GitHub Pages serves the `main` branch from the root folder, so each push to `main` updates the site.

The version label at the top right goes up by one, with the day's date, whenever `src/` has changed since the last commit. Run `build.sh` before each commit and commit `VERSION` with it.

## Climate data

Temperature, humidity and wind come from NOAA GSOD stations, 2010 to 2019. Rain and sun come from NASA POWER.
