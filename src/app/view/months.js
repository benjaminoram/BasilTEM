// ---------- twelve small graphs, one for each month ----------
// Mean temperature and dew point through the construction in the final year, for the case shown and for the line with the
// higher condensation risk: between the studs or beside one. A thick red ring marks each place where condensation is likely.
const MONTH_GRAPH = { height: 104, alone: 210, top: 10, bottom: 8, left: 17, ring: 8 }; // px
// In a roof or floor, which is drawn as it is built. names: beside the one month that is shown larger
const MONTH_STACK = { deep: 112, air: 10, side: 6, one: { deep: 220, air: 30, side: 14, names: 72 } };
const CLOSE_RINGS = 6; // px between places that share one ring

// The conditions tested, as buttons in a table: a row for each moisture load, a column for each direction
function casesTable() {
  const { cases } = state;
  if (cases.length < 2) return '';
  const siteOf = c => (c.direction ? ORIENTATIONS[c.direction].name : c.place && groundPlaceName(c.place, c.design)),
    sites = [...new Set(cases.map(siteOf))],
    loads = [...new Set(cases.map(c => c.load))],
    worst = worstCase(cases);
  const cell = c => {
    const { likelyMonths } = condensationOf(c.analysis).shown,
      { status } = c.analysis.judgement,
      months = likelyMonths ? `${likelyMonths} month${likelyMonths > 1 ? 's' : ''}` : 'None',
      isWorst = c === worst && !isChecking();
    return `<td><button data-action="chooseCase" data-value="${c.id}" aria-pressed="${c === shownCase()}" aria-label="${escapeHtml(capitalise(caseName(c)))}: ${STATUS_WORDS[status]}, condensation likely in ${likelyMonths} months${isWorst ? ', worst' : ''}">${icon(status)}<span>${months}${isPending(c) ? '…' : ''}</span>${isWorst ? '<em>Worst</em>' : ''}</button></td>`;
  };
  const head = sites[0]
    ? `<thead><tr><td></td>${sites.map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead>`
    : '';
  const rows = loads.map(
    load =>
      `<tr><th scope="row">${LOAD_NAMES[load]}<small> moisture</small></th>${cases
        .filter(c => c.load === load)
        .map(cell)
        .join('')}</tr>`,
  );
  return `<div class="cases"><h3>Conditions tested</h3><p class="note">Verdict, and the months in which condensation is likely. Choose one to see it.${isChecking() ? ` The ${studName(state.design)}s are still being checked where you see “…”.` : ''}</p><table>${head}<tbody>${rows.join('')}</tbody></table></div>`;
}

const hoursText = hours => `${formatNumber(hours)} hour${hours === 1 ? '' : 's'}`;
// Says in which months and where condensation is likely
function condensationSummary({ design, result }, { shown: { likely, likelyMonths, worst } }) {
  const place = placeName(worst.position, design);
  if (likelyMonths)
    return `<b>Condensation is likely in ${likelyMonths === 12 ? 'every month' : `${likelyMonths} month${likelyMonths > 1 ? 's' : ''}: ${monthRanges(likely)}`}.</b> It lasts longest ${escapeHtml(place)}, ${hoursText(worst.total)} in the year.${isDrainedFace(worst.position, design) ? ' The masonry outside this cavity gets wet from rain, so some water here is normal if the cavity can drain.' : ''}`;
  // damp air alone can put water into a thick layer
  const wet = design.layers.findIndex((_, i) => waterHeld(result, design, i) > DRIPS),
    held = wet < 0 ? '' : ` But the ${escapeHtml(shortName(design.layers[wet].id, design).toLowerCase())} takes up to ${formatNumber(waterHeld(result, design, wet))} g/m² of water from humid air.`; // prettier-ignore
  if (worst.total)
    return `<b>Condensation is not likely in any month.</b> It forms for only ${hoursText(worst.total)} in the year, ${escapeHtml(place)}.${held}`;
  return `<b>Condensation is not likely in any month.</b> Humidity comes closest ${escapeHtml(place)}, with a highest daily value of ${formatNumber(worst.peakRH)}%.${held}`;
}
// The outer face of what stands behind a cavity in a masonry wall
const isDrainedFace = ({ kind, left }, design) =>
  kind === 'interface' &&
  isOutdoorWall(design) &&
  !!material(design.layers[left].id, design).air &&
  design.layers.slice(0, left).some(l => material(l.id, design).min);

