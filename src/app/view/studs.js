// ---------- results along the studs ----------
const STUD_FIELDS = design => [
  'stud.material',
  'stud.width',
  ...(isSteelFrame(design) ? ['stud.thickness'] : []),
  'stud.spacing',
  ...(isSteelFrame(design) ? [] : ['frameShare']),
];
const studFields = ({ design, setting }) =>
  hasStuds(design) ? STUD_FIELDS(design).map(path => setting(path)).join('') : ''; // prettier-ignore

// ---------- where the studs sit ----------
const POSITION = { width: 320, wall: 64, margin: 52, apart: 30 }, // px
  POSITION_STACKED = { width: 320, wall: 150, deep: 170, name: 18, apart: 15 };
// One stud in the whole build-up, seen from above or from its end, with its distances. Walls have outside on the
// left. Roofs and floors (isStacked) have it at the top, or the room with roomOnTop.
// layers: [{ d, colour }] in mm, from outside. from: mm from their outer face to the layers that the stud stands in
function studPicture({
  layers: all,
  from: start,
  place: { whole, cold, depth },
  width,
  isSteel,
  name,
  isStacked: stacked,
  roomOnTop,
}) {
  // layers that are thicker than those of the studs are drawn no thicker, so that the distances can be read
  const layers = [];
  let depthNow = 0,
    from = 0;
  for (const { d, colour } of all) {
    const isBeside = depthNow + d <= start + 0.1 || depthNow >= start + whole - 0.1,
      drawn = isBeside ? Math.min(d, Math.max(whole, 60)) : d;
    if (depthNow + d <= start + 0.1) from += drawn;
    layers.push({ d: drawn, colour });
    depthNow += d;
  }
  const {
      width: W,
      wall: H,
      margin = 0,
      deep = W - 2 * margin,
      apart,
      name: above,
    } = stacked ? POSITION_STACKED : POSITION,
    total = layers.reduce((sum, { d }) => sum + d, 0),
    scale = deep / total,
    x = mm => margin + mm * scale,
    half = Math.min(H / 2 - 4, Math.max(3, (width * scale) / 2)),
    [a, b, middle] = [x(from + cold), x(from + cold + depth), H / 2],
    steps = [
      [cold, from + cold / 2],
      [depth, from + cold + depth / 2],
      [whole - cold - depth, from + (whole + cold + depth) / 2],
    ].filter(([mm]) => mm >= LEAST_REST),
    text = `${capitalise(name)}s ${formatNumber(depth)} mm deep, ${formatNumber(cold)} mm from the cold side`;
  let at = 0;
  const bands = layers.map(({ d, colour }) => {
    const band = `<rect x="${x(at)}" y="0" width="${d * scale}" height="${H}" style="fill:${colour}" stroke="var(--ink)" stroke-opacity=".45"/>`;
    at += d;
    return band;
  });
  const shape = isSteel
      ? `<path d="M${a + 1.5} ${middle + half}V${middle - half}H${b - 1.5}V${middle + half}" fill="none" style="stroke:${STEEL_COLOUR}" stroke-width="3"/>`
      : `<rect x="${a}" y="${middle - half}" width="${b - a}" height="${half * 2}" style="fill:${TIMBER_COLOUR}" stroke="#4a2f10" stroke-width="1.5"/><path d="M${a} ${middle - half}L${b} ${middle + half}M${a} ${middle + half}L${b} ${middle - half}" stroke="#4a2f10" stroke-opacity=".5"/>`,
    ends = [0, cold, cold + depth, whole].map(mm => x(from + mm)),
    ticks = `<path d="${[...new Set(ends)].map(end => `M${end} ${H + 5}v8`).join('')}M${ends[0]} ${H + 9}H${ends[3]}" stroke="var(--mut)" fill="none"/>`;
  // short distances stand beside each other
  const labels = steps.map(([mm, middleOf]) => ({ text: formatNumber(mm), x: x(middleOf) }));
  for (let n = 1; n < labels.length; n++) labels[n].x = Math.max(labels[n].x, labels[n - 1].x + apart);
  if (stacked) {
    const left = (W - H) / 2,
      frame = turned({ up: roomOnTop, deep, base: H, x: left, y: above }),
      ends = roomOnTop ? ['Room', 'Outside'] : ['Outside', 'Room'],
      heights = [above - 6, above + deep + 14];
    return svg(
      W,
      deep + 2 * above,
      `${text}, ${roomOnTop ? 'room' : 'outside'} at the top`,
      `${frame.draw(bands.join('') + shape + ticks)}${labels.map(label => svgText(left - 18, frame.place(label.x, 0)[1] + 4, label.text, 'text-anchor="end"')).join('')}
      ${ends.map((end, n) => svgText(W / 2, heights[n], end, 'class="m" text-anchor="middle"')).join('')}`,
      'class="stud-picture"',
    );
  }
  return svg(
    W,
    H + 32,
    text,
    `${bands.join('')}${shape}${ticks}${labels.map(label => svgText(label.x, H + 27, label.text, 'text-anchor="middle"')).join('')}
    ${svgText(margin - 6, middle + 4, 'Outside', 'class="m" text-anchor="end"')}${svgText(W - margin + 6, middle + 4, 'Room', 'class="m"')}`,
    'class="stud-picture"',
  );
}
const studPositionInput = (id, value, attributes) =>
  withUnit(`<input type="number" inputmode="decimal" step="any" min="0" id="${id}" value="${tenths(value)}" ${attributes}>`, 'mm'); // prettier-ignore
