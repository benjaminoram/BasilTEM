// ---------- the live panel in basilcad ----------
const AIR_NAMES = { room: 'Room', outdoors: 'Outdoors', gap: 'Still air' };
const SIDE_NAMES = { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
const signed = (value, digits) => (value > 0 ? '+' : '') + formatNumber(value, digits).replace('-', '−');

// ---------- head: the main figures and the tabs ----------
const PANEL_TABS = { build: 'Build-up', heat: 'Heat', moisture: 'Moisture', setup: 'Set-up' };
const REFRESH = 'M20 12a8 8 0 1 1-2.800-6.100M20.500 2.500v5h-5';
// What the edits have changed: [ψ, factor], or null for one that is as before
function panelChange({ psi, factor }) {
  const { first } = panel,
    change = [psi != null && first?.psi != null ? psi - first.psi : 0, first ? factor - first.factor : 0];
  return [Math.abs(change[0]) >= 0.0005 ? signed(change[0], 3) : null, Math.abs(change[1]) >= 0.005 ? signed(change[1], 2) : null]; // prettier-ignore
}
function panelHead(moisture) {
  const { result, message, tab } = panel,
    figure = (value, name, change) =>
      `<div><b>${value}</b><span>${name}${change ? ` <em>${change}</em>` : ''}</span></div>`,
    [psi, factor] = result ? panelChange(result) : [];
  // figures of an earlier drawing are faded
  return `<div class="strip${message ? ' old' : ''}">${result ? icon(judgeJunction(result).status) : ''}<div class="figures">
      ${figure(result?.psi == null ? '–' : formatNumber(result.psi, 3), psi ? 'ψ' : 'ψ<i>, W/mK</i>', psi)}
      ${figure(result ? formatNumber(result.factor, 2) : '–', 'Factor', factor)}
      ${figure(result ? `${formatNumber(coldestOf(result), 1)} °C` : '–', 'Coldest<i> surface</i>')}
    </div></div>
  <div class="tabs">${Object.entries(PANEL_TABS).map(([key, name]) => `<div class="tab${key === tab ? ' on' : ''}">${button(name, 'panelTab', { value: key, pressed: key === tab })}${key === 'moisture' ? moistureMark(moisture) : ''}</div>`).join('')}</div>`; // prettier-ignore
}
const coldestOf = ({ climate, factor }) => climate.outside + factor * (climate.inside - climate.outside);
// Beside the name of the tab: the verdict. Grey with an arrow over it once it is out of date, to check again
function moistureMark({ status, isOld, canRun }) {
  if (panel.moisture?.running) return '<span class="turning" role="img" aria-label="Checking moisture"></span>';
  if (!status) return '';
  if (!isOld) return icon(status);
  return `<button class="again" data-action="panelMoisture" title="Out of date. Check moisture again" aria-label="Moisture check is out of date. Check again"${canRun ? '' : ' disabled'}>${icon(status)}${symbol(REFRESH)}</button>`; // prettier-ignore
}
function panelMessage() {
  const { message, result, layout, tab } = panel;
  if (!message) return '';
  const toPicture = layout?.problem && tab !== 'heat' ? `<p>${button('Show the picture', 'panelTab', { value: 'heat' })}</p>` : ''; // prettier-ignore
  return note({ warning: !!result, title: message.title, text: escapeHtml(message.text) + toPicture });
}

// ---------- Heat ----------
function panelHeat() {
  const { result, message, view, layout } = panel,
    old = message ? ' class="old" inert' : '',
    toggle = (key, name) => button(name, 'panelView', { value: key, pressed: view === key }),
    hint = layout ? '<p class="note">Tap the name of an air to change it. Tap an arrow where a wall, roof or floor goes on.</p>' : ''; // prettier-ignore
  if (!result) return `<div id="panel-map"></div>${hint}`;
  const { status, title, text } = judgeJunction(result);
  return `<div id="panel-map"${message && !layout ? ' class="old"' : ''}></div>${hint}
  <div${old}>
    <div class="switch">${toggle('temperature', 'Temperature')}${toggle('materials', 'Materials')}</div>
    ${view === 'materials' ? junctionKeyLine(result.map) : ''}
    <p class="st">${icon(status)}${title}</p>
    ${panelChange(result).some(Boolean) ? `<p class="note">The changes beside the figures are since you opened the drawing or last chose this. ${button('Compare from here', 'panelCompare', { link: true })}</p>` : ''}
    <details data-kept="more"><summary>About this result</summary>
      <p>${text}</p>
      <table>${panelFacts(result).map(([name, value]) => `<tr><td>${name}</td><td class="n">${value}</td></tr>`).join('')}</table>
      <p class="note">Steady heat flow in two dimensions (BS EN ISO 10211). Use it to compare options. It is not a value for SAP or building control.</p>
    </details>
  </div>`; // prettier-ignore
}
function panelFacts(result) {
  if (panel.junction) return [
    ...(result.steps.length ? [['Differs from the build-up', `At the ${result.steps.join(' and ')} of the red frame. ψ includes the difference`]] : []), // prettier-ignore
    ...(usesOwnWeather(panel.junction) ? [['Weather', 'The usual weather of the place. Your weather file stays in BasilTEM']] : []), // prettier-ignore
    ...junctionFacts(panel.junction, result),
  ]; // prettier-ignore
  const { flanks, loose, climate, gaps, change, settled, factorUsual } = result;
  return [
    ...(loose ? [['ψ', `Not known: at the ${loose} an element reaches the corner of the drawing, so it has no U-value. Draw air on both of its sides, or switch that side off`]] : []), // prettier-ignore
    ['Taken off as plain area', flanks.map(f => `${SIDE_NAMES[f.side]}: ${formatNumber(f.length, 2)} m on the room side, U = ${formatNumber(f.U, 2)}`).join('<br>') || 'Nothing'], // prettier-ignore
    ...spreadFacts(),
    ...(gaps.length ? [['Closed gaps', `${gaps.map(([w, h]) => `${w} × ${h} mm`).join(', ')}, taken as still air`]] : []), // prettier-ignore
    ['Factor needed for this climate and room', `${formatNumber(climate.needed, 2)}, or ${formatNumber(climate.neededHigh, 2)} with high moisture`], // prettier-ignore
    ['Factor as in BR 497, for comparison with 0.75', formatNumber(factorUsual, 2)],
    ['Grid check', settled ? `A finer grid changes ψ by ${formatNumber(change, 4)}` : `Not settled: a finer grid still changes ψ by ${formatNumber(change, 3)}`], // prettier-ignore
  ];
}
const usesOwnWeather = ({ wallDesign }) => !!wallDesign.conditions.useWeatherFile;

const shapeCount = n => (n === 1 ? '1 shape' : `${n} shapes`);

// Puts html where it differs, so that an open list or part stays as it is
function putHtml(id, html) {
  const box = $(id);
  if (box.dataset.shown === String(html.length) && box.shownHtml === html) return false;
  const open = [...box.querySelectorAll('details[open]')].map(d => d.dataset.kept),
    focused = box.contains(document.activeElement) && document.activeElement.id;
  box.innerHTML = html;
  box.shownHtml = html;
  box.dataset.shown = html.length;
  open.forEach(kept => box.querySelector(`details[data-kept="${kept}"]`)?.setAttribute('open', ''));
  if (focused) $(focused)?.focus({ preventScroll: true });
  return true;
}
function drawPanel() {
  const parts = plainParts(),
    moisture = moistureOf(parts),
    body = { build: panelBuildUp, heat: panelHeat, moisture: panelMoisture, setup: panelSetup }[panel.tab];
  putHtml('panel-head', panelHead(moisture));
  // on the Build-up tab the row for the selected lines is in the list
  putHtml('panel-body', (panel.tab === 'build' ? '' : selectedLinesRow()) + (panel.tab === 'setup' ? '' : panelMessage()) + body(parts, moisture)); // prettier-ignore
  $('panel').classList.toggle('picking', !!panel.picking);
  drawPanelMap();
  if (panel.tab === 'moisture') drawMonths();
}

// ---------- picture ----------
const PANEL_MAP = { width: 560, height: 420, least: 260, rest: 200 }; // px. rest: what stays in view beside the picture
const panelMapHeight = () => clamp(innerHeight - PANEL_MAP.rest, PANEL_MAP.least, PANEL_MAP.height);
function drawPanelMap() {
  const box = $('panel-map'),
    { result, layout, message, view } = panel;
  if (!box?.clientWidth) return;
  if (result && !message)
    drawSectionMap(box, result, { name: 'Detail', view, noAirNames: !!layout, height: panelMapHeight() });
  else if (layout) drawPanelSketch(box);
  else if (result) return drawSectionMap(box, result, { name: 'Detail', view, height: panelMapHeight() });
  else return box.replaceChildren();
  if (layout) {
    nameAirs(box.firstChild);
    nameSides(box.firstChild);
  }
}
// The shapes alone, while there is no result
function drawPanelSketch(box) {
  const [left, right, bottom, top] = panel.layout.box,
    scale = Math.min(Math.min(box.clientWidth, PANEL_MAP.width) / (right - left), panelMapHeight() / (top - bottom)),
    [W, H] = [(right - left) * scale, (top - bottom) * scale].map(Math.round),
    at = (x, y) => `${((x - left) * scale).toFixed(1)} ${((top - y) * scale).toFixed(1)}`,
    paths = panel.shapes.map(({ points, ...m }) => `<path d="M${pairs(points).map(([x, y]) => at(x, y)).join('L')}Z" style="fill:${partColour(m)}" fill-rule="evenodd" stroke="var(--ink)" stroke-opacity=".7"/>`), // prettier-ignore
    holder = document.createElement('div');
  holder.style.cssText = `position:relative;width:${W}px;height:${H}px;border:1px solid var(--line);border-radius:4px;overflow:hidden;box-sizing:content-box`;
  holder.innerHTML = svg(W, H, 'Shapes of the drawing', paths.join(''), `width="${W}" style="display:block"`);
  box.replaceChildren(holder);
}
// An arrow at every side, filled where the building goes on
const SIDE_ARROWS = { left: 'M15 5l-8 7 8 7z', right: 'M9 5l8 7-8 7z', top: 'M5 15l7-8 7 8z', bottom: 'M5 9l7 8 7-8z' };
function nameSides(holder) {
  for (const [side, path] of Object.entries(SIDE_ARROWS)) {
    const goesOn = !!panel.layout.cuts[side];
    holder.insertAdjacentHTML('beforeend', `<button class="side ${side}" data-action="panelCut" data-value="${side}" aria-pressed="${goesOn}" aria-label="${SIDE_NAMES[side]}: the building goes on" title="${goesOn ? 'The building goes on here' : 'Nothing goes on here'}">${symbol(path)}</button>`); // prettier-ignore
  }
}
// A button on every space, which changes what the air there is. Narrow gaps have none, but can be tapped all the same
const LEAST_BUTTON = 26, // px
  ARROW = 30, // px from the edge
  ARROW_REACH = 24; // px on each side of its middle
function nameAirs(holder) {
  const [left, right, , top] = panel.layout.box,
    scale = holder.clientWidth / (right - left);
  panel.layout.regions.forEach((region, n) => {
    const [a, b, c, d] = region.rectangles ? largestRectangle(region.rectangles) : squareIn(region),
      size = Math.min(c - a, d - b) * scale;
    if (size < LEAST_BUTTON && region.usual === 'gap') return;
    const name = document.createElement('button');
    Object.assign(name, { type: 'button', className: 'air ' + region.kind, textContent: AIR_NAMES[region.kind] });
    Object.assign(name.dataset, { action: 'panelAir', value: n });
    name.title = 'Tap to change what this air is';
    holder.append(name);
    const { clientWidth: W, clientHeight: H } = holder,
      [w, h] = [name.offsetWidth, name.offsetHeight],
      // clear of the arrows, so somewhere along the space if not in its middle
      places = [0.5, 0.25, 0.75].map(share => [
        clamp((a + (c - a) * share - left) * scale - w / 2, 2, Math.max(2, W - w - 2)),
        clamp((top - (d - (d - b) * share)) * scale - h / 2, 2, Math.max(2, H - h - 2)),
      ]),
      isClear = ([x, y]) => {
        const beside = (from, size, all) => Math.abs(from + size / 2 - all / 2) < size / 2 + ARROW_REACH;
        return !((x < ARROW || x + w > W - ARROW) && beside(y, h, H)) && !((y < ARROW || y + h > H - ARROW) && beside(x, w, W)); // prettier-ignore
      },
      [x, y] = places.find(isClear) ?? places[0];
    name.style.left = x + 'px';
    name.style.top = y + 'px';
  });
}
// The square in the widest part of a space between sloping or curved edges
const squareIn = ({ at: [x, y], reach }) => [x - reach * Math.SQRT1_2, y - reach * Math.SQRT1_2, x + reach * Math.SQRT1_2, y + reach * Math.SQRT1_2]; // prettier-ignore
// The cells of a space are cut by every line of the drawing. This joins those that make up the roundest free rectangle
function largestRectangle(rectangles) {
  const xs = [...new Set(rectangles.flatMap(([a, , c]) => [a, c]))].sort((a, b) => a - b),
    ys = [...new Set(rectangles.flatMap(([, b, , d]) => [b, d]))].sort((a, b) => a - b),
    index = (list, v) => list.indexOf(v),
    free = new Set(rectangles.map(([a, b]) => index(xs, a) + ',' + index(ys, b)));
  let best = rectangles[0],
    most = 0;
  for (const key of free) {
    const [i, j] = key.split(',').map(Number);
    let highest = Infinity;
    for (let m = i; free.has(m + ',' + j); m++) {
      let n = j;
      while (n < highest && free.has(m + ',' + n)) n++;
      highest = n;
      const [w, h] = [xs[m + 1] - xs[i], ys[highest] - ys[j]],
        score = Math.min(w, h) + Math.sqrt(w * h) / 100;
      if (score > most) [most, best] = [score, [xs[i], ys[j], xs[m + 1], ys[highest]]];
    }
  }
  return best;
}