// Temperature and dew point of the plain area at the same depth and in the same month
function plainConditionsAt(depth, month, { cells, byMonth }) {
  const nearest = cells.reduce((best, c, i) => (Math.abs(c.x - depth) < Math.abs(cells[best].x - depth) ? i : best), 0);
  return { T: byMonth[month].T[nearest], dew: HX.dewPoint(byMonth[month].p[nearest]) };
}
const monthMean = (daily, month, startMonth) =>
  mean(finalYear(daily).filter((_, day) => monthOfDay(startMonth, day) === month));
// Why the graphs show the line beside a stud, or the one between the studs
function lineReason({ design, result }, { between, beside, line }) {
  const name = studName(design),
    [chosen, other] = line === 'beside' ? [beside, between] : [between, beside],
    where = { beside: `beside a ${name}`, between: `between the ${name}s` },
    otherLine = line === 'beside' ? 'between' : 'beside',
    peak = ({ worst }) => `${formatNumber(worst.peakRH, 1)}%`,
    amount = ({ worst, likelyMonths }) =>
      worst.total
        ? `${hoursText(worst.total)} in the year${likelyMonths ? `, likely in ${likelyMonths} month${likelyMonths > 1 ? 's' : ''}` : ''}`
        : 'none',
    figures = chosen.worst.total
      ? `Condensation at the worst place: ${amount(chosen)}, against ${amount(other)} ${where[otherLine]}.`
      : `Neither line reaches condensation, but daily humidity peaks at ${peak(chosen)}, against ${peak(other)} ${where[otherLine]}.`;
  let text = `<b>Shown ${where[line]}, where the condensation risk is higher.</b> ${figures}`;
  // the difference in the month with the most condensation, or else the most humid one, at the worst place beside the stud
  const { position, hours } = line === 'beside' ? chosen.worst : other.worst,
    daily = finalYear(position.RH),
    month = Math.max(...hours)
      ? hours.indexOf(Math.max(...hours))
      : monthOfDay(result.startMonth, daily.indexOf(Math.max(...daily))),
    plain = plainConditionsAt(depthOf(position, result, design), month, result),
    warmer = monthMean(position.T, month, result.startMonth) - plain.T,
    difference = `${formatNumber(Math.abs(warmer), 1)} °C ${warmer < 0 ? 'colder' : 'warmer'}`,
    place = escapeHtml(placeName(position, design));
  if (Math.abs(warmer) < 0.1)
    text += ` Temperatures are almost the same on both lines, so the difference comes from how much moisture the ${name} lets through and holds.`;
  else if (line === 'beside')
    text +=
      warmer < 0
        ? ` The ${name} carries heat out past the insulation, so in ${MONTHS[month]} it is ${difference} ${place} than at the same depth between the ${name}s.`
        : ` In ${MONTHS[month]} it is ${difference} ${place} than at the same depth between the ${name}s, so the cause is moisture that collects beside the ${name}, not cold.`;
  else
    text +=
      warmer > 0
        ? ` The ${name} lets heat through, which keeps its surroundings warmer: ${difference} in ${MONTHS[month]} ${place}.`
        : ` It is ${difference} in ${MONTHS[month]} ${place}, but less moisture reaches there.`;
  return text;
}
function lineNote(analysis, risk) {
  if (!analysis.input.studs) return '';
  const name = studName(analysis.design);
  if (risk.beside) return `<p class="chart-note">${lineReason(analysis, risk)}</p>`;
  const text =
    state.studs === 'failed'
      ? `The check beside the ${name}s could not be completed.`
      : state.page === 'panel' && !state.studs
        ? 'Only the worst condition is checked beside them.'
        : `The check beside the ${name}s is still running. If it is worse there, these graphs will change to it.`;
  return `<p class="chart-note"><b>Shown between the ${name}s${isPending({ studs: state.studs }) ? ' for now' : ''}.</b> ${text}</p>`;
}
// only: the one month to show, or null for all twelve
function monthsFigure(analysis, only = null) {
  const risk = condensationOf(analysis),
    { places, likely } = risk.shown,
    wet = places.filter(p => p.total),
    rows = wet.map(
      p =>
        `<tr><td>${escapeHtml(placeTitle(p.position, analysis.design))}</td>${numberCells(p.hours.map(h => (h ? formatNumber(h) : '–')))}</tr>`,
    ),
    table = wet.length
      ? `<details><summary>Hours of condensation in each month</summary>${scrollTable(['Place', ...MONTHS_SHORT.map(m => '#' + m)], rows)}</details>`
      : '';
  // the numbers beside the larger graph of a roof or floor, in the order they are drawn
  const { design } = analysis,
    layers = design.layers.filter(l => !material(l.id, design).mem).map((l, i) => `${i + 1} ${escapeHtml(material(l.id, design).name)}, ${formatNumber(l.d, 1)} mm`), // prettier-ignore
    legend = only !== null && isStacked(design) ? `<p class="note">${fromTop(design, layers).join('<br>')}</p>` : ''; // prettier-ignore
  return `<p class="chart-note">${condensationSummary(analysis, risk)}</p>
    ${lineNote(analysis, risk)}
    <div class="key">${swatch('t', 'Temperature')}${swatch('d', 'Dew point')}<span class="row" style="gap:7px"><i class="ring"></i>Condensation likely: ${LIKELY_HOURS} hours or more in the month</span></div>
    <div class="months${only === null ? '' : ' one'}" id="months">${MONTHS.map((name, month) => ((only ?? month) !== month ? '' : `<button data-action="${state.page === 'panel' ? 'panelMonth' : 'showMonth'}" data-value="${month}" aria-label="${name}: condensation ${likely[month] ? 'likely' : 'not likely'}. ${only === null ? 'Show it larger' : 'Show all months'}"><b>${MONTHS_SHORT[month]}</b><span></span><i></i></button>`)).join('')}</div>
    ${legend}<p class="note">Monthly means in °C, ${isStacked(design) ? topText(design) : 'outside on the left'}. ${only !== null ? 'Tap it to see all months.' : state.page === 'panel' ? 'Tap a month to see it larger.' : 'Choose a month to see it larger, day by day.'}</p>${table}`;
}

