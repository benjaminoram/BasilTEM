// ---------- section through the construction, on one day or as the mean of a month ----------
// Outside is on the left. From top to bottom: the studs seen from above, temperature and dew point between the studs, the
// same beside a stud, and humidity. Without studs only the second and the last are drawn.
const SECTION_LEFT = 44; // px for the numbers of the axes
const SECTION = { plan: 128, temperature: 210, humidity: 130, gap: 40 }; // heights, px
const CONDENSES = 0.995; // humidity shown as condensation
const TIMBER_COLOUR = '#dcae74', // the same in the dark theme, to stand out from the insulation
  STEEL_COLOUR = 'light-dark(#51646d,#b9c8cf)';

const sectionFigure = ({ design, result, input }) => `
  <div class="key">${swatch('t', 'Temperature')}${swatch('d', 'Dew point (upper) and humidity (lower)')}${input.studs ? `<span>Dashed: beside a ${studName(design)}</span>` : ''}</div>
  <div id="section-drawing"></div>
  <div class="time">${button(state.playing ? 'Pause' : 'Play year', 'togglePlay', { id: 'play' })}<input type="range" id="film-day" min="0" max="${result.film.length - 1}" value="${state.filmDay}" aria-label="Day of the year"><b id="film-day-label"></b></div>`;

const dewPointOf = (t, f) => HX.dewPoint(Math.max(30, f * HX.psat(t)));

// The cells right beside the stud, from outside to room: { x, dx, layer, index in the film }
function cellsBesideStud(studs) {
  const { widths, rows, stud } = studs.section,
    cellAt = (row, column) => row * widths.length + column,
    crossed = rows.map((_, row) => row).filter(row => stud[cellAt(row, 0)]),
    middle = crossed[Math.floor(crossed.length / 2)],
    column = widths.findIndex((_, i) => !stud[cellAt(middle, i)]);
  return rows.map((row, i) => ({ ...row, index: cellAt(i, column) })).filter(({ index }) => !stud[index]); // leaves out the flanges of a steel stud
}
// What the lines of the drawing show on one day: { cells: [{ x, layer, T, f }], spans } between the studs or beside one
function betweenStuds({ result }, day) {
  return { cells: result.cells.map((c, i) => ({ ...c, T: day.T[i], f: day.f[i] })), spans: result.spans };
}
function besideStud({ design, result: { studs } }) {
  const day = studs.film[state.filmDay] || studs.film[0];
  return {
    cells: cellsBesideStud(studs).map(c => ({ ...c, T: day.T[c.index], f: day.f[c.index] })),
    spans: sectionRows(studs, design).spans,
  };
}

// The layers of the design as coloured bands. spans: their left and right edges
const layerBands = (design, spans, y, height) =>
  design.layers.map((l, i) => {
    const m = material(l.id, design),
      [a, b] = spans[i],
      hatch = groupStyle(m)[2],
      area = `x="${a}" y="${y}" width="${b - a}" height="${height}"`;
    if (m.mem) return membraneLine(a, y - 6, y + height + 6, '8 4');
    return `<rect ${area} style="fill:${materialColour(m)}"/>${hatch ? `<rect ${area} fill="url(#hatch-${hatch})"/>` : ''}<path d="M${b} ${y}V${y + height}M${a} ${y}V${y + height}" stroke="var(--ink)" stroke-opacity=".45"/>`;
  });
// Left and right edge of the studs in the drawing
function studEnds(design, spans) {
  const { first, last } = HX.studZone(layersWithMaterials(design));
  return [spans[first][0], spans[last][1]];
}
// Studs seen from above, or rafters and joists from their end. Along the wall their width and spacing are to scale.
function studPlan(design, spans, y) {
  const height = SECTION.plan,
    { width, spacing } = design.stud,
    apart = Math.max(spacing, width * 1.5),
    scale = height / (apart * 1.35), // px for each mm along the wall
    drawnWidth = Math.max(3, width * scale),
    [a, b] = studEnds(design, spans),
    middles = [-0.5, 0.5].map(side => y + height / 2 + side * apart * scale);
  const studs = middles.map(middle => {
    const top = middle - drawnWidth / 2;
    if (isSteelFrame(design))
      return `<path d="M${a + 1.5} ${top + drawnWidth}V${top}H${b - 1.5}V${top + drawnWidth}" fill="none" style="stroke:${STEEL_COLOUR}" stroke-width="3"/>`;
    const area = `x="${a}" y="${top}" width="${b - a}" height="${drawnWidth}"`;
    return `<rect ${area} style="fill:${TIMBER_COLOUR}" stroke="var(--ink)"/>`;
  });
  const x = SECTION_LEFT - 12,
    [from, to] = middles,
    centre = (from + to) / 2;
  return [
    ...layerBands(design, spans, y, height),
    ...studs,
    `<path d="M${x - 4} ${from}h8M${x - 4} ${to}h8M${x} ${from}V${to}" stroke="var(--mut)" fill="none"/>`,
    svgText(x - 6, centre, `${formatNumber(spacing)} mm`, `class="m" text-anchor="middle" transform="rotate(-90 ${x - 6} ${centre})"`), // prettier-ignore
  ].join('');
}
// A stud that fills the whole height of its layers, for the graph on its line
function studBand(design, spans, y, height) {
  const [a, b] = studEnds(design, spans),
    area = `x="${a}" y="${y}" width="${b - a}" height="${height}"`;
  if (isSteelFrame(design)) {
    const middle = y + height / 2;
    return `<path d="M${a + 2} ${y}V${y + height}M${b - 2} ${y}V${y + height}M${a} ${middle}H${b}" fill="none" style="stroke:${STEEL_COLOUR}" stroke-width="4"/>`;
  }
  return `<rect ${area} style="fill:${materialColour(MATERIALS[STUD_MATERIALS.timber.id])}"/><rect ${area} fill="url(#hatch-grain)"/><rect ${area} fill="none" stroke="var(--ink)"/>`;
}