// The picture and its two distances, on the Build-up page
function studPosition(design) {
  const place = studPlace(design);
  if (!place) return '';
  const drawn = design.layers.map(l => ({ d: l.d, colour: materialColour(material(l.id, design)) })),
    name = studName(design),
    from = design.layers.slice(0, place.first).reduce((sum, { d }) => sum + d, 0);
  return `<figure class="studs-at">${studPicture({ layers: drawn, from, place, width: design.stud.width, isSteel: isSteelFrame(design), name, isStacked: isStacked(design), roomOnTop: hasRoomOnTop(design) })}
    <figcaption class="note">Where the ${name}s sit in the build-up, in mm.</figcaption></figure>
    ${field('stud-cold', 'From the cold side', studPositionInput('stud-cold', place.cold, 'data-studs="cold"'), `From the outer face of the layers that they stand in to the ${name}s.`)}
    ${field('stud-depth', 'Depth of each one', studPositionInput('stud-depth', place.depth, 'data-studs="depth"'), `Out of ${formatNumber(place.whole)} mm. A layer that they cross only partly is split in the list above.`)}`; // prettier-ignore
}

// Position of the plain area at the same place as a position beside the stud, if there is one
function plainCounterpart(position, positions) {
  if (position.kind === 'studSurface') return positions.find(p => p.kind === 'surface');
  return positions.find(p => p.kind === 'interface' && p.left === position.left && p.right === position.right);
}
function studPlaceRow(position, { design, result }) {
  const plain = position.kind === 'studFace' ? null : plainCounterpart(position, result.positions),
    compared = show => show(position) + (plain ? `<br><small class="note">${show(plain)} away</small>` : '');
  return `<tr><td>${escapeHtml(placeTitle(position, design))}</td>${numberCells([
    compared(p => formatNumber(p.maxFinalYear, 1)),
    compared(p => formatNumber(Math.max(...finalYear(p.RH))) + '%'),
    formatNumber(position.saturatedHours),
  ])}</tr>`;
}
function studPanel(analysis) {
  const { design, result, input } = analysis,
    name = studName(design),
    title = `Along the ${name}s`;
  if (!input.studs) return '';
  if (!result.studs) {
    const text =
      state.studs === 'failed'
        ? 'This calculation stopped. Change any setting to run it again.'
        : `Simulating heat and moisture across a ${name}. This takes longer than the rest.`;
    return `<section>${heading(title, text)}</section>`;
  }
  const columns = ['Place', '#Mould index', '#Peak humidity', '#Condensation, hours a year'],
    drawnAs = isSteelFrame(design) ? ' The C-section is drawn as an I with the same steel.' : '';
  return `<section>
    ${heading(title, `Two-dimensional simulation of heat and moisture across one ${name}. ${escapeHtml(studSummary(design))}.`)}
    <div class="two" style="gap:28px 44px;margin-bottom:24px">
      <div>
        <h3>Humidity around one ${name}</h3>
        <p class="note">Seen from above or from its end. ${topAndBottom(design)}${drawnAs}</p>
        ${humidityKey()}
        <div id="stud-map"></div>
        <div class="time">${button(state.playing ? 'Pause' : 'Play year', 'togglePlay', { id: 'stud-play' })}<input type="range" id="stud-day" min="0" max="${result.film.length - 1}" value="${state.filmDay}" aria-label="Day of the year, ${name}"><b id="stud-day-label"></b></div>
      </div>
      <div>
        <h3>Peak humidity along its side</h3>
        <p class="note">Highest daily value of the final year, from the outer edge of the ${name} to the room. Condensation forms at 100%.</p>
        <div id="chart-stud"></div>
      </div>
    </div>
    ${scrollTable(
      columns,
      result.studs.places.map(p => studPlaceRow(p, analysis)),
    )}
    <p class="note" style="margin-top:8px">“Away” is the same place between the ${name}s, from the main simulation.</p>
  </section>`;
}