// Temperature and dew point of each month on the line with the higher risk, from the outdoor air to the room air, and the places
// where water condenses: { isBeside, cells, layerEdges, months: [{ T, dew, spots: [{ position, hours, T }] }] }
function monthCurves(analysis) {
  const { design, result } = analysis,
    { startMonth, studs, byMonth } = result,
    { line, shown } = condensationOf(analysis),
    isBeside = line === 'beside',
    cells = isBeside ? cellsBesideStud(studs) : result.cells.map((c, index) => ({ ...c, index })),
    layerEdges = isBeside ? sectionRows(studs, design).spans : result.spans,
    months = byMonth.map(({ air: a, ...plain }, month) => {
      const { T, p } = isBeside ? studs.byMonth[month] : plain;
      return {
        T: [a.Te, ...cells.map(c => T[c.index]), a.Ti],
        dew: [a.pe, ...cells.map(c => p[c.index]), a.pi].map(HX.dewPoint),
        spots: shown.places
          .map(({ position, hours }) => ({
            position,
            hours: hours[month],
            T: monthMean(position.T, month, startMonth),
          }))
          .filter(({ hours }) => hours),
      };
    });
  return { isBeside, cells, layerEdges, months };
}
// Where a place lies in a drawing with the layers at these spans. end: the inner face
function placeAcross({ kind, left: layer, depth }, { design, result }, { layerEdges }, spans, end) {
  if (kind === 'studFace') {
    const metres = depthOf({ kind, depth }, result, design),
      within = layerEdges.findLastIndex(([start, stop]) => stop > start && start <= metres + 1e-9);
    return cellsAcross([{ x: metres, layer: within }], layerEdges, spans)[0];
  }
  return ['interface', 'studOutside', 'studInside'].includes(kind) ? spans[layer][1] : end;
}

