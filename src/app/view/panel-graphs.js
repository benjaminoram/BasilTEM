// ---------- the graphs of the moisture check, for a sheet in basilcad ----------
// Plain data, which basilcad draws itself. Each graph: { title, note, groups }, with one group for each element:
//   { title, note, key: [{ name, colour, ring }], columns, panels: [{ title, value, x, y, bands, lines, bars, rings, limit }] }
//   x, y      { low, high, ticks: [[value, text]] }
//   bands     [[from, to, colour]] in x, for the layers      bars: [[from, to, height]]
//   lines     [{ colour, points: [x, y, x, y, ...] }]        rings: [[x, y]]      limit: { value, text } in y
const REPORT_COLOURS = { t: '#f47230', d: '#257de0', series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'] }; // prettier-ignore
const REPORT_POINTS = 150; // of a line, at most
const rounded = (v, digits = 2) => +v.toFixed(digits);

function reportAxis(low, high, digits = 0) {
  const range = high - low,
    step = NICE_STEPS.find(s => range / s <= 5) || range / 4,
    ticks = [];
  for (let v = Math.ceil(low / step - 1e-9) * step; v <= high + 1e-9; v += step)
    ticks.push([rounded(v, 3), formatNumber(v, step < 1 ? Math.max(1, digits) : 0)]);
  return { low: rounded(low, 3), high: rounded(high, 3), ticks };
}
// Daily values as lines over the years
function dailyPanel({ startMonth, series, low, high, digits, limit }) {
  const days = Math.max(...series.map(({ data }) => data.length)),
    every = Math.max(1, Math.ceil(days / REPORT_POINTS)),
    years = Math.round(days / DAYS),
    skip = Math.ceil(years / 10),
    ticks =
      years > 1
        ? Array.from({ length: years }, (_, n) => [n * DAYS, `Year ${n + 1}`]).filter((_, n) => n % skip === 0)
        : Array.from({ length: 12 }, (_, n) => [Math.round((n * DAYS) / 12), MONTHS_SHORT[(startMonth + n) % 12]]);
  return {
    title: '',
    x: { low: 0, high: days - 1, ticks },
    y: reportAxis(low, high, digits),
    lines: series.map(({ data, colour }) => ({
      colour,
      points: data.flatMap((v, day) => (day % every === 0 || day === data.length - 1 ? [day, rounded(clamp(v, low, high), 3)] : [])), // prettier-ignore
    })),
    limit: limit && limit.value <= high ? limit : null,
  };
}
const seriesOf = (names, data) =>
  names.map((name, i) => ({ name, colour: REPORT_COLOURS.series[i % REPORT_COLOURS.series.length], data: data[i] }));
const keyOf = series => series.map(({ name, colour }) => ({ name, colour }));

function monthsGraph(analysis) {
  const { design } = analysis,
    curves = monthCurves(analysis),
    width = 100,
    air = 8,
    spans = layerSpans(design, width - 2 * air).map(([a, b]) => [a + air, b + air]),
    xs = [0, ...cellsAcross(curves.cells, curves.layerEdges, spans), width],
    values = curves.months.flatMap(m => [...m.T, ...m.dew]),
    y = reportAxis(Math.floor(Math.min(...values) / 5) * 5, Math.ceil(Math.max(...values) / 5) * 5),
    bands = design.layers.flatMap((l, i) => {
      const m = material(l.id, design);
      return m.mem || m.air ? [] : [[...spans[i].map(v => rounded(v)), groupStyle(m)[0].slice(0, 7)]];
    }),
    line = temperatures => temperatures.flatMap((t, i) => [rounded(xs[i]), rounded(t)]);
  return {
    key: [
      { name: 'Temperature', colour: REPORT_COLOURS.t },
      { name: 'Dew point', colour: REPORT_COLOURS.d },
      { name: `Condensation likely, ${LIKELY_HOURS} hours or more in the month`, colour: '#dc3c3d', ring: true },
    ],
    columns: 4,
    panels: curves.months.map(({ T, dew, spots }, month) => ({
      title: MONTHS_SHORT[month],
      value: spots.length ? `${formatNumber(Math.max(...spots.map(({ hours }) => hours)))} h` : '', // of condensation
      x: { low: 0, high: width, ticks: [] },
      y,
      bands,
      lines: [
        { colour: REPORT_COLOURS.d, points: line(dew) },
        { colour: REPORT_COLOURS.t, points: line(T) },
      ],
      rings: spots
        .filter(({ hours }) => hours >= LIKELY_HOURS)
        .map(spot => [rounded(placeAcross(spot.position, analysis, curves, spans, width - air)), rounded(spot.T)]),
    })),
  };
}
function mouldGraph({ design, result }) {
  const shown = result.positions.filter(p => !p.info).slice(0, REPORT_COLOURS.series.length),
    series = seriesOf(
      shown.map(p => placeTitle(p, design)),
      shown.map(p => p.M),
    ),
    high = Math.min(6, Math.ceil(Math.max(3.4, ...shown.map(p => p.max + 0.3))));
  return {
    key: keyOf(series),
    columns: 1,
    panels: [dailyPanel({ startMonth: result.startMonth, series, low: 0, high, limit: { value: GROWTH_VISIBLE, text: 'Visible growth' } })], // prettier-ignore
  };
}
// Hours at the place where water condenses longest
function hoursGraph(analysis) {
  const { worst } = condensationOf(analysis).shown,
    most = Math.max(LIKELY_HOURS * 2, ...worst.hours);
  return {
    note: worst.total ? placeTitle(worst.position, analysis.design) : 'No condensation in any month',
    key: [],
    columns: 1,
    panels: [
      {
        title: '',
        x: { low: 0, high: 12, ticks: MONTHS_SHORT.map((name, month) => [month + 0.5, name]) },
        y: reportAxis(0, most),
        bars: worst.hours.map((hours, month) => [month + 0.15, month + 0.85, rounded(hours, 1)]),
        limit: { value: LIKELY_HOURS, text: 'Likely' },
      },
    ],
  };
}
function waterGraph({ result: { totalWater, startMonth } }) {
  const least = Math.min(...totalWater),
    most = Math.max(...totalWater),
    margin = Math.max((most - least) * 0.1, 0.05),
    series = seriesOf(['Total water'], [totalWater]);
  return { key: [], columns: 1, panels: [dailyPanel({ startMonth, series, low: Math.max(0, least - margin), high: most + margin, digits: 2 })] }; // prettier-ignore
}
function timberGraph({ design, result: { timber, startMonth } }) {
  if (!timber.length) return null;
  const series = seriesOf(
      timber.map(t => capitalise(timberName(t, design))),
      timber.map(t => t.moisture),
    ),
    wettest = Math.max(...timber.map(t => t.moisture.reduce((a, b) => Math.max(a, b)))),
    high = Math.max(24, Math.ceil(wettest / 5) * 5);
  return { key: keyOf(series), columns: 1, panels: [dailyPanel({ startMonth, series, low: 0, high, limit: { value: 20, text: '20%, solid timber' } })] }; // prettier-ignore
}
// parts: as in moistureOf().checked. Each element in its worst condition
function moistureGraphs(parts) {
  const graph = (title, note, make) => {
    const groups = parts.flatMap(({ part, cases: [worst] }) => {
      const made = make(worst.analysis);
      return made ? [{ note: '', ...made, title: withoutTags(`${partName(part)}${sidesText(part.spots)}, ${caseName(worst)}`) }] : []; // prettier-ignore
    });
    return groups.length ? { title, note, groups } : null;
  };
  const graphs = {
    months: graph(
      'Temperature and dew point by month',
      'Monthly means in °C through the construction, outside on the left. The final year of the simulation.',
      monthsGraph,
    ),
    mould: graph('Mould index', 'VTT mould index, 0 to 6. Growth can be seen from 3.', mouldGraph),
    hours: graph('Hours of condensation by month', 'At the place where it lasts longest, in the final year.', hoursGraph), // prettier-ignore
    water: graph('Water in the construction, kg/m²', 'A level or falling yearly cycle is healthy.', waterGraph),
    timber: graph('Timber moisture, % by mass', 'The wettest 10 mm of the timber.', timberGraph),
  };
  return Object.fromEntries(Object.entries(graphs).filter(([, made]) => made));
}