// ---------- humidity around the stud on one day ----------
const STUD_MAP_REACH = 0.16; // m shown on each side of the middle of the stud
// The rows of the section in the form of the cells and layer spans of the plain area
function sectionRows({ section: { rows } }, design) {
  const spans = design.layers.map(() => [0, 0, -1, -1]);
  rows.forEach(({ x, dx, layer }, i) => {
    const s = spans[layer];
    if (s[2] < 0) [s[0], s[2]] = [x - dx / 2, i];
    [s[1], s[3]] = [x + dx / 2, i];
  });
  return { cells: rows, spans };
}
function drawStudMap() {
  const box = $('stud-map');
  if (!box?.clientWidth || !canDraw() || !state.analysis.result.studs) return;
  const { design, result } = state.analysis,
    { studs } = result,
    { widths, stud } = studs.section,
    day = studs.film[state.filmDay] || studs.film[0],
    W = Math.round(box.clientWidth),
    H = 260,
    { spans: drawnSpans, rows } = layersDown(design, sectionRows(studs, design), H),
    reach = Math.min(
      STUD_MAP_REACH,
      widths.reduce((a, b) => a + b),
    ),
    colourOf = humidityScale();
  const columns = Array.from({ length: W }, (_, x) => {
    const distance = Math.abs((x + 0.5) / W - 0.5) * 2 * reach;
    let column = 0;
    for (let end = widths[0]; end < distance && column < widths.length - 1; end += widths[column]) column++;
    return column;
  });
  const cellAt = (x, y) => rows[y] * widths.length + columns[x];

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = `width:100%;height:${H}px;display:block;border-radius:4px`;
  const context = canvas.getContext('2d'),
    image = context.createImageData(W, H),
    colours = Array.from(day.f, colourOf);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) image.data.set([...colours[cellAt(x, y)], 255], (y * W + x) * 4);
  context.putImageData(image, 0, 0);

  // outline of the stud
  const { first, last } = HX.studZone(layersWithMaterials(design)),
    edges = [...drawnSpans[first], ...drawnSpans[last]],
    [upper, lower] = [Math.min(...edges), Math.max(...edges)],
    half = (design.stud.width / 2000 / reach) * (W / 2),
    middle = W / 2,
    outline = isSteelFrame(design)
      ? `M${middle - half} ${upper + 1}h${half * 2}M${middle} ${upper}V${lower}M${middle - half} ${lower - 1}h${half * 2}`
      : `M${middle - half} ${upper}h${half * 2}V${lower}h${-half * 2}z`;
  let number = 0;
  const layers = design.layers.map((l, i) => {
    if (material(l.id, design).mem) return '';
    const [from, to] = drawnSpans[i];
    number++;
    const label = to - from > 14 ? svgText(6, (from + to) / 2 + 5, number, HALO_TEXT) : '';
    return gridLine(to, 0, W, 'stroke="var(--bg)" stroke-width="1"') + label;
  });
  const overlay = document.createElement('div');
  overlay.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" style="margin-top:-${H}px;pointer-events:none">${layers.join('')}<path d="${outline}" fill="none" stroke="var(--bg)" stroke-width="4"/><path d="${outline}" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>`;
  box.replaceChildren(canvas, overlay);
  $('stud-day-label').textContent = dateOfDay(studs.startMonth, day.day);
  $('stud-day').value = state.filmDay;

  canvas.onpointermove = event => {
    const pointer = pointerIn(canvas, event),
      x = clamp(Math.floor(pointer.x), 0, W - 1),
      y = clamp(Math.floor(pointer.y), 0, H - 1),
      cell = cellAt(x, y),
      { layer } = studs.section.rows[rows[y]],
      name = stud[cell] ? capitalise(studName(design)) : material(design.layers[layer].id, design).name;
    showTip(
      event,
      `<b>${escapeHtml(name)}</b><br>${formatNumber(Math.min(1, day.f[cell]) * 100)}% humidity, ${formatNumber(day.T[cell], 1)} °C`,
    );
  };
  canvas.onpointerleave = hideTip;
}
// Everything that shows the day of the slider
function drawDay() {
  drawSection();
  drawMonths();
  drawStudMap();
}

