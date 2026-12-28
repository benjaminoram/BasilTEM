// ---------- the live panel in basilcad ----------
const AIR_NAMES = { room: 'Room', outdoors: 'Outdoors', gap: 'Still air' };
const SIDE_NAMES = { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
const signed = (value, digits) => (value > 0 ? '+' : '') + formatNumber(value, digits).replace('-', '−');

function panelResult() {
  const { result, message, first, view } = panel,
    warning = message ? note({ warning: !!result, title: message.title, text: escapeHtml(message.text) }) : '';
  if (!result) return `${warning || '<p class="waiting">Calculating…</p>'}<div id="panel-map"></div>`;
  const { psi, factor, climate } = result,
    { status, title, text } = judgeJunction(result),
    change = [psi != null && first?.psi != null ? psi - first.psi : 0, factor - first.factor],
    hasChanged = Math.abs(change[0]) >= 0.0005 || Math.abs(change[1]) >= 0.005,
    toggle = (key, name) => button(name, 'panelView', { value: key, pressed: view === key }),
    coldest = climate.outside + factor * (climate.inside - climate.outside);
  // figures of an earlier drawing are faded
  return `${warning}<div${message ? ' class="old" inert' : ''}>
    <div class="figures">
      <div><b>${psi == null ? '–' : formatNumber(psi, 3)}</b><span>ψ, W/mK</span></div>
      <div><b>${formatNumber(factor, 2)}</b><span>Temperature factor</span></div>
      <div><b>${formatNumber(coldest, 1)} °C</b><span>Coldest surface</span></div>
    </div>
    <p class="note">${hasChanged ? `Change: ψ ${psi == null || first.psi == null ? '–' : signed(change[0], 3)}, factor ${signed(change[1], 2)} ${button('Compare from here', 'panelCompare', { link: true })}` : 'Edit the drawing to see what changes.'}</p>
    <p class="st">${icon(status)}${title}</p>
    <div class="views">${toggle('temperature', 'Temperature')}${toggle('materials', 'Materials')}</div>
  </div>
  <div id="panel-map"${message && !panel.layout ? ' class="old"' : ''}></div>
  <div${message ? ' class="old" inert' : ''}>
    ${view === 'materials' ? junctionKeyLine(result.map) : ''}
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
    ...(usesOwnWeather(panel.junction) ? [['Weather', 'The usual weather of the place. Your weather file stays in BasilWET']] : []), // prettier-ignore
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

const leftOutOptions = Object.entries(LEFT_OUT).map(([id, { name }]) => [id, name.replace(' of the calculation', '')]);
const typeOptions = [...leftOutOptions, ...Object.entries(NO_MATERIAL)];
const choiceName = id => NO_MATERIAL[id] ?? LEFT_OUT[id]?.name ?? MATERIALS[id].name;
// The types whose material comes from their name. Each can be given another one
function matchedTypes() {
  const { matched, detail } = panel;
  if (!matched.length) return '';
  const row = ({ typeName, count, id, usual }, n) => {
    const automatic = id === usual,
      first = usual ? `${choiceName(usual)} (from the name)` : 'Leave out',
      options = drawnMaterialOptions(automatic ? '' : id, typeOptions).replace('Choose a material', escapeHtml(first));
    return field(`panel-matched-${n}`, `${escapeHtml(typeName)}, ${shapeCount(count)}`, `<select id="panel-matched-${n}" data-panel="type" data-type="${escapeHtml(typeName)}">${options}</select>`); // prettier-ignore
  };
  if (!detail) return `<h3>Materials found by the names of your types</h3><p class="note">${matched.map(({ typeName, id }) => `${escapeHtml(typeName)}: ${escapeHtml(choiceName(id))}`).join('<br>')}</p>`; // prettier-ignore
  return `<h3>Materials found by the names of your types</h3>${matched.map(row).join('')}`;
}
const shapeCount = n => (n === 1 ? '1 shape' : `${n} shapes`);
function panelSettings() {
  const { selected, detail, leftOut } = panel,
    material = `<h3>Material of the selected shapes</h3>
    <div class="f"><select id="panel-material" data-panel="material" aria-label="Material of the selected shapes"${selected ? '' : ' disabled'}>${drawnMaterialOptions('', leftOutOptions)}</select>
    <small>${selected ? `${shapeCount(selected)} selected in the drawing.` : 'Select closed shapes in the drawing first.'} For a material of your own, name a type like “Cork board, λ 0.04”.</small></div>`; // prettier-ignore
  if (!detail) return material + matchedTypes();
  const design = detailDesign(detail),
    { setting } = settingFields(design, 'panel-'),
    placeField = key => setting('conditions.' + key, { help: '' }).replace(`data-setting="conditions.${key}"`, `data-panel="${key}"`), // prettier-ignore
    cuts = panel.layout?.cuts ?? {};
  return `${material}
  ${matchedTypes()}
  ${leftOut.length ? `<h3>Left out, because their type names no material</h3>${leftOut.slice(0, 12).map(({ typeName, count }, n) => (typeName ? field(`panel-type-${n}`, `${escapeHtml(typeName)}, ${shapeCount(count)}`, `<select id="panel-type-${n}" data-panel="type" data-type="${escapeHtml(typeName)}">${drawnMaterialOptions('', typeOptions)}</select>`) : `<p class="note">${shapeCount(count)} without a type</p>`)).join('')}` : ''}
  ${panel.layout ? `<h3>Sides where walls, roofs or floors go on</h3>
  <div class="views">${Object.entries(SIDE_NAMES).map(([side, name]) => button(name, 'panelCut', { value: side, pressed: !!cuts[side] })).join('')}</div>` : ''}
  ${panel.layout ? panelStuds() : ''}
  <h3>The drawing is seen</h3>
  <div class="views">${button('From the side', 'panelPlan', { value: 'section', pressed: !detail.plan })}${button('From above', 'panelPlan', { value: 'plan', pressed: detail.plan })}</div>
  <h3>Place and room</h3>
  ${placeField('climate')}${placeField('room')}`; // prettier-ignore
}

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
  putHtml('panel-result', panelResult());
  putHtml('panel-moisture', panelMoisture());
  putHtml('panel-settings', panelSettings());
  drawPanelMap();
}

// ---------- picture ----------
const PANEL_MAP = { width: 560, height: 420 }; // px at most
function drawPanelMap() {
  const box = $('panel-map'),
    { result, layout, message, view } = panel;
  if (!box?.clientWidth) return;
  if (result && !message) drawSectionMap(box, result, { name: 'Detail', view, noAirNames: !!layout });
  else if (layout) drawPanelSketch(box);
  else if (result) return drawSectionMap(box, result, { name: 'Detail', view });
  else return box.replaceChildren();
  if (layout) nameAirs(box.firstChild);
}
// The shapes alone, while there is no result
function drawPanelSketch(box) {
  const [left, right, bottom, top] = panel.layout.box,
    scale = Math.min(Math.min(box.clientWidth, PANEL_MAP.width) / (right - left), PANEL_MAP.height / (top - bottom)),
    [W, H] = [(right - left) * scale, (top - bottom) * scale].map(Math.round),
    at = (x, y) => `${((x - left) * scale).toFixed(1)} ${((top - y) * scale).toFixed(1)}`,
    paths = panel.shapes.map(({ points, ...m }) => `<path d="M${pairs(points).map(([x, y]) => at(x, y)).join('L')}Z" style="fill:${partColour(m)}" fill-rule="evenodd" stroke="var(--ink)" stroke-opacity=".7"/>`), // prettier-ignore
    holder = document.createElement('div');
  holder.style.cssText = `position:relative;width:${W}px;height:${H}px;border:1px solid var(--line);border-radius:4px;overflow:hidden;box-sizing:content-box`;
  holder.innerHTML = svg(W, H, 'Shapes of the drawing', paths.join(''), `width="${W}" style="display:block"`);
  box.replaceChildren(holder);
}
// A button on every space, which changes what the air there is. Narrow gaps have none, but can be tapped all the same
const LEAST_BUTTON = 26; // px
function nameAirs(holder) {
  const [left, right, , top] = panel.layout.box,
    scale = holder.clientWidth / (right - left);
  panel.layout.regions.forEach((region, n) => {
    const [a, b, c, d] = largestRectangle(region.rectangles),
      size = Math.min(c - a, d - b) * scale;
    if (size < LEAST_BUTTON && region.usual === 'gap') return;
    const name = document.createElement('button');
    Object.assign(name, { type: 'button', className: 'air ' + region.kind, textContent: AIR_NAMES[region.kind] });
    Object.assign(name.dataset, { action: 'panelAir', value: n });
    name.title = 'Tap to change what this air is';
    holder.append(name);
    const [w, h] = [name.offsetWidth, name.offsetHeight];
    name.style.left = clamp(((a + c) / 2 - left) * scale - w / 2, 2, Math.max(2, holder.clientWidth - w - 2)) + 'px';
    name.style.top = clamp((top - (b + d) / 2) * scale - h / 2, 2, Math.max(2, holder.clientHeight - h - 2)) + 'px';
  });
}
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
