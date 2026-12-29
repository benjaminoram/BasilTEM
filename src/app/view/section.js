// ---------- section through the construction, on one day or as the mean of a month ----------
// Walls have outside on the left. From top to bottom: the studs seen from above, temperature and dew point between the
// studs, the same beside a stud, and humidity. Without studs only the second and the last are drawn.
// Roofs, ceilings and floors are drawn as they are built, with the same graphs side by side on one stack of layers.
const SECTION_LEFT = 44; // px for the numbers of the axes
const SECTION = { plan: 128, temperature: 210, humidity: 130, gap: 40 }; // heights, px
// The same in a roof or floor: depth of the layers, air on each side, room for the names, the title and the numbers, px
const STACK = { deep: 250, air: 34, names: 62, title: 24, numbers: 22, gap: 26, narrow: 620 };
const CONDENSES = 0.995; // humidity shown as condensation
const TIMBER_COLOUR = '#dcae74', // the same in the dark theme, to stand out from the insulation
  STEEL_COLOUR = 'light-dark(#51646d,#b9c8cf)';

const sectionFigure = ({ design, result, input }) => `
  <div class="key">${swatch('t', 'Temperature')}${swatch('d', isStacked(design) ? 'Dew point and humidity' : 'Dew point (upper) and humidity (lower)')}${input.studs ? `<span>Dashed: beside a ${studName(design)}</span>` : ''}</div>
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

// ---------- roofs, ceilings and floors ----------
const isStacked = design => ELEMENT(design).flow !== 'side';
const hasRoomOnTop = design => ELEMENT(design).flow === 'down';
// A list with an entry for each layer, from outside, in the order in which the layers are drawn from top to bottom
const fromTop = (design, list) => (hasRoomOnTop(design) ? [...list].reverse() : list);
const endNames = design => fromTop(design, ['Outside', 'Room']);
const topAndBottom = design =>
  hasRoomOnTop(design)
    ? 'The room is at the top, outside at the bottom.'
    : 'Outside is at the top, the room at the bottom.';
const topText = design => (hasRoomOnTop(design) ? 'room at the top' : 'outside at the top');
// Lays a graph drawn like that of a wall on its side: depth then runs down from outside, or up from outside in a floor, and
// higher values are further right. up: whether the room is at the top, deep: its width as a wall, base: y of its lowest value, x and y: where its corner goes.
// place: a point of the wall graph in the turned one. depthAt: the reverse, for the height of the pointer
function turned({ up, deep, base, x, y }) {
  const from = up ? y + deep : y,
    sign = up ? -1 : 1;
  return {
    place: (px, py) => [x + base - py, from + sign * px],
    depthAt: pageY => sign * (pageY - from),
    draw: content => `<g transform="matrix(0 ${sign} -1 0 ${x + base} ${from})">${content}</g>`,
  };
}
// Beside a turned graph: outside, the room and the numbers of the layers. right: where the numbers end
function stackNames(design, spans, { place }, { deep, air, left, right }) {
  const outside = { ground: 'Ground', void: 'Void' }[ELEMENT(design).outside] ?? 'Outside',
    at = depth => place(depth, 0)[1] + 4;
  return [
    svgText(left, at(air / 2), outside, 'class="m"'),
    svgText(left, at(deep - air / 2), 'Room', 'class="m"'),
    ...spans
      .filter((_, i) => !material(design.layers[i].id, design).mem)
      .map(([a, b], i) => svgText(right, at((a + b) / 2), i + 1, 'text-anchor="end" font-weight="700"')),
  ].join('');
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
function studPlan(design, spans, y, height) {
  const { width, spacing } = design.stud,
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
  return { content: [...layerBands(design, spans, y, height), ...studs].join(''), middles };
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

// What the drawing shows on the chosen day, in the form of a wall: from px `start` to px `end`, with `air` on each side.
// Each graph gives { content, marks: [[y, number, attributes]], data }
function sectionGraphs(analysis, { start, end, air }) {
  const { design, result, input } = analysis,
    day = result.film[state.filmDay] || result.film[0],
    from = start + air,
    to = end - air,
    spans = layerSpans(design, to - from).map(([a, b]) => [a + from, b + from]),
    between = betweenStuds(analysis, day),
    beside = result.studs && besideStud(analysis),
    temperatures = result.film.flatMap(f => [...f.T, f.Te, f.Ti]),
    coldest = Math.floor(temperatures.reduce((a, b) => Math.min(a, b)) / 5) * 5,
    warmest = Math.ceil(temperatures.reduce((a, b) => Math.max(a, b)) / 5) * 5;

  const cellX = data => cellsAcross(data.cells, data.spans, spans);
  const across = (outside, xs, values, room) =>
    linePath([[start, outside], [from - 8, outside], ...values.map((v, i) => [xs[i], v]), [to + 8, room], [end, room]]); // prettier-ignore
  const halo = path =>
      `<path d="${path}" fill="none" stroke="var(--bg)" stroke-width="7" stroke-opacity=".75" stroke-linejoin="round"/>`,
    line = (path, colour, attributes = '') =>
      `<path d="${path}" fill="none" stroke="var(--${colour})" stroke-width="3" stroke-linejoin="round" ${attributes}/>`,
    level = y => gridLine(y, start, end, 'stroke="var(--ink)" stroke-opacity=".13"');
  // humidity inside solid metal or foil means nothing
  const holdsAir = ({ layer }) => {
    const m = material(design.layers[layer].id, design);
    return m.ins || !m.tight;
  };

  function temperatureGraph(data, y, height, background) {
    const yT = t => y + height - ((Math.max(t, coldest) - coldest) / (warmest - coldest)) * height,
      xs = cellX(data),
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
      marks = [];
    for (let t = coldest; t <= warmest; t += warmest - coldest > 30 ? 10 : 5) marks.push([yT(t), t, 'class="m"']);
    const lines = halo(temperature) + halo(dew) + line(dew, 'd') + line(temperature, 't');
    return {
      content: [...layerBands(design, spans, y, height), background, ...marks.map(([at]) => level(at)), lines, ...wet].join(''), // prettier-ignore
      marks,
      data,
    };
  }
  const bridges = (y, height) =>
    [cladding, windPost]
      .filter(bridge => effectOf(bridge, result))
      .map(bridge => {
        const [share, reach] = { bracket: [0.82, 16], post: [0.86, 26] }[bridge.id];
        return drawBridge(bridge, design, { spans, y: y + height * share, reach, width: 4 });
      })
      .join('');

  return {
    ...{ day, from, to, spans, beside, cellX, name: input.studs && studName(design) },
    plan: (y, height) => studPlan(design, spans, y, height),
    between: (y, height) => temperatureGraph(between, y, height, bridges(y, height)),
    besideStud: (y, height) => temperatureGraph(beside, y, height, studBand(design, spans, y, height)),
    humidity(y, height) {
      const yF = f => y + height - clamp(f, 0, 1) * height,
        path = data => across(yF(day.pe), cellX(data), data.cells.map(c => yF(c.f)), yF(day.pi)); // prettier-ignore
      return {
        content: [
          ...layerBands(design, spans, y, height),
          ...[0, 0.5, 1].map(f => level(yF(f))),
          gridLine(yF(0.8), start, end, 'stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"'),
          halo(path(between)) + line(path(between), 'd'),
          beside ? line(path(beside), 'd', 'stroke-dasharray="7 6"') : '',
        ].join(''),
        marks: [...[0, 0.5, 1].map(f => [yF(f), f * 100, 'class="m"']), [yF(0.8), 80, 'font-weight="700"']],
        data: between,
      };
    },
  };
}
const pickedArea = (x, y, width, height) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="2" fill="var(--pick)" fill-opacity=".14" stroke="var(--pick)" stroke-width="2.5" pointer-events="none"/>`;
const pickedSpan = spans => (state.page === 'results' && spans[state.pickedLayer]) || null;
const missingGraph = name =>
  `The graph beside a ${name} ${state.studs === 'failed' ? 'could not be calculated' : 'is still being calculated'}.`;

