# BasilTEM hygrothermal analysis

A single-page web app that simulates heat, moisture and mould growth hour by hour through walls, roofs and floors. It follows the method of BS EN 15026:2023.

**Open the app:** https://benjaminoram.github.io/BasilTEM/

## What it does

- Guided setup in seven steps, with prompts and sensible defaults.
- 124 constructions, 164 materials and membranes, and 76 climates. Hourly EPW weather files can be loaded.
- Every design is tested facing north, east, south and west, each with normal and high indoor moisture, unless you choose fewer. The pages open on the worst case, and a table shows the verdict of all of them. Flat roofs and floors are tested with both moisture loads only.
- Twelve small graphs of temperature and dew point, one for each month. Walls have outside on the left. Roofs and ceilings are drawn as they are built, with outside at the top, and floors with the room at the top, in the graphs, pictures and lists of the layers. The small sections on the cards of the library have outside on the left. A thick red ring marks each place where condensation is likely: the air is saturated for 24 hours or more in that month. With studs, the graphs show the line with the higher risk, beside a stud or between them, and say why.
- Mould index (VTT model), condensation, timber moisture, moisture balance and U-value (BS EN ISO 6946), with suggested fixes. The simulation runs for 3 to 10 years, until the yearly cycle repeats and no insulation is still gaining 10 g/m² of water a year. Insulation that still is at the end, and holds over 100 g/m², gets a warning.
- Studs, rafters and joists, in timber or steel: a two-dimensional simulation of heat and moisture across one of them, with mould, condensation and timber moisture along its edges. The section drawing shows the studs, with temperature and dew point between them and beside one. They can start inside a layer, such as 20 mm from its cold side, and stop before its room side: the Build-up page has both distances and a picture of them, and splits the layer. Steel studs also get their U-value from a two-dimensional calculation.
- Rainscreen walls, with heat loss through “helping hand” cladding brackets added to the U-value (BR 443, clause 4.8.5). They are listed under “Rainscreen on helping hand brackets” in every list of walls, which can be filtered by type.
- Masonry wind posts in cavity walls, by type, steel and spacing (BR 443, clause 4.8.4). Heat loss and the cold spot of angle and channel posts come from a two-dimensional calculation for the wall in use.
- Chimney stacks through a ceiling or roof: a three-dimensional steady calculation (BS EN ISO 10211 method) of the heat conducted by the masonry and of the coldest surface beside the stack, for closed, vented, open and filled flues. Mould is then followed there hour by hour.
- Junctions: ψ-value, coldest surface and mould risk where walls meet windows, doors, floors, roofs, parapets, lower roofs, roof terraces, dormers, mansards and each other, from a steady two-dimensional calculation (BS EN ISO 10211, with the conventions of BR 497). Each detail follows the build-ups of the set, has a drawing of materials and temperatures, and lists changes that would help. With the length of each junction the extra heat loss is added up.
- A junction can be edited in [basilcad](https://basilcad.com/) and brought back. Edit in basilcad opens it there as a new drawing, and Send to BasilTEM there replaces the detail here. Between two apps on a phone's home screen it is copied and pasted, and files (.json or .basil) work too. Each piece of material is one closed shape. The type of a shape names its material, and a type such as “Cork board, λ 0.04” makes a new one.
- basilcad can show the results live in one of its palettes: this app at `#panel`, which gets the drawing after each edit. The results of each drawing and detail, the moisture check included, are kept while the page stays open, and a check goes on while another detail is shown, so going back to one shows them again. A junction from here is calculated with its own build-ups. Any other section is a detail of its own: the type of each closed shape gives its material, also from a plain name such as “Brick” or “walls-insulation”, and can be given another in the palette. Then tap the air that is the room, and ψ, the temperature factor and the coldest surface follow. It has four tabs. Build-up lists the layers from outside to the room: a tap on one selects its shapes in the drawing and offers materials, for all shapes of the type or only for those selected, and membranes, studs and joists are set there too, with a picture of where the studs sit in the depth of the wall. Studs and joists belong to one wall, roof or floor of the detail, and others that look the same can have different ones or none. Insulation that runs past a floor as one shape is one object. A floor that goes on between rooms, such as one over a passage, can be pointed at: select the airspace or insulation in it and tap Joisted floor or roof. It then gets the usual joists, which can be changed, its part over the open air is taken off as a plain floor and is checked for moisture, and its airspace counts as still air however deep it is. An upright airspace becomes a stud wall in the same way. A line or polyline that is selected in the drawing can be set as a membrane there. It counts in the moisture check where it runs along a face of a layer, over at least half of a plain part; a type such as “VCL” or “Breather membrane” makes a line one by itself. A membrane on the room side of the insulation can be marked as sealed airtight, here and on the Build-up page: room air then leaks into that element as in a building with q50 = 0.6, whatever the airtightness of the whole building. The ⓘ beside ψ, the factor, the coldest surface and each U-value explains the figure, with what it means for this detail. Heat has the picture, where the air of a room and the sides that go on are marked. Moisture simulates the plain walls, roofs and floors beside the detail, and mould on its coldest surface, with a verdict for each condition, the monthly graphs and changes that could help. Once the check is out of date, its mark on the tab turns grey and a tap on it checks again. Set-up has the place, room, directions, shelter, rain and airtightness. A plain part can be opened in the whole app as a build-up. basilcad can also ask for the picture of the temperatures, the report tables and the moisture graphs of a detail, which it puts on its sheets. Nothing is stored here.
- A caution notice about accuracy and the knowledge needed. It opens on the first visit until it is accepted, then stays behind the warning icon in the header.
- Sets of build-ups, such as all the walls of one building. Each build-up has a location, a short name and a build-up name. The menu in the header switches between those of the open set and opens other saved sets.
- The results page draws the section, with palettes round it for the layers, result, checks, charts and suggested changes, as in basilcad. On a wide screen they fold and can be dragged. On a phone they come out of a dock at the bottom edge.
- Layers can swap places or material on the Build-up page.
- The Compare page swaps one layer for up to seven other materials or thicknesses, or leaves it out, simulates every version in each tested condition and ranks them by the worst. The check along studs is made in that worst condition only. Any version can replace the build-up or join the set.
- JSON export and import of sets and single analyses, daily CSV results and a calculation report.

Everything runs in your browser. Saved sets stay on your device unless you export them.

## Limits

- It works in one dimension through the plain area of the element, and in two dimensions across studs, rafters and joists, which are taken as tightly insulated. Moisture at corners, joist ends, sole plates and window reveals needs a separate 2D or 3D study. The Junctions page covers their heat loss and mould on the room surface.
- The junctions are typical details, unless you draw them in basilcad. The drawing of a junction made here holds level and upright edges only, so junctions with sloping layers cannot be drawn yet: eaves of a cold loft or a pitched roof, mansard slopes with a dormer or parapet, and corners other than 90°. Closed gaps in a drawing count as still air. A layer that stops short of the frame goes on to it, and where the layers at the frame differ from the build-up, ψ includes the step. Studs are spread evenly through their layer, voids and lofts count as outdoor air, and wall ties, fixings and air leakage are left out. Points where three junctions meet (χ-values) are not calculated. The SAP 10.2 values shown for comparison were copied from a secondary source.
- A detail drawn from scratch in basilcad can have shapes of any outline: stepped, splayed, sloping or curved, with free ends and openings. Where a window or door is not drawn as a shape and the air could not be told apart otherwise, the opening is closed with a gray band 60 mm thick, as by a frame that is left out. The surfaces beside it lose heat as at a frame there, so draw the frame if its place matters. The end of a wall that stops short of the edge of the drawing is treated the same way. So is one at a side that is said to end there, if the room is joined to the outdoor air round it. The doors and windows of basilcad's walls need no such guess: each closes its opening right across, wherever the edge of the detail cuts through it. A cavity of the wall is closed at the sides of the opening. An airspace up to 300 mm deep that runs between two layers to the edge of the drawing counts as still air until it is named otherwise. A wider one, or one that lies along the edge, counts as outdoors. Of a floor that was pointed at, the longest part with one build-up between a room and the open air is taken off, as long as it has the open air right across from the room, so what lies over the walls is in ψ. A drawn window or door that meets the end of a wall is taken as going on from it, so nothing is closed there, and a corner that is cut off is no end. A wall or roof that is cut goes on straight at its own angle, circles and curves are read as short straight edges, and gaps under 2.5 mm between shapes with sloping edges are closed. The heat that a curved wall loses beyond a flat one of the same length on the room side is part of ψ, and the moisture check takes it as flat. A roof steeper than 10° that is drawn without a waterproof layer gets concrete tiles, a ventilated batten space and a breather membrane there. Heat flow through a surface depends on its slope in one step: steeper than 60° counts as upright. The plain parts are taken off by their length on the room side, up to the finished surface, so ψ at a window jamb, head or sill differs a little from the junction of the same kind here. ψ is not given where an element runs into a corner of the drawing, and ground floors on soil are not covered. The moisture check there does not cover the inside of the junction or driving rain that leaks in. Studs and joists that are set in the palette follow the shapes that they stand in, so shapes that are copied or drawn again need them set again, and they are spread evenly through the layers they cross for ψ, so colder strips in front of them show only in the moisture check. They cannot stand in a ventilated airspace there. A material of which only λ is known gets the moisture values of a similar one, which is named. A flat roof drawn without a waterproof layer gets an EPDM sheet, and a ceiling whose outermost layer is insulation counts as one below a cold loft.
- A steel C-stud is drawn as an I with the same thickness, flange and depth. Tracks and fixings are left out.
- Bracket heat loss values are typical published figures. Use the supplier's 3D calculation (BS EN ISO 10211) for your wall. The cold spot behind a bracket is an estimate, and is not given for insulated frames.
- Wind posts are modelled as a 6 mm angle or a 4 mm channel with 60 mm flanges, with insulation fitted tightly against them. In a filled cavity the flange stops 10 mm short of the outer leaf. Gaps beside a post raise the heat loss.
- A chimney stack is taken as a rectangle with square flues, passing upright through a level ceiling. The slope of a roof, the party wall above the ceiling, stacks on gable walls, a lit fire and rain soaking into the stack are left out. The air flow in a flue is a typical figure (SAP 10.2), and its heat loss is reported apart from the U-value.
- It was written from public summaries of BS EN 15026:2023, not the full standard. Check it against the standard before relying on it for compliance.
- Preset weather is generated from climate averages, and material values are typical. Use a local weather file and manufacturers' data for final design.

## Development

The app is `index.html`, which `build.sh` joins from `src/`. Edit `src/`, never `index.html`. The build needs nothing installed. The tests and the format check need `npm install`.

| Folder or file | Contents |
| --- | --- |
| `src/engine/` | The calculation: weather, materials, brackets and wind posts, chimney stacks, U-value and dew-point method, hourly simulation, section across a stud, heat flow in two dimensions (`plane.js`), junction details (`junctions.js`, and `roof-junctions.js` for terraces, dormers and mansards), junctions as drawings (`drawn.js`), details drawn from scratch (`details.js`, openings that nobody drew closed in `openings.js`, floors that the user pointed at in `spaces.js`, and `sloping.js` with the triangle grid of `mesh.js` where an edge slopes or curves), mould model, benchmark. It never touches the page |
| `src/data.js` | Materials, constructions, rooms, exposure and climates |
| `src/app/model/` | Designs and rules: every setting with its default and limits (`settings.js`), designs and older files (`design.js`), judging (`judge.js`), suggested changes (`fixes.js`), guided setup (`setup.js`), the conditions tested (`cases.js`), condensation by month (`condensation.js`), the open set (`sets.js`), comparing materials for one layer (`compare.js`), junctions and their settings (`junctions.js`), drawings to and from basilcad (`drawings.js`), what plain type names mean (`type-names.js`), the live panel there (`panel.js`), its materials (`panel-choices.js`), moisture check (`panel-moisture.js`), suggested changes (`panel-fixes.js`), what goes on a sheet there (`controller/panel-report.js`, `view/panel-report.js`) studs (`panel-studs.js`) the airspaces that are part of a floor (`panel-spaces.js`) and the doors and windows of the walls (`panel-openings.js`), saving, export and import (`saved.js`). It never touches the page |
| `src/app/view/` | What the pages, dialogs and charts look like. `panel-markers.js` places the names of the airs round the picture of the live panel, each with an arrow into its air |
| `src/app/controller/` | What buttons and fields do, background calculations and downloads |
| `src/app.css`, `head.html`, `body.html`, `logo.svg` | Styles and the frame of the page |
| `src/weather.js` | Weather background of the header and navigation. A tap on Basil pauses it |
| `VERSION` | Release number, date and checksum of `src/`. `build.sh` writes it |
| `icons/`, `manifest.webmanifest` | Browser tab and home screen icons |
| `deploy/` | Publishing: `publish.js`, the check of the live site (`live.js`) and the record of the files that passed all tests (`pass.js`) |
| `tools/` | Scripts that built the climate data. Kept for reference |

`parts.txt` in `src/engine/` and `src/app/` lists the files to join, in order. Add a new file there.

To add a setting, describe it once in `settings.js`, use it in `engineInput()` in `design.js`, and place its field on a page with `setting('its.path')`.

```sh
./build.sh
npm run lint                  # names, unused code and format. npm run format tidies the format
npm test                      # everything below, in about five minutes on four cores
node tests/engine.js          # the engine against the standard's benchmark and published figures
node tests/studs.js          # the section across a stud against the 1D result, a steady 2D solver and published U-values
node tests/junctions.js       # junctions against BS EN ISO 10211 and an exact solution, and every type with many walls
node tests/model.js           # designs, limits, older files, guided setup
node tests/constructions.js   # every construction against its stored results, or only the ids you name
node tests/regressions.js     # one browser check for each fault fixed so far
node tests/ui.js              # every page and the main tasks in a browser
```

Every test ends with an error code if a check fails. Most take part of a check's name to run only that one. Browser checks start with one condition instead of eight, unless they ask for all. If a change is meant to alter the results, run `node tests/constructions.js --update` and look at what changed in `tests/data/constructions.json` before you commit it.

## Publishing

GitHub Pages serves the `main` branch from the root folder, so each push to `main` updates the site. Publish a commit with:

```sh
npm run release               # checks, push to main, check of the live site
npm run release -- --check    # the same without the push
```

It stops if anything is not committed, commits of `main` are missing, the build does not match `src/`, the version is not new, or `npm run lint` finds a problem. No test run is required; it says whether `npm test` passed on exactly these files. In Claude Code, `/deploy` goes through all the steps.

The version label at the top right goes up by one, with the day's date, whenever `src/` has changed since the last commit. Run `build.sh` before each commit and commit `VERSION` with it.

## Climate data

Temperature, humidity and wind come from NOAA GSOD stations, 2010 to 2019. Rain and sun come from NASA POWER.
