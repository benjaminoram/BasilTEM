// ---------- the live panel in basilcad ----------
const SIDE_NAMES = { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom', middle: 'Middle' };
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
    figure = (value, name, change, id, about) =>
      `<div><b>${value}</b>${result ? infoButton(id, about) : ''}<span>${name}${change ? ` <em>${change}</em>` : ''}</span></div>`,
    [psi, factor] = result ? panelChange(result) : [];
  // figures of an earlier drawing are faded
  return `<div class="strip${message ? ' old' : ''}">${result ? icon(judgeJunction(result).status) : ''}<div class="figures">
      ${figure(result?.psi == null ? '–' : formatNumber(result.psi, 3), psi ? 'ψ' : 'ψ<i>, W/mK</i>', psi, 'psi', 'ψ')}
      ${figure(result ? formatNumber(result.factor, 2) : '–', 'Factor', factor, 'factor', 'the factor')}
      ${figure(result ? `${formatNumber(coldestOf(result), 1)} °C` : '–', 'Coldest<i> surface</i>', null, 'coldest', 'the coldest surface')}
    </div></div>${result ? aboutFigures(result, psi) : ''}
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
    hint = layout ? '<p class="note">Tap a name to change what the air at its arrow is. The triangles say whether the building continues past each side or ends there. Tap one to change it.</p>' : ''; // prettier-ignore
  if (!result) return `<div id="panel-map"></div>${hint}${aboutOpenings()}`;
  const { status, title, text } = judgeJunction(result);
  return `<div id="panel-map"${message && !layout ? ' class="old"' : ''}></div>${hint}${aboutOpenings()}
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
// Bands that hold the room and the outdoor air apart, where nothing is drawn
function aboutOpenings() {
  const count = panel.layout?.openings.length;
  if (!count) return '';
  return `<p class="note">${count === 1 ? 'An opening is' : count + ' openings are'} closed with a gray band, as by a window or door frame that is left out of the calculation. Draw the frame to have it in its real place. Where a wall continues instead, tap the triangle of that side.</p>`; // prettier-ignore
}
function panelFacts(result) {
  if (panel.junction) return [
    ...(result.steps.length ? [['Differs from the build-up', `At the ${result.steps.join(' and ')} of the red frame. ψ includes the difference`]] : []), // prettier-ignore
    ...(usesOwnWeather(panel.junction) ? [['Weather', 'The usual weather of the place. Your weather file stays in BasilTEM']] : []), // prettier-ignore
    ...junctionFacts(panel.junction, result),
  ]; // prettier-ignore
  const { flanks, loose, climate, gaps, change, settled, factorUsual } = result,
    isGroundCut = flanks.some(({ side, layers, below }) => side === loose && [...(below ?? []), ...layers].some(({ cat }) => cat === 'Ground')); // prettier-ignore
  return [
    ...(loose ? [['ψ', isGroundCut ? 'Not known: the ground goes on past two sides of the drawing. For ψ, switch the side below or behind the ground off with its triangle' : `Not known: at the ${loose} an element reaches the corner of the drawing, so it has no U-value. Draw air on both of its sides, or switch that side off`]] : []), // prettier-ignore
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
  const all = allParts(),
    parts = all.filter(({ between }) => !between),
    moisture = moistureOf(parts),
    body = { build: panelBuildUp, heat: panelHeat, moisture: panelMoisture, setup: panelSetup }[panel.tab];
  putHtml('panel-head', panelHead(moisture));
  // on the Build-up tab the row for the selected lines is in the list
  putHtml('panel-body', (panel.tab === 'build' ? '' : selectedLinesRow()) + (panel.tab === 'setup' ? '' : panelMessage()) + body(panel.tab === 'build' ? all : parts, moisture)); // prettier-ignore
  $('panel').classList.toggle('picking', !!panel.picking);
  drawPanelMap();
  if (panel.tab === 'moisture') drawMonths();
}

// ---------- picture ----------
const PANEL_MAP = { width: 560, height: 540, least: 300, rest: 200 }; // px. rest: what stays in view beside the picture
const panelMapHeight = () => clamp(innerHeight - PANEL_MAP.rest, PANEL_MAP.least, PANEL_MAP.height);
function drawPanelMap() {
  const box = $('panel-map'),
    { result, layout, message, view } = panel;
  if (!box?.clientWidth) return;
  const drawResult = (holder, height) =>
      drawSectionMap(holder, result, { name: 'Detail', view, noAirNames: true, height }),
    height = panelMapHeight();
  if (layout)
    drawWithMarkers(box, { edges: layout.box, regions: layout.regions, cuts: layout.cuts, beyond: layout.beyond, height, drawMap: result && !message ? drawResult : drawPanelSketch }); // prettier-ignore
  else if (result)
    drawWithMarkers(box, { edges: result.map.box.map(v => v * 1000), regions: airsOfSection(result.map), cuts: null, height, drawMap: drawResult }); // prettier-ignore
  else box.replaceChildren();
}
// The shapes alone, while there is no result
function drawPanelSketch(box, height) {
  const [left, right, bottom, top] = panel.layout.box,
    scale = Math.min(box.clientWidth / (right - left), height / (top - bottom)),
    [W, H] = [(right - left) * scale, (top - bottom) * scale].map(Math.round),
    at = (x, y) => `${((x - left) * scale).toFixed(1)} ${((top - y) * scale).toFixed(1)}`,
    bands = panel.layout.openings.map(points => ({ points, cat: 'Frame' })),
    paths = [...bands, ...panel.shapes].map(({ points, ...m }) => `<path d="M${pairs(points).map(([x, y]) => at(x, y)).join('L')}Z" style="fill:${partColour(m)}" fill-rule="evenodd" stroke="var(--ink)" stroke-opacity=".7"/>`), // prettier-ignore
    holder = document.createElement('div');
  holder.style.cssText = `position:relative;width:${W}px;height:${H}px;border:1px solid var(--line);border-radius:4px;overflow:hidden;box-sizing:content-box`;
  holder.innerHTML = svg(W, H, 'Shapes of the drawing', paths.join(''), `width="${W}" style="display:block"`);
  box.replaceChildren(holder);
}