// Both layouts give { parts, H, graphAt, depthAt, cursorAt }. The last three take the position of the pointer
function wallSection(analysis, W) {
  const right = W - 10,
    view = sectionGraphs(analysis, { start: SECTION_LEFT, end: right, air: Math.max(34, W * 0.07) }),
    { spans, name } = view,
    parts = [],
    graphs = []; // { bottom, data } for the pointer
  let y = 24;
  const title = text => parts.push(svgText(0, y - 10, text, 'font-weight="700"'));
  function add({ content, marks, data }, height) {
    parts.push(content, ...marks.map(([at, text, more]) => svgText(SECTION_LEFT - 6, at + 4, text, `text-anchor="end" ${more}`))); // prettier-ignore
    graphs.push({ bottom: y + height, data });
    y += height + SECTION.gap;
  }
  parts.push(
    ...spans
      .filter((_, i) => !material(analysis.design.layers[i].id, analysis.design).mem)
      .map(([a, b], i) => svgText((a + b) / 2, y - 8, i + 1, 'text-anchor="middle" font-weight="700"')),
  );
  if (name) {
    const { content, middles } = view.plan(y, SECTION.plan),
      x = SECTION_LEFT - 12,
      [from, to] = middles,
      centre = (from + to) / 2;
    parts.push(
      content,
      `<path d="M${x - 4} ${from}h8M${x - 4} ${to}h8M${x} ${from}V${to}" stroke="var(--mut)" fill="none"/>`,
      svgText(x - 6, centre, `${formatNumber(analysis.design.stud.spacing)} mm`, `class="m" text-anchor="middle" transform="rotate(-90 ${x - 6} ${centre})"`), // prettier-ignore
    );
    y += SECTION.plan + SECTION.gap;
    title(`Between the ${name}s, °C`);
  } else parts.push(svgText(0, y - 8, '°C'));
  add(view.between(y, SECTION.temperature), SECTION.temperature);
  if (view.beside) {
    title(`Beside a ${name}, °C`);
    add(view.besideStud(y, SECTION.temperature), SECTION.temperature);
  } else if (name) {
    parts.push(svgText(0, y - 10, missingGraph(name), 'class="m"'));
    y += 26;
  }
  title('Relative humidity, %');
  add(view.humidity(y, SECTION.humidity), SECTION.humidity);
  const { bottom } = graphs.at(-1),
    H = bottom + 22,
    picked = pickedSpan(spans);
  if (picked) {
    const [a, b] = picked,
      x = Math.min(a, b - 3) - 1;
    parts.push(pickedArea(x, 22, Math.max(b - x + 1, 5), bottom - 20));
  }
  parts.push(
    svgText(SECTION_LEFT, H - 4, 'Outside', 'class="m"'),
    svgText(right, H - 4, 'Room', 'class="m" text-anchor="end"'),
  );
  return {
    ...{ view, parts, H },
    graphAt: pointer => graphs.find(g => pointer.y <= g.bottom + SECTION.gap / 2) || graphs.at(-1),
    depthAt: ({ x }) => x,
    cursorAt: ({ x }) => `M${x} 24V${H - 22}`,
  };
}
// Graphs side by side, two in a row where there is little room
function stackedSection(analysis, W) {
  const { design } = analysis,
    { names, air, title, numbers, gap } = STACK,
    deep = STACK.deep + 2 * air,
    view = sectionGraphs(analysis, { start: 0, end: deep, air }),
    { spans, name } = view,
    parts = [],
    graphs = [], // { frame, top, right, data } for the pointer
    isNarrow = W < STACK.narrow;
  const shown = [
    name && { share: 0.8, text: capitalise(name) + 's', graph: view.plan },
    { share: 1.4, text: name ? `Between ${name}s, °C` : 'Temperature, °C', graph: view.between },
    view.beside && { share: 1.4, text: `Beside a ${name}, °C`, graph: view.besideStud },
    { share: 1, text: isNarrow ? 'Humidity, %' : 'Relative humidity, %', graph: view.humidity },
  ].filter(Boolean);
  const rows = isNarrow && shown.length > 2 ? [shown.slice(0, 2), shown.slice(2)] : [shown];
  rows.forEach((row, nth) => {
    const top = nth * (deep + title + numbers + 16) + title,
      free = W - names - 12 - gap * (row.length - 1),
      shares = row.reduce((sum, { share }) => sum + share, 0);
    let x = names;
    row.forEach(({ share, text, graph }, i) => {
      const width = (free * share) / shares,
        frame = turned({ up: hasRoomOnTop(design), deep, base: width, x, y: top }),
        { content, marks, data, middles } = graph(0, width),
        below = top + deep + 16;
      if (!i) parts.push(stackNames(design, spans, frame, { deep, air, left: 0, right: names - 8 }));
      parts.push(svgText(x, top - 9, text, 'font-weight="700"'), frame.draw(content));
      if (marks)
        parts.push(...marks.map(([at, mark, more]) => svgText(frame.place(0, at)[0], below, mark, `text-anchor="middle" ${more}`))); // prettier-ignore
      else {
        const [a, b] = middles.map(at => frame.place(0, at)[0]).sort((p, q) => p - q);
        parts.push(
          `<path d="M${a} ${top + deep + 1}v8M${b} ${top + deep + 1}v8M${a} ${top + deep + 5}H${b}" stroke="var(--mut)" fill="none"/>`,
          svgText((a + b) / 2, below + 4, `${formatNumber(design.stud.spacing)} mm`, 'class="m" text-anchor="middle"'),
        );
      }
      if (data) graphs.push({ frame, top, right: x + width, data });
      x += width + gap;
    });
    const picked = pickedSpan(spans);
    if (picked) {
      const [a, b] = picked.map(depth => graphs.at(-1).frame.place(depth, 0)[1]).sort((p, q) => p - q);
      parts.push(pickedArea(names - 2, a - 1, W - names - 8, Math.max(b - a + 2, 5)));
    }
  });
  let H = rows.length * (deep + title + numbers + 16) - 12;
  if (name && !view.beside) {
    parts.push(svgText(0, H + 10, missingGraph(name), 'class="m"'));
    H += 18;
  }
  const graphAt = ({ x, y }) => {
    const top = graphs.findLast(g => y >= g.top - title)?.top ?? graphs[0].top,
      row = graphs.filter(g => g.top === top);
    return row.find(g => x <= g.right + gap / 2) || row.at(-1);
  };
  return {
    ...{ view, parts, H, graphAt },
    depthAt: pointer => graphAt(pointer).frame.depthAt(pointer.y),
    cursorAt: pointer => {
      const { top } = graphAt(pointer);
      return `M${names} ${clamp(pointer.y, top, top + deep)}H${W - 10}`;
    },
  };
}