// Position across the drawing of each cell. spans: edges of the layers as drawn, layerEdges: as calculated
const cellsAcross = (cells, layerEdges, spans) =>
  cells.map(({ x, layer }) => {
    const [start, end] = layerEdges[layer],
      [a, b] = spans[layer];
    return a + ((x - start) / (end - start)) * (b - a);
  });

function drawSection() {
  const box = $('section-drawing');
  if (!box?.clientWidth || !canDraw()) return;
  const { analysis } = state,
    { design, result, input } = analysis,
    day = result.film[state.filmDay] || result.film[0],
    W = box.clientWidth,
    right = W - 10,
    air = Math.max(34, W * 0.07), // width of the air on each side
    from = SECTION_LEFT + air,
    to = right - air,
    spans = layerSpans(design, to - from).map(([a, b]) => [a + from, b + from]),
    name = input.studs && studName(design),
    between = betweenStuds(analysis, day),
    beside = result.studs && besideStud(analysis);

  const temperatures = result.film.flatMap(f => [...f.T, f.Te, f.Ti]),
    coldest = Math.floor(temperatures.reduce((a, b) => Math.min(a, b)) / 5) * 5,
    warmest = Math.ceil(temperatures.reduce((a, b) => Math.max(a, b)) / 5) * 5;

  // ---------- lines ----------
  const cellX = (cells, layerEdges) => cellsAcross(cells, layerEdges, spans);
  const across = (outside, xs, values, room) =>
    linePath([
      [SECTION_LEFT, outside],
      [from - 8, outside],
      ...values.map((v, i) => [xs[i], v]),
      [to + 8, room],
      [to + air, room],
    ]);
  const halo = path =>
      `<path d="${path}" fill="none" stroke="var(--bg)" stroke-width="7" stroke-opacity=".75" stroke-linejoin="round"/>`,
    line = (path, colour, attributes = '') =>
      `<path d="${path}" fill="none" stroke="var(--${colour})" stroke-width="3" stroke-linejoin="round" ${attributes}/>`,
    faint = 'stroke="var(--ink)" stroke-opacity=".13"',
    level = (y, text) =>
      gridLine(y, SECTION_LEFT, right, faint) + svgText(SECTION_LEFT - 6, y + 4, text, 'class="m" text-anchor="end"');

  // humidity inside solid metal or foil means nothing
  const holdsAir = ({ layer }) => {
    const m = material(design.layers[layer].id, design);
    return m.ins || !m.tight;
  };

  // ---------- parts, from top to bottom ----------
  const parts = [HATCH_PATTERNS],
    graphs = []; // { top, bottom, data } for the pointer
  let y = 24;
  const title = text => parts.push(svgText(0, y - 10, text, 'font-weight="700"'));
  const layerNumbers = () =>
    parts.push(
      ...spans
        .filter((_, i) => !material(design.layers[i].id, design).mem)
        .map(([a, b], i) => svgText((a + b) / 2, y - 8, i + 1, 'text-anchor="middle" font-weight="700"')),
    );
  function temperatureGraph(data, background) {
    const height = SECTION.temperature,
      yT = t => y + height - ((Math.max(t, coldest) - coldest) / (warmest - coldest)) * height,
      xs = cellX(data.cells, data.spans),
      temperature = across(yT(day.Te), xs, data.cells.map(c => yT(c.T)), yT(day.Ti)), // prettier-ignore
      dew = across(
        yT(dewPointOf(day.Te, day.pe)),
        xs,
        data.cells.map(c => yT(dewPointOf(c.T, c.f))),
        yT(dewPointOf(day.Ti, day.pi)),
      ),
      wet = data.cells.flatMap((c, i) =>
        c.f >= CONDENSES && holdsAir(c)
          ? `<circle cx="${xs[i].toFixed(1)}" cy="${yT(c.T).toFixed(1)}" r="5" fill="var(--bad)" stroke="var(--bg)" stroke-width="1.5"/>`
          : [],
      ),
      levels = [];
    for (let t = coldest; t <= warmest; t += warmest - coldest > 30 ? 10 : 5) levels.push(level(yT(t), t));
    parts.push(...layerBands(design, spans, y, height), background, ...levels);
    parts.push(halo(temperature) + halo(dew) + line(dew, 'd') + line(temperature, 't'), ...wet);
    graphs.push({ top: y, bottom: y + height, data });
    y += height + SECTION.gap;
  }

  if (name) {
    layerNumbers();
    parts.push(studPlan(design, spans, y));
    y += SECTION.plan + SECTION.gap;
    title(`Between the ${name}s, °C`);
  } else {
    layerNumbers();
    parts.push(svgText(0, y - 8, '°C'));
  }
  const bridges = [cladding, windPost]
    .filter(bridge => effectOf(bridge, result))
    .map(bridge => {
      const [height, reach] = { bracket: [0.82, 16], post: [0.86, 26] }[bridge.id];
      return drawBridge(bridge, design, { spans, y: y + SECTION.temperature * height, reach, width: 4 });
    });
  temperatureGraph(between, bridges.join(''));
  if (beside) {
    title(`Beside a ${name}, °C`);
    temperatureGraph(beside, studBand(design, spans, y, SECTION.temperature));
  } else if (name) {
    const text = state.studs === 'failed' ? 'could not be calculated' : 'is still being calculated';
    parts.push(svgText(0, y - 10, `The graph beside a ${name} ${text}.`, 'class="m"'));
    y += 26;
  }

  title('Relative humidity, %');
  const height = SECTION.humidity,
    yF = f => y + height - clamp(f, 0, 1) * height,
    humidity = data => across(yF(day.pe), cellX(data.cells, data.spans), data.cells.map(c => yF(c.f)), yF(day.pi)); // prettier-ignore
  parts.push(
    ...layerBands(design, spans, y, height),
    ...[0, 0.5, 1].map(f => level(yF(f), f * 100)),
    gridLine(yF(0.8), SECTION_LEFT, right, 'stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"'),
    svgText(SECTION_LEFT - 6, yF(0.8) + 4, '80', 'text-anchor="end" font-weight="700"'),
    halo(humidity(between)) + line(humidity(between), 'd'),
    beside ? line(humidity(beside), 'd', 'stroke-dasharray="7 6"') : '',
  );
  graphs.push({ top: y, bottom: y + height, data: between });
  if (state.page === 'results' && spans[state.pickedLayer]) {
    const [a, b] = spans[state.pickedLayer],
      x = Math.min(a, b - 3) - 1;
    parts.push(
      `<rect x="${x}" y="22" width="${Math.max(b - x + 1, 5)}" height="${y + height - 20}" rx="2" fill="var(--pick)" fill-opacity=".14" stroke="var(--pick)" stroke-width="2.5" pointer-events="none"/>`,
    );
  }
  const H = y + height + 22;
  parts.push(
    svgText(SECTION_LEFT, H - 4, 'Outside', 'class="m"'),
    svgText(right, H - 4, 'Room', 'class="m" text-anchor="end"'),
    '<path class="cursor" stroke="var(--ink)" stroke-dasharray="3 3"/>',
  );
  box.innerHTML = svg(
    W,
    H,
    'Section through the construction with temperature, dew point and relative humidity' +
      (beside ? `, between the ${name}s and beside one` : ''),
    parts.join(''),
    'style="color:var(--ink)"',
  );
  $('film-day-label').textContent = dateOfDay(result.startMonth, day.day);
  $('film-day').value = state.filmDay;
  $('film-day').style.setProperty('--p', (state.filmDay / $('film-day').max) * 100 + '%');

  const cursor = box.querySelector('.cursor');
  box.onpointermove = event => {
    const pointer = pointerIn(box, event),
      { x } = pointer,
      { data } = graphs.find(g => pointer.y <= g.bottom + SECTION.gap / 2) || graphs.at(-1);
    cursor.setAttribute('d', `M${x} 24V${H - 22}`);
    let place = ['Outside', day.Te, day.pe];
    if (x > to + 4) place = ['Room air', day.Ti, day.pi];
    else if (x >= from - 4) {
      const distance = cellX(data.cells, data.spans).map(cell => Math.abs(cell - x)),
        cell = data.cells[distance.indexOf(Math.min(...distance))],
        where = data === beside ? `, beside a ${name}` : '';
      place = [material(design.layers[cell.layer].id, design).name + where, cell.T, cell.f];
    }
    const [text, t, f] = place;
    showTip(
      event,
      `<b>${escapeHtml(text)}</b><br>${formatNumber(t, 1)} °C, ${formatNumber(Math.min(f, 1) * 100)}% humidity<br>Dew point ${formatNumber(dewPointOf(t, f), 1)} °C`,
    );
  };
  box.onpointerleave = () => {
    hideTip();
    cursor.removeAttribute('d');
  };
}
