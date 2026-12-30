// ---------- report page ----------
const REPORT_STATUS = { ok: 'Pass', warn: 'Caution', fail: 'Fail', info: 'Note' };
const factTable = rows =>
  `<table>${rows.map(([name, value]) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(value)}</td></tr>`).join('')}</table>`;
const scrollTable = (columns, rows) => `<div class="scroll"><table>${tableHead(columns)}${rows.join('')}</table></div>`;

const LAYER_COLUMNS = ['Layer', '#mm', '#ρ', '#λ', '#c', '#μ dry', '#μ wet', '#w80', '#wf', '#A', '#Porosity'];
function reportLayer(layer, design) {
  const m = material(layer.id, design),
    line = (name, numbers) =>
      `<tr><td>${escapeHtml(name)}</td>${LAYER_COLUMNS.slice(1)
        .map((_, i) => (numbers[i] == null ? '<td></td>' : `<td class="n">${numbers[i]}</td>`))
        .join('')}</tr>`;
  if (m.mem) return line(`${m.name}, sd ${sdText(m)}`, []);
  if (m.air)
    return line(m.name + (layer.airChanges ? `, ${layer.airChanges} air changes an hour` : ', unventilated'), [
      layer.d,
    ]);
  return line(m.name, [layer.d, m.rho, m.k, m.c, m.mu, m.muw, m.w80, m.wf, m.A, m.por]);
}
function climateFacts({ design, input }) {
  const c = design.conditions,
    climate = climateOf(design);
  if (input.weather)
    return [
      ['Outdoor climate', 'Hourly weather file, ' + input.weather.name],
      ['Altitude', input.weather.altitude + ' m'],
    ];
  const year = lowerFirst(DESIGN_YEARS[c.designYear].name);
  return [
    [
      'Outdoor climate',
      `${climate.name}, ${climate.country}: hourly year generated from 2010 to 2019 station statistics (${climate.station}), ${year}, humidity unchanged`,
    ],
    ['Altitude', (c.altitude ?? climate.altitude) + ' m'],
  ];
}
function outsideFacts({ design, input, result }) {
  if (input.ground) {
    const { humidity, depth, area, perimeter, place } = input.ground,
      isWall = isBasementWall(design);
    return [
      [
        'Ground',
        `Soil simulated as a layer. The heat flow round the edge of the building, for the yearly mean and the yearly wave, comes from a steady-periodic two-dimensional calculation of the ground (geometry of BS EN ISO 13370). ${formatNumber(humidity * 100)}% humidity below the soil. U-value of the whole with the ground ${formatNumber(result.ground.U, 3)} W/m²K`,
      ],
      ...(place ? [['Place', capitalise(GROUND_PLACES[place].strip[+isWall])]] : []),
      ['Size', isWall ? `${depth} m of wall below ground, round a floor of ${area} m² with ${perimeter} m of edge` : `Floor of ${area} m² with ${perimeter} m of edge, ${depth} m below ground level`], // prettier-ignore
    ];
  }
  if (input.outside === 'ground') return [['Outer boundary', 'Ground at 99% humidity, damped yearly temperature wave']];
  if (input.outside) return [['Outer boundary', 'Ventilated void']];
  const rain =
    input.tilt > 60
      ? `0.2 × rain × wind × ${formatNumber(input.rainShare, 2)}, 70% retained × ${input.rainUptake} for outer treatment`
      : 'Rain on the roof surface';
  return [
    ['Orientation and tilt', `${ORIENTATIONS[design.conditions.orientation].name}, ${input.tilt}°`],
    ['Solar absorptance and emissivity', input.absorptance + ' and 0.9'],
    ['Outdoor surface', 'Convection 4 + 4v W/m²K with local wind at 60% of station wind, plus 5 W/m²K long-wave'],
    ['Driving rain', rain],
    ['Rain past the cladding', input.leakPercent + '% of driving rain'],
  ];
}
function roomText(room) {
  switch (room.mode) {
    case 'en':
      return `${room.name}: BS EN 15026 model, ${room.lo} to ${room.lo + 30}% humidity, 20 to 25 °C`;
    case 'const':
      return `${room.name}: ${room.T} °C, ${room.rh}%`;
    case 'class':
      return `${room.name}: ${room.T} °C, humidity class ${room.cls}`;
    default:
      return `${room.name}: ${room.T} °C, ${formatNumber(room.G, 1)} kg/day, ${room.ach} air changes an hour, ${formatNumber(room.V)} m³`;
  }
}
const insideFacts = ({ design, input, result }) => [
  ['Room climate', roomText(input.indoor)],
  [
    'Indoor surface',
    `Resistance ${HX.RSI[input.flow]} m²K/W, vapour transfer 2.5 × 10⁻⁸ kg/m²sPa, finish sd ${input.finishSd} m`,
  ],
  [
    'Air leakage',
    `q50 = ${input.airtightness}${HX.airtightnessOf(input) < input.airtightness ? `, but ${HX.airtightnessOf(input)} for this element because its membrane is sealed airtight` : ''}, component coefficient ${formatNumber(HX.leakageCoefficient(HX.airtightnessOf(input)), 4)} m³/m²hPa, stack height ${input.stackHeight} m`,
  ],
  [
    'Start',
    `${MONTHS[result.startMonth]}, 20 °C, ${design.conditions.startHumidity}% humidity in all layers${input.ground ? ', but the soil as cold and moist as the ground' : ''}`,
  ],
];
function positionRow(position, design) {
  const numbers = [
    formatNumber(position.max, 2),
    formatNumber(position.maxFinalYear, 2),
    formatNumber(Math.max(...finalYear(position.RH))) + '%',
  ];
  return `<tr><td>${escapeHtml(placeTitle(position, design))}${position.info ? ' (information only)' : ''}</td><td>${MOULD_CLASSES[position.mouldClass].name}</td>${numberCells(numbers)}</tr>`;
}
function studFacts({ design, input, result }) {
  if (!input.studs) return [];
  const name = capitalise(studName(design)) + 's',
    heat = isSteelFrame(design)
      ? 'U-value from a steady two-dimensional calculation of the same section, without tracks and fixings'
      : `${formatNumber(design.frameShare * 100)}% timber in the U-value (BS EN ISO 6946)`,
    drawn = isSteelFrame(design) ? '. C-section drawn as an I of the same thickness, flange and depth' : '';
  return [
    [
      name,
      `${studSummary(design)}${drawn}. ${heat}. ${result.studs ? '' : 'Moisture beside them not yet calculated.'}`,
    ],
  ];
}
function studSimulationFacts({ design, result: { studs } }) {
  if (!studs) return [];
  const { widths, rows } = studs.section;
  return [
    [
      `Section across a ${studName(design)}`,
      `${widths.length} by ${rows.length} cells from its middle to halfway to the next, ${studs.years} years from the same start and under the same conditions. Moisture balance error ${formatNumber(studs.balanceError, 3)}%, ${formatNumber(studs.failedSteps)} steps without full convergence`,
    ],
  ];
}
// Every condition tested, with the condensation in the worst place of each
function caseRows(cases) {
  return cases.map(c => {
    const { shown } = condensationOf(c.analysis),
      { judgement } = c.analysis,
      { worst, likely, likelyMonths } = shown,
      months = likelyMonths ? monthRanges(likely) : 'None';
    return `<tr><td>${escapeHtml(capitalise(caseName(c)))}${c === shownCase() ? ' (reported below)' : ''}</td><td>${REPORT_STATUS[judgement.status]}${isPending(c) ? ', studs not yet checked' : ''}</td>${numberCells([formatNumber(judgement.mouldIndex, 1), formatNumber(worst.total)])}<td>${escapeHtml(months)}</td><td>${worst.total ? escapeHtml(placeTitle(worst.position, c.design)) : ''}</td></tr>`;
  });
}
const casesReport = cases => `<h3>Conditions tested</h3>
  ${scrollTable(['Condition', 'Verdict', '#Mould index', '#Condensation, hours a year', 'Months where it is likely', 'Worst place'], caseRows(cases))}
  <p class="note">Hours of the final year in which the air at the worst place is saturated (99.5% humidity or more). Likely means ${LIKELY_HOURS} hours or more in a month.</p>`;
// The report itself, also used for the downloaded file
function reportBody(analysis, cases) {
  const { design, result, judgement } = analysis,
    today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    bridges = BRIDGES.flatMap(bridge => {
      const effect = effectOf(bridge, result);
      return effect ? [bridge.reportRow(design, effect)] : [];
    });
  return `<h3>Problem</h3>
  ${factTable([
    ...(design.location ? [['Location', design.location]] : []),
    ...(design.shortName ? [['Short name', design.shortName]] : []),
    ['Build-up', design.name],
    ['Element', ELEMENT(design).name],
    ['Purpose', 'Moisture and mould risk assessment by transient hygrothermal simulation'],
    ['Date', today],
  ])}
  ${casesReport(cases)}
  <h3>Result${cases.length > 1 ? `, ${escapeHtml(caseName(shownCase()))}` : ''}</h3>
  <p><b>${escapeHtml(judgement.headline)}.</b> ${escapeHtml(judgement.detail)}</p>
  ${factTable(judgement.checks.map(c => [`${REPORT_STATUS[c.status]}: ${c.title}`, `${c.value}. ${c.text}`]))}
  <h3>Construction and material data, ${endNames(design).join(' to ').toLowerCase()}</h3>
  ${scrollTable(
    LAYER_COLUMNS,
    fromTop(design, design.layers).map(l => reportLayer(l, design)),
  )}
  <p class="note">Units: ρ kg/m³, λ W/mK, c J/kgK, w kg/m³, A kg/m²√s. U-value ${formatNumber(result.U, 3)} W/m²K.</p>
  <h3>Boundary and initial conditions</h3>
  ${factTable([...climateFacts(analysis), ...outsideFacts(analysis), ...studFacts(analysis), ...bridges, ...insideFacts(analysis)])}
  <h3>Simulation</h3>
  ${factTable([
    [
      'Method',
      'One-dimensional coupled heat and moisture transfer, finite volumes, fully implicit, iterated each step' +
        (result.studs ? `. A two-dimensional section across one ${studName(design)} is solved in the same way` : ''),
    ],
    ['Grid and time step', `${result.cells.length} cells, 1 hour, halved automatically when a step does not converge`],
    ['Length', `${result.years} years, results from the final year unless stated`],
    ['Moisture balance error', `${formatNumber(result.balanceError, 3)}% of the moisture exchanged`],
    ['Steps accepted without full convergence', formatNumber(result.failedSteps)],
    ...studSimulationFacts(analysis),
  ])}
  <h3>Positions assessed</h3>
  ${scrollTable(
    ['Position', 'Mould class', '#Highest index', '#Final year', '#Peak humidity'],
    result.positions.map(p => positionRow(p, design)),
  )}
  <p class="note">“Information only” marks bonded mineral layers and the back of the outer skin, where mould has no air space or food and does not affect the room.</p>
  <div id="report-junctions">${junctionReport()}</div>`;
}

// [clause, subject, how the app treats it]
const STANDARD_CLAUSES = [
  [
    '4.1 to 4.4',
    'Heat and moisture balances, latent heat, pore ice',
    'Solved together each hour. Vapour diffusion and capillary flow are separate, and storage follows the sorption curve without hysteresis.',
  ],
  [
    '4.5, Annex A',
    'Material data',
    'Conductivity, vapour resistance and capillary conductivity change with moisture. Curves are built from w80, wf and A.',
  ],
  ['5.1, Annex D', 'Room climate for homes and offices', 'Built in as low, medium, medium +5% and high moisture load.'],
  [
    '5.2, 5.3, Annex C',
    'Outdoor climate and design years',
    'Sun, long-wave cooling, wind and driving rain, with a design year shifted by 2 °C at the same humidity. Presets are generated hours, not measured ones. Load an hourly file for final design.',
  ],
  [
    '5.4, 5.5',
    'Surface transfer and starting state',
    'Wind-dependent outside, fixed inside. Start at 20 °C and 80% unless changed.',
  ],
  ['6', 'Grid and time step sensitivity', 'Use the check above.'],
  ['7', 'Documentation', 'The report above lists inputs, method and results.'],
  ['Annex B', 'Benchmark', 'Run it above on this device.'],
  ['Annex E', 'Ventilated cavities, air leakage, rain penetration', 'Included as source terms.'],
];
const BENCHMARK_QUANTITIES = { w: 'Moisture, kg/m³', T: 'Temperature, °C' };
function benchmarkResult(values) {
  const largest = (quantity, deviation) =>
      Math.max(...values.filter(v => v.quantity === quantity).map(v => Math.abs(deviation(v)))),
    moisture = largest('w', v => (v.value / v.reference - 1) * 100),
    temperature = largest('T', v => v.value - v.reference),
    rows = values.map(
      v =>
        `<tr><td>${BENCHMARK_QUANTITIES[v.quantity]}</td>${numberCells([v.day, v.depth, v.reference, formatNumber(v.value, 2)])}</tr>`,
    );
  return `<p><b>${values.filter(v => v.ok).length} of ${values.length} reference values matched within the limits.</b> Largest deviation ${formatNumber(moisture, 1)}% on moisture and ${formatNumber(temperature, 2)} °C on temperature.</p>
  <details><summary>All values</summary><table>${tableHead(['Quantity', '#Day', '#Depth m', '#Reference', '#This app'])}${rows.join('')}</table></details>`;
}
function calculationChecks() {
  const { benchmark, gridCheck } = state,
    running = benchmark === 'running' || gridCheck === 'running';
  return `<section class="rep">
    ${heading('Check the calculation')}
    <p>The standard sets a benchmark: a thick slab at 20 °C and 50% humidity suddenly meets air at 30 °C and 95%. A compliant program must match the reference profiles after 7, 30 and 365 days.</p>
    <p style="margin:12px 0">${button('Run the benchmark', 'runBenchmark')} ${button('Check grid and time step', 'checkGrid')}</p>
    ${running ? '<p>Working…</p>' : ''}
    ${Array.isArray(benchmark) ? benchmarkResult(benchmark) : ''}
    ${gridCheck && gridCheck !== 'running' ? `<p>${escapeHtml(gridCheck)}</p>` : ''}
  </section>`;
}
function reportPage() {
  if (!state.analysis) return '<section class="wrap"><p>Running the calculation…</p></section>';
  const clauses = STANDARD_CLAUSES.map(
    ([clause, subject, text]) =>
      `<tr><td style="width:120px"><b>${clause}</b></td><td><b>${subject}</b><br>${text}</td></tr>`,
  );
  return `<div class="wrap">
    <section class="rep">
      ${heading('Calculation report', 'Laid out to cover the documentation items of BS EN 15026:2023, clause 7.')}
      ${row(
        button('Download report', 'exportReport', { primary: true }),
        button('Daily results (.csv)', 'exportCsv'),
        button('Export analysis (.json)', 'exportJson'),
        button('Copy export text', 'copyExport'),
      )}
      ${reportBody(state.analysis, state.cases)}
    </section>
    ${calculationChecks()}
    <section class="rep">${heading('How it follows BS EN 15026:2023')}<table>${clauses.join('')}</table></section>
    <section class="rep">
      ${heading('Limits of this tool')}
      <p>It works in one dimension through the plain area of a wall, roof or floor, and in two dimensions across studs, rafters and joists. Those are taken as tightly insulated, with no gaps beside them. The Junctions page adds steady heat flow through typical corners, openings, floor and roof edges. Joist ends, mortar joints, leaks around windows and corners in three dimensions need a separate study. The weak-spot check uses a temperature factor that you choose, or that of a junction.</p>
      <p style="margin-top:10px">Mould is judged with the VTT model and its four sensitivity classes (Ojanen and others, 2010), with an index of 3 as the usual limit. BS EN 15026 itself sets no pass marks. Timber is judged at 20% for solid wood and 18% for panels, and against a decay curve falling from 95% humidity at 0 °C to 86% at 30 °C.</p>
      <p style="margin-top:10px">Results depend on the material data and weather used. For warranty, building control or health decisions, have a qualified person review the inputs against the full standard.</p>
    </section>
  </div>`;
}