function drawSection() {
  const box = $('section-drawing');
  if (!box?.clientWidth || !canDraw()) return;
  const { analysis } = state,
    { design, result } = analysis,
    W = box.clientWidth,
    { view, parts, H, graphAt, depthAt, cursorAt } = (isStacked(design) ? stackedSection : wallSection)(analysis, W),
    { day, from, to, beside, cellX, name } = view;
  box.innerHTML = svg(
    W,
    H,
    'Section through the construction with temperature, dew point and relative humidity' +
      (beside ? `, between the ${name}s and beside one` : '') +
      (isStacked(design) ? `, ${topText(design)}` : ''),
    [HATCH_PATTERNS, ...parts, '<path class="cursor" stroke="var(--ink)" stroke-dasharray="3 3"/>'].join(''),
    'style="color:var(--ink)"',
  );
  $('film-day-label').textContent = dateOfDay(result.startMonth, day.day);
  $('film-day').value = state.filmDay;
  $('film-day').style.setProperty('--p', (state.filmDay / $('film-day').max) * 100 + '%');

  const cursor = box.querySelector('.cursor');
  box.onpointermove = event => {
    const pointer = pointerIn(box, event),
      depth = depthAt(pointer),
      { data } = graphAt(pointer);
    cursor.setAttribute('d', cursorAt(pointer));
    let place = ['Outside', day.Te, day.pe];
    if (depth > to + 4) place = ['Room air', day.Ti, day.pi];
    else if (depth >= from - 4) {
      const distance = cellX(data).map(cell => Math.abs(cell - depth)),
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
