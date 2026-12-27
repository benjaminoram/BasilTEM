// ---------- charts ----------
const SERIES_COLOURS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']; // CSS variables
const svgText = (x, y, text, attributes = '') => `<text x="${x}" y="${y}" ${attributes}>${text}</text>`;
const gridLine = (y, from, to, stroke = 'stroke="var(--line)"') => `<path d="M${from} ${y}H${to}" ${stroke}/>`;
const linePath = points => 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
const svg = (width, height, label, content, attributes = '') =>
  `<svg height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}" ${attributes}>${content}</svg>`;
const swatch = (colour, text) =>
  `<span class="row" style="gap:7px"><i style="background:var(--${colour})"></i>${text}</span>`;

function showTip(event, html) {
  const tip = $('tip');
  tip.innerHTML = html;
  tip.style.display = 'block';
  const { offsetWidth: w, offsetHeight: h } = tip,
    above = event.clientY - h - 14;
  tip.style.left = clamp(event.clientX + 14, 6, Math.max(6, innerWidth - w - 6)) + 'px';
  tip.style.top = (above < 4 ? event.clientY + 18 : above) + 'px';
}
const hideTip = () => ($('tip').style.display = 'none');
// Pointer position inside an element
function pointerIn(element, event) {
  const box = element.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

// Daily values as lines over the months, or over the years if there is more than one.
// options: { startMonth, series: [{ name, colour, data, width }], low, high, unit, digits, label, limit: { value, text } }
const NICE_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
function lineChart(id, { startMonth, series, low, high, unit = '', digits = 1, label, limit }) {
  const box = $(id);
  if (!box) return;
  const W = box.clientWidth,
    H = 230,
    left = 40,
    right = W - 8,
    top = 12,
    bottom = H - 26,
    days = series[0].data.length,
    severalYears = days > DAYS + 5,
    x = day => left + ((right - left) * day) / (days - 1),
    y = value => top + (bottom - top) * (1 - (value - low) / (high - low));

  const range = high - low,
    step = NICE_STEPS.find(s => range / s <= 6) || range / 5,
    levels = [];
  for (let v = Math.ceil(low / step - 1e-9) * step; v <= high + 1e-9; v += step) levels.push(v);
  const grid = levels.map(
    v =>
      gridLine(y(v), left, right) +
      svgText(left - 6, y(v) + 4, formatNumber(v, step < 1 ? 1 : 0), 'class="m" text-anchor="end"'),
  );

  const dates = [];
  for (let day = 0; day <= days; day++) {
    const month = monthOfDay(startMonth, day);
    if (severalYears && day % DAYS === 0) dates.push([day, `Year ${day / DAYS + 1}`]);
    if (!severalYears && (day === 0 || month !== monthOfDay(startMonth, day - 1)))
      dates.push([day, MONTHS_SHORT[month]]);
  }
  const every = severalYears ? Math.ceil((dates.length * 52) / W) : W < 520 ? 2 : 1, // leave out dates that do not fit
    axis = dates
      .filter(([day], i) => i % every === 0 && day < days - 6)
      .map(([day, text]) => svgText(x(day), H - 6, text, 'class="m"'));

  const limitLine =
    limit && limit.value <= high
      ? gridLine(y(limit.value), left, right, 'stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"') +
        svgText(right, y(limit.value) - 5, escapeHtml(limit.text), 'text-anchor="end"')
      : '';
  const spacing = Math.max(1, Math.floor(days / Math.max(200, W))), // days between points, no finer than the screen
    lines = series.map(({ data, colour, width = 2 }) => {
      const points = [];
      for (let day = 0; day < days; day += spacing) points.push([x(day), y(clamp(data[day], low, high))]);
      return `<path d="${linePath(points)}" fill="none" stroke="var(--${colour})" stroke-width="${width}" stroke-linejoin="round"/>`;
    });
  box.innerHTML = svg(
    W,
    H,
    label,
    `${grid.join('')}${axis.join('')}${limitLine}${lines.join('')}<path class="cursor" stroke="var(--ink)" stroke-dasharray="3 3"/>`,
  );

  const cursor = box.querySelector('.cursor');
  box.onpointermove = event => {
    const across = (pointerIn(box, event).x - left) / (right - left),
      day = clamp(Math.round(across * (days - 1)), 0, days - 1),
      year = severalYears ? `, year ${Math.floor(day / DAYS) + 1}` : '',
      values = series.map(s => `<br>${escapeHtml(s.name)}: ${formatNumber(s.data[day], digits)}${unit}`);
    cursor.setAttribute('d', `M${x(day)} ${top}V${bottom}`);
    showTip(event, `<b>${dateOfDay(startMonth, day)}${year}</b>${values.join('')}`);
  };
  box.onpointerleave = () => {
    hideTip();
    cursor.removeAttribute('d');
  };
}

// Section through the construction on one day: temperature and dew point above, relative humidity below
function drawSection() {
  const box = $('section-drawing');
  if (!box || !state.analysis) return;
  const { design, result } = state.analysis,
    day = result.film[state.filmDay] || result.film[0],
    W = box.clientWidth,
    axisWidth = 44,
    right = W - 10,
    air = Math.max(34, W * 0.07), // width of the air on each side
    from = axisWidth + air,
    to = right - air,
    spans = layerSpans(design, to - from).map(([a, b]) => [a + from, b + from]);

  // heights
  const upper = 24,
    upperHeight = 210,
    lower = upper + upperHeight + 34,
    lowerHeight = 130,
    H = lower + lowerHeight + 22;
  const temperatures = result.film.flatMap(f => [...f.T, f.Te, f.Ti]),
    coldest = Math.floor(temperatures.reduce((a, b) => Math.min(a, b)) / 5) * 5,
    warmest = Math.ceil(temperatures.reduce((a, b) => Math.max(a, b)) / 5) * 5,
    yT = t => upper + upperHeight - ((Math.max(t, coldest) - coldest) / (warmest - coldest)) * upperHeight,
    yF = f => lower + lowerHeight - clamp(f, 0, 1) * lowerHeight;

  // lines: outdoor air, every cell, room air
  const cellX = ({ x, layer }) => {
    const [start, end] = result.spans[layer],
      [a, b] = spans[layer];
    return a + ((x - start) / (end - start)) * (b - a);
  };
  const xs = result.cells.map(cellX),
    dewPoint = (t, f) => HX.dewPoint(Math.max(30, f * HX.psat(t))),
    across = (outside, cells, room, y) =>
      linePath([
        [axisWidth, y(outside)],
        [from - 8, y(outside)],
        ...cells.map((v, i) => [xs[i], y(v)]),
        [to + 8, y(room)],
        [to + air, y(room)],
      ]),
    temperature = across(day.Te, day.T, day.Ti, yT),
    dew = across(
      dewPoint(day.Te, day.pe),
      day.T.map((t, i) => dewPoint(t, day.f[i])),
      dewPoint(day.Ti, day.pi),
      yT,
    ),
    humidity = across(day.pe, day.f, day.pi, yF);
  const halo = path =>
      `<path d="${path}" fill="none" stroke="var(--bg)" stroke-width="7" stroke-opacity=".75" stroke-linejoin="round"/>`,
    line = (path, colour) =>
      `<path d="${path}" fill="none" stroke="var(--${colour})" stroke-width="3" stroke-linejoin="round"/>`;

  const layersAt = (y, height) =>
    design.layers.map((l, i) => {
      const m = material(l.id, design),
        [a, b] = spans[i],
        hatch = groupStyle(m)[2],
        area = `x="${a}" y="${y}" width="${b - a}" height="${height}"`;
      if (m.mem) return membraneLine(a, y - 6, y + height + 6, '8 4');
      return `<rect ${area} style="fill:${materialColour(m)}"/>${hatch ? `<rect ${area} fill="url(#hatch-${hatch})"/>` : ''}<path d="M${b} ${y}V${y + height}M${a} ${y}V${y + height}" stroke="var(--ink)" stroke-opacity=".45"/>`;
    });
  const numbers = spans
    .filter((_, i) => !material(design.layers[i].id, design).mem)
    .map(([a, b], i) => svgText((a + b) / 2, upper - 8, i + 1, 'text-anchor="middle" font-weight="700"'));
  const bridges = BRIDGES.filter(bridge => effectOf(bridge, result)).map(bridge => {
    const [height, reach] = { bracket: [0.82, 16], post: [0.86, 26] }[bridge.id];
    return drawBridge(bridge, design, { spans, y: upper + upperHeight * height, reach, width: 4 });
  });

  const faint = 'stroke="var(--ink)" stroke-opacity=".13"',
    level = (y, text) =>
      gridLine(y, axisWidth, right, faint) + svgText(axisWidth - 6, y + 4, text, 'class="m" text-anchor="end"'),
    levels = [];
  for (let t = coldest; t <= warmest; t += warmest - coldest > 30 ? 10 : 5) levels.push(level(yT(t), t));
  for (const f of [0, 0.5, 1]) levels.push(level(yF(f), f * 100));
  const limit =
    gridLine(yF(0.8), axisWidth, right, 'stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"') +
    svgText(axisWidth - 6, yF(0.8) + 4, '80', 'text-anchor="end" font-weight="700"');

  box.innerHTML = svg(
    W,
    H,
    'Section through the construction with temperature, dew point and relative humidity',
    [
      HATCH_PATTERNS,
      ...layersAt(upper, upperHeight),
      ...layersAt(lower, lowerHeight),
      ...bridges,
      ...numbers,
      svgText(0, upper - 8, '°C'),
      ...levels,
      limit,
      svgText(0, lower - 10, 'Relative humidity, %'),
      halo(temperature) + halo(dew) + line(dew, 'd') + line(temperature, 't'),
      halo(humidity) + line(humidity, 'd'),
      svgText(axisWidth, H - 4, 'Outside', 'class="m"'),
      svgText(right, H - 4, 'Room', 'class="m" text-anchor="end"'),
      '<path class="cursor" stroke="var(--ink)" stroke-dasharray="3 3"/>',
    ].join(''),
    'style="color:var(--ink)"',
  );
  $('film-day-label').textContent = dateOfDay(result.startMonth, day.day);
  $('film-day').value = state.filmDay;

  const cursor = box.querySelector('.cursor');
  box.onpointermove = event => {
    const { x } = pointerIn(box, event);
    cursor.setAttribute('d', `M${x} ${upper}V${lower + lowerHeight}`);
    let place = ['Outside', day.Te, day.pe];
    if (x > to + 4) place = ['Room air', day.Ti, day.pi];
    else if (x >= from - 4) {
      const distance = xs.map(cell => Math.abs(cell - x)),
        nearest = distance.indexOf(Math.min(...distance)),
        { layer } = result.cells[nearest];
      place = [material(design.layers[layer].id, design).name, day.T[nearest], day.f[nearest]];
    }
    const [name, t, f] = place;
    showTip(
      event,
      `<b>${escapeHtml(name)}</b><br>${formatNumber(t, 1)} °C, ${formatNumber(Math.min(f, 1) * 100)}% humidity<br>Dew point ${formatNumber(dewPoint(t, f), 1)} °C`,
    );
  };
  box.onpointerleave = hideTip;
}

// Each day of the final year by temperature and humidity, against the limit above which mould can grow
function growthConditionsChart() {
  const box = $('chart-growth');
  if (!box) return;
  const { design, result } = state.analysis,
    position = result.positions[state.position],
    model = HX.VTT[position.mouldClass],
    T = finalYear(position.T),
    RH = finalYear(position.RH),
    W = box.clientWidth,
    H = 330,
    left = 40,
    right = W - 8,
    top = 14,
    bottom = H - 40,
    coldest = Math.min(0, Math.floor(Math.min(...T) / 5) * 5),
    warmest = Math.max(30, Math.ceil(Math.max(...T) / 5) * 5),
    x = t => left + ((right - left) * (t - coldest)) / (warmest - coldest),
    y = rh => top + (bottom - top) * (1 - (rh - 40) / 60),
    needed = t => HX.criticalHumidity(t, model);

  const curve = [];
  for (let t = 0; t <= warmest; t++) curve.push([x(t), y(Math.min(100, needed(t)))]);
  const limit = linePath(curve),
    levels = [40, 60, 80, 100].map(
      rh => gridLine(y(rh), left, right) + svgText(left - 6, y(rh) + 4, rh, 'class="m" text-anchor="end"'),
    ),
    ticks = [];
  for (let t = coldest; t <= warmest; t += 10) ticks.push(svgText(x(t), H - 20, t, 'class="m" text-anchor="middle"'));
  const points = T.map(
    (t, day) =>
      `<circle cx="${x(t).toFixed(1)}" cy="${y(Math.max(40, RH[day])).toFixed(1)}" r="4" fill="var(--s1)" fill-opacity=".55" stroke="var(--bg)" stroke-width=".8"/>`,
  );
  box.innerHTML = svg(
    W,
    H,
    'Daily temperature and humidity compared with mould growth conditions',
    [
      `<path d="${limit}L${x(warmest)} ${y(100)}L${x(0)} ${y(100)}Z" fill="var(--bad)" fill-opacity=".16"/>`,
      `<path d="${limit}" fill="none" stroke="var(--bad)" stroke-width="2"/>`,
      ...levels,
      ...ticks,
      svgText(right, H - 3, 'Temperature, °C. Humidity, % (upright)', 'class="m" text-anchor="end"'),
      svgText(right - 6, y(100) + 18, 'Mould can grow', 'text-anchor="end" font-weight="700"'),
      ...points,
    ].join(''),
  );
  const growthDays = T.filter((t, day) => t > 0 && RH[day] >= needed(t)).length;
  $('chart-growth-text').textContent =
    `${placeTitle(position, design)}: ${growthDays} of 365 days fall in the growth zone for ${MOULD_CLASSES[position.mouldClass].name.toLowerCase()} materials.`;

  box.onpointermove = event => {
    const pointer = pointerIn(box, event),
      distance = T.map((t, day) => (x(t) - pointer.x) ** 2 + (y(RH[day]) - pointer.y) ** 2),
      nearest = Math.min(...distance),
      day = distance.indexOf(nearest);
    if (nearest >= 400) return hideTip();
    showTip(
      event,
      `<b>${dateOfDay(result.startMonth, day)}</b><br>${formatNumber(T[day], 1)} °C, ${formatNumber(RH[day])}%<br>Growth needs ${formatNumber(needed(T[day]))}% or more`,
    );
  };
  box.onpointerleave = hideTip;
}

// Humidity in every layer through the final year. Outside is at the top.
const HUMIDITY_COLOURS = {
  light: ['#f4f8fd', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],
  dark: ['#16222e', '#0e3d7e', '#0f4a96', '#1b64be', '#257de0', '#519ced', '#84b9f3', '#cce3fd'],
};
function humidityColours() {
  const theme =
    document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
  return HUMIDITY_COLOURS[theme];
}
// Colour as [red, green, blue] for a relative humidity, 40 % at the start of the scale and 100 % at its end
function humidityScale() {
  const stops = humidityColours().map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  return f => {
    const place = clamp(((f * 100 - 40) / 60) * 7, 0, 6.999),
      i = Math.floor(place);
    return stops[i].map((a, channel) => a + (stops[i + 1][channel] - a) * (place - i));
  };
}
// Index of the calculated cell shown in each row of pixels
function cellsByRow(result, spans, height) {
  const lastLayer = spans.length - 1;
  return Array.from({ length: height }, (_, y) => {
    const found = spans.findIndex(([from, to]) => to > from && y >= from && y < to),
      layer = found < 0 ? lastLayer : found,
      [from, to] = spans[layer],
      [start, end, firstCell, lastCell] = result.spans[layer],
      depth = start + ((y + 0.5 - from) / (to - from)) * (end - start);
    let cell = Math.max(firstCell, 0);
    while (cell < lastCell && result.cells[cell + 1].x - result.cells[cell + 1].dx / 2 <= depth) cell++;
    return cell;
  });
}
function humidityChart() {
  const box = $('chart-humidity');
  if (!box) return;
  const { design, result } = state.analysis,
    { film, startMonth } = result,
    W = box.clientWidth,
    H = 260,
    spans = layerSpans(design, H),
    rows = cellsByRow(result, spans, H),
    colourOf = humidityScale();

  const canvas = document.createElement('canvas');
  canvas.width = film.length;
  canvas.height = H;
  canvas.style.cssText = `width:100%;height:${H}px;display:block;border-radius:4px`;
  const context = canvas.getContext('2d'),
    image = context.createImageData(film.length, H);
  rows.forEach((cell, y) =>
    film.forEach((day, x) => image.data.set([...colourOf(day.f[cell]), 255], (y * film.length + x) * 4)),
  );
  context.putImageData(image, 0, 0);

  let number = 0;
  const layers = design.layers.map((l, i) => {
    if (material(l.id, design).mem) return '';
    const [from, to] = spans[i];
    number++;
    const label =
      to - from > 14
        ? svgText(
            6,
            (from + to) / 2 + 5,
            number,
            'font-weight="700" style="paint-order:stroke;stroke:var(--bg);stroke-width:4px"',
          )
        : '';
    return gridLine(to, 0, W, 'stroke="var(--bg)" stroke-width="1.5"') + label;
  });
  const months = film.map(({ day }, i) => {
    const month = monthOfDay(startMonth, day),
      isNew = i > 0 && month !== monthOfDay(startMonth, film[i - 1].day);
    if (!isNew || (W <= 520 && month % 2)) return '';
    return svgText((W * i) / film.length, H + 18, MONTHS_SHORT[month], 'class="m"');
  });
  const overlay = document.createElement('div');
  overlay.innerHTML = `<svg height="${H + 24}" viewBox="0 0 ${W} ${H + 24}" style="margin-top:-${H}px;pointer-events:none">${layers.join('')}${months.join('')}</svg>`;
  box.replaceChildren(canvas, overlay);

  const filmDayAt = event => {
    const across = pointerIn(canvas, event).x / canvas.getBoundingClientRect().width;
    return clamp(Math.floor(across * film.length), 0, film.length - 1);
  };
  canvas.onpointermove = event => {
    const cell = rows[clamp(Math.floor(pointerIn(canvas, event).y), 0, H - 1)],
      day = film[filmDayAt(event)],
      { name } = material(design.layers[result.cells[cell].layer].id, design);
    showTip(
      event,
      `<b>${escapeHtml(name)}</b><br>${dateOfDay(startMonth, day.day)}: ${formatNumber(Math.min(1, day.f[cell]) * 100)}% humidity, ${formatNumber(day.T[cell], 1)} °C`,
    );
  };
  canvas.onpointerleave = hideTip;
  canvas.onclick = event => {
    state.filmDay = filmDayAt(event);
    drawSection();
  };
}

// Condensed water held at the end of each month
function condensationChart() {
  const box = $('chart-condensation');
  if (!box) return;
  const months = state.analysis.result.monthly.hist.map(({ month, held }) => ({ month, grams: held * 1000 })),
    most = Math.max(10, ...months.map(m => m.grams)),
    W = box.clientWidth,
    H = 210,
    left = 42,
    base = 180,
    fullHeight = 150,
    width = (W - left - 2) / 12;
  const levels = [0, 0.5, 1].map(
    share =>
      gridLine(base - share * fullHeight, 40, W) +
      svgText(34, base + 4 - share * fullHeight, formatNumber(most * share), 'class="m" text-anchor="end"'),
  );
  const bars = months.map(({ month, grams }, i) => {
    const height = (grams / most) * fullHeight,
      straight = Math.max(0, height - 4), // below the rounded corners
      x = left + i * width,
      bar = `<path d="M${x} ${base}v${-straight}q0 -4 4 -4h${Math.max(1, width - 10)}q4 0 4 4v${straight}z" fill="var(--s1)"/>`,
      name = svgText(x + width / 2, 200, MONTHS_SHORT[month], 'class="m" text-anchor="middle"');
    return (height < 0.5 ? '' : bar) + (W > 480 || i % 2 === 0 ? name : '');
  });
  box.innerHTML = svg(W, H, 'Accumulated condensation by month', levels.join('') + bars.join(''));
  box.onpointermove = event => {
    const shown = months[Math.floor((pointerIn(box, event).x - left) / width)];
    if (!shown) return hideTip();
    showTip(event, `<b>${MONTHS[shown.month]}</b><br>${formatNumber(shown.grams)} g/m² held at month end`);
  };
  box.onpointerleave = hideTip;
}

// Positions shown in the mould chart: those that count, and the chosen one
const shownPositions = () =>
  state.analysis.result.positions
    .map((position, index) => ({ position, index }))
    .filter(({ position, index }) => !position.info || index === state.position)
    .slice(0, SERIES_COLOURS.length);

function drawCharts() {
  if (state.page !== 'results' || !state.analysis) return;
  const { design, result } = state.analysis,
    { startMonth, timber, totalWater } = result,
    shown = shownPositions(),
    highestIndex = Math.max(3.4, ...shown.map(({ position }) => position.max + 0.3));
  drawSection();
  growthConditionsChart();
  humidityChart();
  condensationChart();
  lineChart('chart-mould', {
    startMonth,
    label: 'Mould index over time',
    low: 0,
    high: Math.min(6, Math.ceil(highestIndex)),
    limit: { value: GROWTH_VISIBLE, text: 'Visible growth' },
    series: shown.map(({ position, index }, i) => ({
      name: placeTitle(position, design),
      colour: SERIES_COLOURS[i],
      data: position.M,
      width: index === state.position ? 3.5 : 2,
    })),
  });
  if (timber.length) {
    const wettest = timber.flatMap(t => t.moisture).reduce((a, b) => Math.max(a, b));
    lineChart('chart-timber', {
      startMonth,
      label: 'Timber moisture content',
      unit: '%',
      low: 0,
      high: Math.max(24, Math.ceil(wettest / 5) * 5),
      limit: { value: 20, text: '20%, solid timber' },
      series: timber.map((t, i) => ({
        name: shortName(design.layers[t.layer].id, design),
        colour: SERIES_COLOURS[i],
        data: t.moisture,
      })),
    });
  }
  const least = Math.min(...totalWater),
    most = Math.max(...totalWater),
    margin = Math.max((most - least) * 0.1, 0.05);
  lineChart('chart-water', {
    startMonth,
    label: 'Total water in the construction',
    unit: ' kg/m²',
    digits: 2,
    low: Math.max(0, least - margin),
    high: most + margin,
    series: [{ name: 'Total water', colour: 's1', data: totalWater }],
  });
  lineChart('chart-air', {
    startMonth,
    label: 'Room and outdoor humidity',
    unit: '%',
    digits: 0,
    low: 0,
    high: 100,
    series: [
      { name: 'Room', colour: 's2', data: finalYear(result.room.RH) },
      { name: 'Outside', colour: 's1', data: finalYear(result.outdoor.RH) },
    ],
  });
}
