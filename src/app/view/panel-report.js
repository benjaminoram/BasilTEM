// ---------- what basilcad puts on a sheet: the picture and the report tables of a detail, as plain data ----------
// basilcad draws them itself, so that they print sharp and follow the scale and the text of the sheet. See tellReport() in the controller
const REPORT_PICTURE = 1200; // px of its longer side
// Names of columns begin with # for numbers and ! for verdicts, which basilcad shows as the marks of the panel (icon())
// more: { status, headline } a verdict on the whole, figures: [[value, name]] as at the top of the panel
const TABLE = (title, columns, rows, note = '', more = {}) => ({
  ...more,
  title,
  columns: columns.map(name => ({
    name: name.replace(/^[#!]/, ''),
    right: name.startsWith('#'),
    mark: name.startsWith('!'),
  })),
  rows: rows.map(cells => cells.map(cell => withoutTags(cell))),
  note,
});
// The facts of the panel are html
const withoutTags = value =>
  String(value ?? '')
    .replace(/<br>/g, '. ')
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code));

// { box, image, edges, isotherms, step, coldest, colours, outside, inside }: lengths in mm of the drawing, x to the right and y upwards.
// image: png of the temperatures, see-through where there is air. edges and isotherms: paths of M and L
function reportPicture({ map, climate }) {
  const size = v => v * 1000,
    [left, right, bottom, top] = map.box,
    scale = REPORT_PICTURE / Math.max(right - left, top - bottom),
    [W, H] = [(right - left) * scale, (top - bottom) * scale].map(v => Math.max(1, Math.round(v))),
    colours = TEMPERATURE_COLOURS.light,
    colourOf = colourScale(colours),
    { cellAt, factorAt } = rasterCells(map, map.box, scale, W, H),
    canvas = document.createElement('canvas'),
    levels = isothermLevels(climate);
  Object.assign(canvas, { width: W, height: H });
  const drawing = canvas.getContext('2d'),
    image = drawing.createImageData(W, H);
  cellAt.forEach((cell, pixel) => {
    const part = cell >= 0 && map.parts[map.content[cell]];
    if (!part?.name) return;
    const shade = partShades(part)[0],
      colour = part.k > 0 ? colourOf(factorAt[pixel]) : shade.length === 7 && rgbOf(shade);
    if (colour) image.data.set([...colour, part.k > 0 ? 255 : 90], pixel * 4);
  });
  drawing.putImageData(image, 0, 0);
  return {
    box: [left, bottom, right, top].map(size),
    image: canvas.toDataURL('image/png'),
    ...junctionLines(map, size, size, levels),
    step: ISOTHERM_STEP,
    coldest: map.coldest.map(size),
    colours,
    outside: climate.outside,
    inside: climate.inside,
  };
}

// The tables that need no simulation. result: of the detail
function heatTables(result) {
  const { psi, factor, climate, flanks, map } = result,
    { title, status } = judgeJunction(result),
    design = detailDesign(panel.detail),
    { conditions } = design,
    { name, country, station } = climateOf(design),
    materials = map.parts.filter(({ name: own, k }) => own && k > 0),
    unique = [...new Map(materials.map(part => [`${part.name}|${part.k}`, part])).values()];
  return {
    heat: TABLE(
      'Heat loss and coldest surface',
      ['Result', '#Value'],
      [
        ['ψ, room dimensions', psi === null ? 'Not known' : psiText(psi)],
        ['Temperature factor of the coldest surface', formatNumber(factor, 2)],
        [`Coldest surface in ${MONTHS[climate.month]}`, `${formatNumber(coldestOf(result), 1)} °C`],
        ['Factor needed for this climate and room', formatNumber(climate.needed, 2)],
        ['Factor needed with high moisture', formatNumber(climate.neededHigh, 2)],
        ['Factor as in BR 497, for comparison with 0.75', formatNumber(result.factorUsual, 2)],
        ['Mould on the surface', title],
      ],
      'Steady heat flow in two dimensions (BS EN ISO 10211). For comparing options, not a value for SAP or building control.',
      {
        status,
        headline: withoutTags(title),
        figures: [
          [psi === null ? '–' : formatNumber(psi, 3), 'ψ, W/mK'],
          [formatNumber(factor, 2), 'Factor'],
          [`${formatNumber(coldestOf(result), 1)} °C`, 'Coldest surface'],
        ],
      },
    ),
    materials: TABLE(
      'Materials',
      ['Material', '#λ, W/mK'],
      unique.map(part => [part.name, String(+part.k.toPrecision(3))]),
    ),
    elements: TABLE(
      'Plain areas beside the detail',
      ['Side', 'Element', '#Room side, m', '#U, W/m²K'],
      flanks.map(({ side, kind, length, U }) => [SIDE_NAMES[side], capitalise(kind), formatNumber(length, 2), formatNumber(U, 2)]), // prettier-ignore
      'Taken off as plain area to give ψ.',
    ),
    conditions: TABLE(
      'Climate and room',
      ['Condition', '#Value'],
      [
        ['Place', `${name}, ${country}`],
        ['Weather station', station],
        [`Outdoor air in ${MONTHS[climate.month]}`, `${formatNumber(climate.outside, 1)} °C`],
        ['Room use', ROOMS[conditions.room].name],
        ['Room air', `${formatNumber(climate.inside, 1)} °C`],
      ],
    ),
  };
}
// The tables of the moisture check. parts: as in moistureOf().checked
function moistureTables(parts) {
  const nameOf = part => withoutTags(partName(part) + sidesText(part.spots)),
    all = parts.flatMap(({ part, cases }) =>
      cases.map(c => ({ c, name: nameOf(part), status: statusOfPart(part, c) })),
    );
  return {
    moisture: TABLE(
      'Moisture in the conditions tested',
      ['Element', '!Verdict', 'Condition', '#Mould index', '#Condensation, h a year', 'Months where it is likely'],
      all.map(({ c, name, status }) => {
        const { shown } = condensationOf(c.analysis),
          { mouldIndex } = c.analysis.judgement;
        return [name, REPORT_STATUS[status], capitalise(caseName(c)), formatNumber(mouldIndex, 1), formatNumber(shown.worst.total), shown.likelyMonths ? monthRanges(shown.likely) : 'None']; // prettier-ignore
      }),
      `Likely means ${LIKELY_HOURS} hours or more in a month of the final year.`,
    ),
    checks: TABLE(
      'Moisture checks in the worst condition',
      ['Element', '!Verdict', 'Check', 'Value'],
      parts.flatMap(({ part, cases: [worst] }) => worst.analysis.judgement.checks.map(check => [nameOf(part), REPORT_STATUS[check.status], check.title, check.value])), // prettier-ignore
    ),
    layers: TABLE(
      'Construction and material data',
      ['Element', 'Layer, outside to room', '#mm', '#ρ', '#λ', '#μ dry', '#μ wet', '#w80'],
      parts.flatMap(
        ({
          part,
          cases: [
            {
              analysis: { design },
            },
          ],
        }) =>
          design.layers.map(layer => {
            const m = material(layer.id, design),
              numbers = m.mem ? [] : m.air ? [layer.d] : [layer.d, m.rho, m.k, m.mu, m.muw, m.w80];
            return [nameOf(part), m.mem ? `${m.name}, sd ${sdText(m)}` : m.name, ...Array.from({ length: 6 }, (_, n) => numbers[n] ?? '')]; // prettier-ignore
          }),
      ),
      'ρ kg/m³, λ W/mK, w80 kg/m³. Hourly simulation as in BS EN 15026.',
    ),
  };
}