// ---------- highest humidity by depth along the side of the stud ----------
function studProfileChart() {
  const box = $('chart-stud');
  if (!box?.clientWidth || !state.analysis?.result.studs) return;
  const { profile } = state.analysis.result.studs,
    W = box.clientWidth,
    H = 260,
    left = 40,
    right = W - 12,
    top = 12,
    bottom = H - 44,
    deepest = profile.at(-1).depth,
    lowest = Math.min(60, Math.floor(Math.min(...profile.map(p => p.peakRH)) / 10) * 10),
    x = depth => left + ((right - left) * depth) / deepest,
    y = rh => top + (bottom - top) * (1 - (clamp(rh, lowest, 100) - lowest) / (100 - lowest)),
    levels = [];
  for (let rh = lowest; rh <= 100; rh += 10)
    levels.push(gridLine(y(rh), left, right) + svgText(left - 6, y(rh) + 4, rh, 'class="m" text-anchor="end"'));
  const step = NICE_STEPS.find(s => deepest / s <= (W < 420 ? 4 : 6)) || deepest,
    ticks = [];
  for (let depth = 0; depth <= deepest; depth += step)
    ticks.push(svgText(x(depth), bottom + 18, formatNumber(depth), 'class="m" text-anchor="middle"'));
  box.innerHTML = svg(
    W,
    H,
    'Highest daily humidity along the side of the stud, from outside to the room',
    [
      ...levels,
      ...ticks,
      gridLine(y(80), left, right, 'stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"'),
      svgText(right, y(80) - 5, 'Mould can start', 'text-anchor="end"'),
      `<path d="${linePath(profile.map(p => [x(p.depth), y(p.peakRH)]))}" fill="none" stroke="var(--d)" stroke-width="3" stroke-linejoin="round"/>`,
      svgText(left, H - 4, 'Outer edge', 'class="m"'),
      svgText((left + right) / 2, H - 4, 'Depth, mm', 'class="m" text-anchor="middle"'),
      svgText(right, H - 4, 'Room', 'class="m" text-anchor="end"'),
      '<path class="cursor" stroke="var(--ink)" stroke-dasharray="3 3"/>',
    ].join(''),
  );
  const cursor = box.querySelector('.cursor');
  box.onpointermove = event => {
    const pointer = pointerIn(box, event).x,
      nearest = profile.reduce((a, p) => (Math.abs(x(p.depth) - pointer) < Math.abs(x(a.depth) - pointer) ? p : a));
    cursor.setAttribute('d', `M${x(nearest.depth)} ${top}V${bottom}`);
    showTip(
      event,
      `<b>${formatNumber(nearest.depth)} mm from the outer edge</b><br>Peak humidity ${formatNumber(nearest.peakRH)}%<br>Mould index ${formatNumber(nearest.maxFinalYear, 1)}<br>Condensation ${formatNumber(nearest.saturatedHours)} hours a year`,
    );
  };
  box.onpointerleave = () => {
    hideTip();
    cursor.removeAttribute('d');
  };
}