function drawMonths() {
  const box = $('months');
  if (!box?.clientWidth || !canDraw()) return;
  const { analysis } = state,
    { design } = analysis,
    curves = monthCurves(analysis),
    { isBeside, cells, layerEdges, months } = curves,
    { ring } = MONTH_GRAPH,
    buttons = [...box.children],
    isOne = buttons.length === 1,
    W = box.firstElementChild.lastElementChild.clientWidth,
    stacked = isStacked(design) && { names: MONTH_STACK.side, ...MONTH_STACK, ...(isOne && MONTH_STACK.one) },
    // drawn in the form of a wall, from left to end, and then turned
    { top, bottom, left } = stacked ? { top: 0, bottom: 0, left: 0 } : MONTH_GRAPH,
    height = stacked ? W - stacked.names - stacked.side : isOne ? MONTH_GRAPH.alone : MONTH_GRAPH.height,
    air = stacked ? stacked.air : Math.max(9, W * 0.08), // width of the air on each side
    end = stacked ? stacked.deep + 2 * air : W - 1,
    frame = stacked && turned({ up: hasRoomOnTop(design), deep: end, base: height, x: stacked.names, y: 2 }),
    H = stacked ? end + (isOne ? 22 : 16) : height + top + bottom,
    from = left + air,
    to = end - air,
    spans = layerSpans(design, to - from).map(([a, b]) => [a + from, b + from]),
    xs = cellsAcross(cells, layerEdges, spans);

  const values = months.flatMap(m => [...m.T, ...m.dew, ...m.spots.map(s => s.T)]),
    coldest = Math.floor(Math.min(...values) / 5) * 5,
    warmest = Math.ceil(Math.max(...values) / 5) * 5,
    y = t => top + height * (1 - (t - coldest) / (warmest - coldest)),
    step = warmest - coldest > 20 ? 10 : 5,
    levels = [],
    numbers = [];
  for (let t = Math.ceil(coldest / step) * step; t <= warmest; t += step) {
    levels.push(gridLine(y(t), left, stacked ? end : W, 'stroke="var(--ink)" stroke-opacity=".13"'));
    numbers.push(
      stacked
        ? svgText(
            frame.place(0, y(t))[0],
            H - 3,
            t,
            `class="m" text-anchor="middle" style="font-size:${isOne ? 12 : 10}px"`,
          )
        : svgText(left - 3, y(t) + 3.5, t, 'class="m" text-anchor="end" style="font-size:10px"'),
    );
  }
  const names = stacked && isOne ? stackNames(design, spans, frame, { deep: end, air, left: 2, right: stacked.names - 8 }) : ''; // prettier-ignore
  const background = [
    ...layerBands(design, spans, top, height),
    isBeside ? studBand(design, spans, top, height) : '',
    ...levels,
  ].join('');
  const picked = spans[state.pickedLayer],
    mark = picked
      ? `<rect x="${picked[0] - 1}" y="${top}" width="${Math.max(picked[1] - picked[0] + 2, 4)}" height="${height}" fill="var(--pick)" fill-opacity=".14" stroke="var(--pick)" stroke-width="2"/>`
      : '';
  const across = temperatures =>
    linePath([
      [left, y(temperatures[0])],
      [from - 3, y(temperatures[0])],
      ...xs.map((x, i) => [x, y(temperatures[i + 1])]),
      [to + 3, y(temperatures.at(-1))],
      [end, y(temperatures.at(-1))],
    ]);
  const stroke = (path, colour, width, more = '') =>
    `<path d="${path}" fill="none" stroke="var(--${colour})" stroke-width="${width}" stroke-linejoin="round" ${more}/>`;

  buttons.forEach((button, nth) => {
    const month = +button.dataset.value,
      { T, dew, spots } = months[month];
    const rings = [];
    for (const spot of spots.filter(s => s.hours >= LIKELY_HOURS).sort((a, b) => b.hours - a.hours)) {
      const at = { x: placeAcross(spot.position, analysis, curves, spans, to), y: y(spot.T) };
      if (!rings.some(r => Math.hypot(r.x - at.x, r.y - at.y) < CLOSE_RINGS)) rings.push(at);
    }
    const lines = [across(dew), across(T)],
      circles = rings.map(({ x, y: cy }) => {
        const circle = (colour, width) =>
          `<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${ring}" fill="none" stroke="var(--${colour})" stroke-width="${width}"/>`;
        return circle('bg', 7) + `<g class="condenses">${circle('bad', 4)}</g>`;
      }),
      drawn = `${background}${mark}${lines.map(path => stroke(path, 'bg', 5, 'stroke-opacity=".75"')).join('')}${stroke(lines[0], 'd', 2)}${stroke(lines[1], 't', 2)}${circles.join('')}`,
      most = Math.max(0, ...spots.map(s => s.hours));
    button.querySelector('span').innerHTML = most ? `${formatNumber(most)} h` : '';
    button.lastElementChild.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="color:var(--ink)">${nth ? '' : HATCH_PATTERNS}${frame ? frame.draw(drawn) : drawn}${numbers.join('')}${names}</svg>`;
    button.onpointermove = event => {
      const pointer = pointerIn(button.lastElementChild, event),
        x = frame ? frame.depthAt(pointer.y) : pointer.x,
        points = [left, ...xs, stacked ? end : W],
        nearest = points.reduce((best, px, i) => (Math.abs(px - x) < Math.abs(points[best] - x) ? i : best), 0),
        place =
          nearest === 0
            ? 'Outside'
            : nearest === points.length - 1
              ? 'Room air'
              : material(design.layers[cells[nearest - 1].layer].id, design).name,
        wet = spots.map(
          s => `<br>${escapeHtml(placeTitle(s.position, design))}: ${hoursText(s.hours)} of condensation`,
        );
      showTip(
        event,
        `<b>${MONTHS[month]}, ${escapeHtml(lowerFirst(place))}</b><br>${formatNumber(T[nearest], 1)} °C, dew point ${formatNumber(dew[nearest], 1)} °C${wet.join('')}`,
      );
    };
    button.onpointerleave = hideTip;
  });
}
