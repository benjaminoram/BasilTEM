// ---------- junctions page ----------
const psiText = psi => `${formatNumber(psi, 3)} W/mK`;

// Small drawings for the list of junction types. Fill w: wall, i: insulation, f: frame, floor or roof
const JUNCTION_ICONS = {
  jamb: 'w0 6h40v8H0zM0 22h40v8H0z i0 14h40v8H0z f40 14h9v9h-9z',
  head: 'w20 0h8v26h-8zM36 0h8v26h-8z i28 0h8v26h-8z f28 26h9v10h-9z',
  sill: 'w20 14h8v22h-8zM36 14h8v22h-8z i28 14h8v22h-8z f28 4h9v10h-9z',
  threshold: 'w20 22h24v14H20z i44 25h20v5H44z f44 20h20v5H44zM30 0h7v22h-7z',
  foot: 'w16 0h8v36h-8zM32 0h8v36h-8z i24 0h8v28h-8zM40 22h24v6H40z f40 16h24v6H40z',
  storey: 'w12 0h8v36h-8zM28 0h8v36h-8z i20 0h8v36h-8z f32 14h32v8H32z',
  eaves: 'w14 20h8v16h-8zM30 20h8v16h-8z i22 20h8v16h-8zM22 20L34 8H64V17H38z f6 24L36 0h6L10 27z',
  verge: 'w14 0h8v36h-8zM30 0h8v36h-8z i22 0h8v36h-8zM38 8h26v10H38z f38 18h26v4H38z',
  parapet: 'w14 4h8v32h-8zM30 4h8v32h-8z i22 4h8v32h-8zM38 14h26v8H38z f38 22h26v5H38zM11 0h30v4H11z',
  abutment: 'w34 0h8v36h-8zM18 0h8v36h-8z i26 0h8v36h-8zM42 16h22v7H42z f42 23h22v4H42z',
  terrace: 'w50 0h-8v18h8zM34 0h-8v18h8z i42 0h-8v18h8zM34 18h-34v7H34z f64 18h-30v7H64zM64 25h-64v4H64z',
  dormer_roof: 'i30 12h-30v7H30zM56 0h-9l-13 28h9z f36 19h-36v4H36zM60 0h-4l-13 28h4zM47 0h-3l-13 28h3z',
  dormer_cheek: 'i34 0h8v24h-8zM42 20h22v8H42z f42 0h4v20h-4zM30 0h4v32h-4zM34 24h8v8h-8zM34 28h30v4H34z',
  dormer_sill: 'i52 14h-9l-13 22h9z f56 14h-4l-13 22h4zM43 14h-4l-13 22h4zM52 0h-8v14h8zM56 14h-18v3H56z',
  mansard:
    'w36 20h-7v16h7zM21 6h-7v30h7z i29 6h-8v30h8zM40 20h-11v5H40zM60 0h-9l-11 20h9z f64 25h-35v6H64zM64 0h-4l-11 20h4zM51 0h-3l-11 20h3zM23 3h-11v3H23z',
  corner_out: 'w8 2h56v6H16v28H8zM22 16h42v5H28v15h-6z i16 8h48v8H22v20h-6z',
  corner_in: 'w8 22h28V0h8v30H8zM8 8h12V0h6v14H8z i8 14h18V0h10v22H8z',
};
const ICON_COLOURS = { w: 'Masonry', i: 'Insulation', f: 'Timber' };
const junctionIcon = type =>
  `<svg viewBox="0 0 64 36" aria-hidden="true" style="width:78px">${JUNCTION_ICONS[type]
    .split(/ (?=[wif])/)
    .map(
      part =>
        `<path d="M${part.slice(1)}" style="fill:${materialColour({ cat: ICON_COLOURS[part[0]] })}" stroke="var(--mut)" stroke-width=".8"/>`,
    ) // prettier-ignore
    .join('')}</svg>`;
function junctionCards(query = '') {
  const found = Object.entries(JUNCTION_TYPES).filter(([, t]) => hasWords(`${t.name} ${t.group} ${t.hint}`, query));
  if (!found.length) return '<p>No match. Try window, floor, roof or corner.</p>';
  return cardGroups(
    found,
    ([, t]) => t.group,
    ([type, { name, hint }]) => card({ action: 'addJunction', value: type, title: name, text: hint, picture: junctionIcon(type) }), // prettier-ignore
  );
}

// ---------- list ----------
const lossText = (junction, result) =>
  junction.length == null ? '' : `${formatNumber(result.psi * junction.length, 1)} W/K`;
function junctionRow(junction, index) {
  const result = junctionResult(junctionContext(junction)),
    isShown = junction === currentJunction(),
    done = result && !result.error,
    title = junctionName(junction),
    status = done ? icon(judgeJunction(result).status) : '<span class="ic none" role="img" aria-label="No result yet">–</span>', // prettier-ignore
    figures = done
      ? [formatNumber(result.psi, 3), formatNumber(result.factor, 2), junction.length ?? '', lossText(junction, result)]
      : ['', '', junction.length ?? '', ''];
  return `<tr>
    <td><button class="lnk entry-name" data-action="showJunction" data-value="${index}"${isShown ? ' aria-current="true"' : ''}><b>${escapeHtml(title)}</b>${junction.name || junction.drawing ? `<small>${[junction.name && JUNCTION_TYPES[junction.type].name, junction.drawing && 'Own drawing'].filter(Boolean).join(', ')}</small>` : ''}</button></td>
    <td>${status}</td>${numberCells(figures)}
    <td><div class="row" style="flex-wrap:nowrap;justify-content:flex-end">${button('Duplicate', 'duplicateJunction', { value: index, label: 'Duplicate ' + title, disabled: !canAddJunction() })}${button('Remove', 'removeJunction', { value: index, label: 'Remove ' + title })}</div></td>
  </tr>`;
}
// Heat lost through all junctions that have a length: { loss, count, missing }
function junctionTotals() {
  const list = junctionsOf(state.set).map(junction => ({
      junction,
      result: junctionResult(junctionContext(junction)),
    })),
    counted = list.filter(({ junction, result }) => junction.length != null && result && !result.error);
  return {
    loss: counted.reduce((total, { junction, result }) => total + result.psi * junction.length, 0),
    count: counted.length,
    missing: list.length - counted.length,
  };
}
function junctionTable() {
  const { loss, count, missing } = junctionTotals(),
    total = count
      ? `Together they lose ${formatNumber(loss, 1)} W/K${missing ? `, without ${missing} that ${missing === 1 ? 'has' : 'have'} no length yet` : ''}.`
      : 'Enter the length of each junction in the building to add up the heat loss.';
  return `<div class="scroll"><table class="set">${tableHead(['Junction', 'Mould', '#ψ, W/mK', '#Temperature factor', '#Length, m', '#Heat loss', ''])}<tbody>${junctionsOf(state.set).map(junctionRow).join('')}</tbody></table></div>
  <p class="note" style="margin-top:10px">${total}</p>`;
}

// ---------- fields ----------
function junctionField(key, context) {
  const s = JUNCTION_SETTINGS[key],
    value = context.value(key),
    help = (typeof s.help === 'function' ? s.help(context) : s.help) ?? '',
    id = 'junction-' + key,
    attributes = `data-junction="${key}"`,
    control = s.choices
      ? selectBox(id, attributes, Object.entries(s.choices).map(([k, { name }]) => [k, name]), value) // prettier-ignore
      : withUnit(`<input type="number" inputmode="decimal" id="${id}" ${attributes} value="${value}" min="${s.min}" max="${s.max}" step="any">`, s.unit); // prettier-ignore
  return field(id, settingLabel(key, context), control, help);
}
const SIDE_LABELS = {
  wall: 'Wall',
  floor: 'Floor',
  susp: 'Floor',
  loft: 'Roof or ceiling',
  pitch: 'Roof',
  flat: 'Roof',
};
function sideField(role, context) {
  const elements = elementsFor(context.type, role),
    label = JUNCTION_TYPES[context.type].labels?.[role];
  if (!elements) return '';
  const id = 'junction-' + role,
    fits = ({ element }) => elements.includes(element),
    own = state.set.buildUps.filter(b => fits(b.design)).map(b => ['set:' + b.design.id, fullTitle(b.design)]),
    presets = CONSTRUCTIONS.filter(fits),
    groups = [['Build-ups of this set', own], ...groupBy(presets, c => c.group).map(([group, list]) => [group, list.map(c => ['preset:' + c.id, c.name])])], // prettier-ignore
    value = context[role + 'Ref'],
    tags = groups
      .filter(([, options]) => options.length)
      .map(([group, options]) => `<optgroup label="${escapeHtml(group)}">${optionTags(options, value)}</optgroup>`),
    help = value.startsWith('preset:') ? 'A preset from the library. Add it to the set to change its layers.' : '';
  return field(id, label ?? SIDE_LABELS[elements[0]], `<select id="${id}" data-junction="${role}">${tags.join('')}</select>`, help); // prettier-ignore
}
// Taking the detail to basilcad and back
function junctionDrawingPart(context) {
  const { junction } = context,
    { drawing } = junction,
    about = state.drawingImport?.junction === junction.id ? state.drawingImport : null;
  if (!drawing && !fitsDrawing(context))
    return `<h3 class="grp">Draw the detail</h3>
    <p class="note">This junction has sloping layers, so it cannot be edited in basilcad yet. Junctions with only level and upright edges can.</p>`;
  return `<div id="junction-drawing"><h3 class="grp">Draw the detail</h3>
  ${drawing ? note({ title: 'This junction uses your drawing from basilcad', text: 'Its other settings are left out. The build-ups still apply beyond the frame of the drawing.' }) : ''}
  <div class="row" style="margin:10px 0">
    ${button('Edit in basilcad', 'editDrawing')}
    ${drawing ? button('Remove the drawing', 'removeDrawing') : ''}
  </div>
  <ol class="note" style="margin:0;padding-left:20px">
    <li>This detail opens in <a href="https://basilcad.com/" target="_blank" rel="noopener">basilcad</a> as a new drawing.</li>
    <li>Move, copy or change the shapes inside the red frame. The material of a shape is under TEM material in its Properties.</li>
    <li>Choose Send to BasilTEM there, and the detail changes here.</li>
  </ol>
  <h3 class="grp">With basilcad on your home screen, or with files</h3>
  <p class="note">Copy the detail and choose File ▸ BasilTEM ▸ Paste junction in basilcad. To come back, choose Send to BasilTEM and Copy there, then paste here.</p>
  <div class="row" style="margin:10px 0">
    ${button('Copy for basilcad', 'copyDrawing')}
    ${button('Paste the drawing', 'pasteDrawing')}
    ${button('Save as a file', 'exportDrawing')}
    ${button('Open a file', 'chooseDrawing')}
    <input type="file" id="drawing-file" hidden aria-label="Drawing from basilcad">
  </div>
  ${about?.pasted != null ? pasteBox(about.pasted) : ''}
  ${about?.error ? note({ warning: true, title: 'The drawing was not imported', text: escapeHtml(about.error) }) : ''}
  ${about?.reading ? unknownMaterials(about) : ''}</div>`; // prettier-ignore
}
// The page may be drawn again while it is open, so what is in it is kept in the state
const pasteBox = text => `<div class="form">${field('pasted-drawing', 'Paste the drawing here', `<textarea id="pasted-drawing" rows="3" autocomplete="off" spellcheck="false">${escapeHtml(text)}</textarea>`)}</div>
  <p style="margin-top:12px">${button('Use the drawing', 'usePastedDrawing', { primary: true })}</p>`; // prettier-ignore
// Materials that a shape can be of. more: [[value, text], ...] to list first
function drawnMaterialOptions(value, more = []) {
  const groups = groupBy(Object.values(MATERIALS).filter(m => !m.mem && !m.air && m.k > 0), m => m.cat); // prettier-ignore
  return `<option value="">Choose a material</option>${optionTags(more, value)}${groups.map(([group, list]) => `<optgroup label="${escapeHtml(group)}">${optionTags(list.map(m => [m.id, m.name]), value)}</optgroup>`).join('')}`; // prettier-ignore
}
// Asks what the types stand for that no material goes with
function unknownMaterials({ reading, choices }) {
  return `<h3 class="grp">Which materials are these?</h3>
  <p class="note">The drawing has shapes whose type is not a known material.</p>
  <div class="form" style="margin-top:8px">${reading.unknown
    .map((name, n) => field(`drawn-${n}`, name ? escapeHtml(name) : 'Shapes without a type', `<select id="drawn-${n}" data-drawn="${n}">${drawnMaterialOptions(choices[name])}</select>`)) // prettier-ignore
    .join('')}</div>
  <p style="margin-top:12px">${button('Use the drawing', 'useDrawing', { primary: true, disabled: !reading.unknown.every(name => choices[name]) })}</p>`; // prettier-ignore
}
function junctionFields(junction) {
  const context = junctionContext(junction),
    changed = !junction.drawing && Object.keys(junction.options).length > 0;
  return `<div class="form">
    ${field('junction-name', 'Name', `<input id="junction-name" data-junction="name" maxlength="${MAX_JUNCTION_NAME}" value="${escapeHtml(junction.name)}" placeholder="${JUNCTION_TYPES[junction.type].name}">`)}
    ${sideField('wall', context)}${sideField('other', context)}
    ${(junction.drawing ? [] : shownSettings(context)).map(key => junctionField(key, context)).join('')}
    ${field('junction-length', 'Length in the building', withUnit(`<input type="number" inputmode="decimal" id="junction-length" data-junction="length" value="${junction.length ?? ''}" min="0" step="any">`, 'm'), 'Add up all places like this one. Optional.')}
  </div>
  ${changed ? `<p style="margin-top:12px">${button('Back to the usual settings', 'usualJunctionSettings', { link: true })}</p>` : ''}
  ${junctionDrawingPart(context)}`; // prettier-ignore
}

// ---------- result ----------
const FLANK_NAMES = {
  wall: 'Wall',
  frame: 'Frame',
  other: { floor: 'Floor and soil', susp: 'Floor', loft: 'Ceiling', pitch: 'Roof', flat: 'Roof' },
};
function flankText({ of, U, length, external }, { type, otherDesign }) {
  const usual = of === 'other' ? FLANK_NAMES.other[otherDesign.element] : FLANK_NAMES[of],
    name = JUNCTION_TYPES[type].labels?.[of] ?? usual;
  return `${name}: ${formatNumber(length, 2)} m inside, ${formatNumber(external, 2)} m outside, U = ${formatNumber(U, 2)}`;
}
function junctionFacts(context, result) {
  const { climate, factor, factorUsual, flanks, change, settled, psiExternal, gaps } = result,
    sap = JUNCTION_TYPES[context.type].sap?.(context);
  return [
    ...(gaps.length ? [['Closed gaps in the drawing', `${gaps.map(([w, h]) => `${w} × ${h} mm`).join(', ')}, taken as still air`]] : []), // prettier-ignore
    ['ψ measured along the outer faces', psiText(psiExternal)],
    [`Coldest surface in ${MONTHS[climate.month]}`, `${formatNumber(climate.outside + factor * (climate.inside - climate.outside), 1)} °C`], // prettier-ignore
    ['Factor needed for this climate and room', `${formatNumber(climate.needed, 2)}, or ${formatNumber(climate.neededHigh, 2)} with high moisture`], // prettier-ignore
    ['Factor as in BR 497, for comparison with 0.75', formatNumber(factorUsual, 2)],
    ...(sap ? [[`SAP 10.2 junction ${sap.ref}`, `default ψ ${formatNumber(sap.usual, 2)}, notional home ${formatNumber(sap.notional, 2)}`]] : []), // prettier-ignore
    ['Taken off as plain area', flanks.map(f => flankText(f, context)).join('<br>')],
    ['Grid check', settled ? `A finer grid changes ψ by ${formatNumber(change, 4)}` : `Not settled: a finer grid still changes ψ by ${formatNumber(change, 3)}`], // prettier-ignore
  ];
}
function junctionFixTable(context, result) {
  const rows = fixesOf(context).map((fix, index) => {
    const tried = junctionResult(fix.context),
      figures = tried && !tried.error ? [formatNumber(tried.psi, 3), formatNumber(tried.factor, 2)] : ['…', '…'];
    return `<tr><td>${fix.title}</td>${numberCells(figures)}<td class="n">${button('Use', 'useJunctionFix', { value: index, label: 'Use: ' + fix.title })}</td></tr>`;
  });
  if (!rows.length) return '';
  return `<h3 class="grp">What would help</h3>
  <div class="scroll"><table>${tableHead(['Change', '#ψ', '#Factor', ''])}<tr><td>As it is</td>${numberCells([formatNumber(result.psi, 3), formatNumber(result.factor, 2)])}<td></td></tr>${rows.join('')}</table></div>`;
}
// Materials in the drawing, with their colours
function junctionKeyLine({ parts }) {
  const named = parts.filter(p => p.name && p.cat !== 'Pane'),
    unique = [...new Map(named.map(p => [p.name, p])).values()];
  return `<div class="key">${unique
    .map(
      p =>
        `<span class="row" style="gap:6px"><i style="width:14px;height:14px;border:1px solid var(--line);background:${partColour(p)}"></i>${escapeHtml(p.name)}${p.k ? `, λ ${+p.k.toPrecision(3)}` : ''}</span>`,
    ) // prettier-ignore
    .join('')}</div>`;
}
function junctionResultPanel() {
  const junction = currentJunction(),
    context = junctionContext(junction),
    result = junctionResult(context);
  if (!result) return '<p class="waiting">Calculating…</p>';
  if (result.error) return note({ warning: true, title: 'This junction could not be calculated', text: escapeHtml(result.error) }); // prettier-ignore
  const { status, title, text } = judgeJunction(result),
    { climate, psi, factor, map, steps } = result,
    isTemperature = state.junctionView === 'temperature',
    view = (key, name) => button(name, 'showJunctionView', { value: key, pressed: state.junctionView === key }),
    canCheck = context.wallRef.startsWith('set:'),
    scale = `<div class="row" style="margin:8px 0;gap:8px">${formatNumber(climate.outside)} °C<span style="width:130px;height:12px;border-radius:3px;background:linear-gradient(90deg,${temperatureColours().join()})"></span>${formatNumber(climate.inside)} °C</div>`; // prettier-ignore
  return `<div class="two" style="gap:20px 32px">
    <div>
      <div class="views">${view('temperature', 'Temperature')}${view('materials', 'Materials')}</div>
      <p class="note">${isTemperature ? `In ${MONTHS[climate.month]}, the coldest month. Lines are 2 °C apart. The ring marks the coldest room surface.` : 'What the calculation contains.'}</p>
      ${isTemperature ? scale : junctionKeyLine(map)}
      <div id="junction-map"></div>
    </div>
    <div>
      <div class="kpi" style="margin-top:0">
        <div><b>${formatNumber(psi, 3)}</b><span>ψ in W/mK, room dimensions</span></div>
        <div><b>${formatNumber(factor, 2)}</b><span>Temperature factor of the coldest surface</span></div>
      </div>
      <p class="st" style="margin-top:14px">${icon(status)}${title}</p>
      <p>${text}</p>
      ${steps.length ? note({ title: 'The drawing differs from the build-up at its frame', text: `At the ${steps.join(' and ')} of the frame the layers are not where the build-up has them. Beyond the frame the build-up goes on as it is, so ψ includes the difference. If the whole wall, floor or roof changes, change its build-up too.` }) : ''}
      ${canCheck ? `<p style="margin-top:10px">${button('Follow mould here hour by hour', 'checkJunctionMould')}</p>` : ''}
      ${junctionFixTable(context, result)}
      <h3 class="grp">Details</h3>
      <table>${junctionFacts(context, result)
        .map(([name, value]) => `<tr><td>${name}</td><td class="n">${value}</td></tr>`)
        .join('')}</table>
    </div>
  </div>`;
}
const JUNCTION_LIMITS = [
  'The details are typical shapes that you adjust, unless you draw your own in basilcad. Check that each one matches your building.',
  'Studs are averaged through their layer. Wall ties, fixings, gaps and air leakage are left out, so real junctions can lose more heat and be colder.',
  'It calculates steady heat flow only. The mould check covers the room surface, not damp inside the junction.',
  'Corners where three elements meet (χ-values) are not included. They can be colder than anything shown here.',
  'The SAP 10.2 values shown for comparison come from a secondary source. Check them against SAP 10.2 itself.',
  'For a SAP or building control submission, have the junction modelled by a competent person.',
];
const junctionLimits = () =>
  `<section id="junction-limits">${note({
    warning: true,
    title: 'Use these figures to compare options, not as final values',
    text: `<ul style="margin:6px 0 0;padding-left:20px">${JUNCTION_LIMITS.map(limit => `<li>${limit}</li>`).join('')}</ul>`,
  })}</section>`;
function junctionsPage() {
  const junction = currentJunction(),
    intro = 'Where walls meet windows, floors, roofs and each other, more heat escapes and surfaces get colder. ψ is that extra heat loss for each metre.'; // prettier-ignore
  if (!junction)
    return `<div class="wrap">${junctionLimits()}<section>
      ${heading('Junctions', intro)}
      <p>${button('Add the usual junctions of a building', 'addUsualJunctions', { primary: true })}</p>
      <p class="note" style="margin-top:8px">They use the build-ups of this set, and presets for what it does not have. Or choose one:</p>
      ${junctionCards()}
    </section></div>`;
  return `<div class="wrap">
    ${junctionLimits()}
    <section>
      ${heading('Junctions of this set', intro)}
      <div id="junction-list">${junctionTable()}</div>
      <div class="row" style="margin-top:14px">${button('Add a junction', 'pickJunction', { primary: true, disabled: !canAddJunction() })}${usualJunctions().length ? button('Add the usual ones that are missing', 'addUsualJunctions', { disabled: !canAddJunction() }) : ''}</div>
    </section>
    <section id="junction-detail">
      ${heading(escapeHtml(junctionName(junction)), JUNCTION_TYPES[junction.type].hint)}
      ${junctionFields(junction)}
    </section>
    <section>
      ${heading('Heat loss and coldest surface')}
      <div id="junction-result">${junctionResultPanel()}</div>
    </section>
    <section>
      ${heading('How it is worked out')}
      <p class="note">Steady heat flow in two dimensions (BS EN ISO 10211), with the UK conventions of BR 497. The solver matches the first two reference cases of that standard. Studs are spread evenly through their layer, with timber plates or steel tracks at the edges. Wall ties, fixings, gaps and air leakage are left out. Voids and lofts count as outdoor air, and layers beyond a ventilated gap as open to it. Ground floors are taken as 8 m wide on soil with λ 1.5 (BS EN ISO 13370).</p>
    </section>
  </div>`; // prettier-ignore
}

// ---------- drawing ----------
const FRAME_COLOURS = ['#b9c3c9', '#5a666d'],
  PANE_COLOURS = ['#a9d3e6', '#3d6b80'],
  ISOTHERM_STEP = 2, // °C
  LABEL_ROOM = 34; // px on each side of the middle of a name
const partShades = ({ cat }) => ({ Frame: FRAME_COLOURS, Pane: PANE_COLOURS })[cat] ?? groupStyle({ cat });
const partColour = part => `light-dark(${partShades(part)[0]},${partShades(part)[1]})`;
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// The nodes at the corners of a cell of a solved section: of a grid with columns, or of a net of triangles
function cornersOfCell({ triangles, columns }, cell) {
  if (triangles) return triangles.subarray(3 * cell, 3 * cell + 3);
  const node = Math.floor(cell / (columns - 1)) * columns + (cell % (columns - 1));
  return [node, node + columns, node + columns + 1, node + 1];
}
const HALVES = [[0, 1, 2], [0, 2, 3]]; // prettier-ignore
// Cell and temperature factor at every pixel of a drawing. Each cell of a grid is split into two triangles
function rasterCells(map, [left, , , top], scale, W, H) {
  const cellAt = new Int32Array(W * H).fill(-1),
    factorAt = new Float32Array(W * H).fill(NaN),
    { xy, T, content } = map;
  content.forEach((_, c) => {
    const corners = [...cornersOfCell(map, c)],
      X = corners.map(n => (xy[2 * n] - left) * scale - 0.5),
      Y = corners.map(n => (top - xy[2 * n + 1]) * scale - 0.5);
    if (Math.max(...X) < 0 || Math.min(...X) > W || Math.max(...Y) < 0 || Math.min(...Y) > H) return;
    for (const [a, b, d] of map.triangles ? HALVES.slice(0, 1) : HALVES) {
      const area = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]);
      if (Math.abs(area) < 1e-9) continue;
      const at = [a, b, d],
        range = (values, size) => [
          Math.max(0, Math.ceil(Math.min(...at.map(n => values[n])) - 0.01)),
          Math.min(size - 1, Math.floor(Math.max(...at.map(n => values[n])) + 0.01)),
        ],
        [x0, x1] = range(X, W),
        [y0, y1] = range(Y, H);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const v = ((x - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (y - Y[a])) / area,
            w = ((X[b] - X[a]) * (y - Y[a]) - (x - X[a]) * (Y[b] - Y[a])) / area;
          if (v < -0.001 || w < -0.001 || v + w > 1.001) continue;
          cellAt[y * W + x] = c;
          factorAt[y * W + x] = T[corners[a]] * (1 - v - w) + T[corners[b]] * v + T[corners[d]] * w;
        }
    }
  });
  return { cellAt, factorAt };
}
// Path along the edges between unlike parts, and paths of equal temperature. A net of triangles brings its edges with it
function junctionLines(map, toX, toY, levels) {
  const { xy, T, columns, content, parts, lines } = map,
    rows = columns - 1,
    count = content.length / rows,
    point = n => [toX(xy[2 * n]), toY(xy[2 * n + 1])],
    line = (a, b) => `M${a.map(v => v.toFixed(1)).join(' ')}L${b.map(v => v.toFixed(1)).join(' ')}`,
    nameOf = c => parts[c].name ?? `air ${parts[c].air}`,
    edges = [],
    isotherms = [];
  if (lines)
    for (let n = 0; n < lines.length; n += 4) edges.push(line([toX(lines[n]), toY(lines[n + 1])], [toX(lines[n + 2]), toY(lines[n + 3])])); // prettier-ignore
  else
    for (let i = 0; i < count; i++)
      for (let j = 0; j < rows; j++) {
        const own = content[i * rows + j],
          n = i * columns + j;
        if (i + 1 < count && nameOf(content[(i + 1) * rows + j]) !== nameOf(own)) edges.push(line(point(n + columns), point(n + columns + 1))); // prettier-ignore
        if (j + 1 < rows && nameOf(content[i * rows + j + 1]) !== nameOf(own)) edges.push(line(point(n + 1), point(n + columns + 1))); // prettier-ignore
      }
  content.forEach((part, cell) => {
    if (!(parts[part].k > 0)) return;
    const corners = cornersOfCell(map, cell);
    for (const level of levels) {
      const crossed = [];
      corners.forEach((a, side) => {
        const b = corners[(side + 1) % corners.length];
        if (T[a] < level === T[b] < level) return;
        const share = (level - T[a]) / (T[b] - T[a]),
          [p, q] = [point(a), point(b)];
        crossed.push([p[0] + share * (q[0] - p[0]), p[1] + share * (q[1] - p[1])]);
      });
      for (let k = 0; k + 1 < crossed.length; k += 2) isotherms.push(line(crossed[k], crossed[k + 1]));
    }
  });
  return { edges: edges.join(''), isotherms: isotherms.join('') };
}
// The temperatures of the lines, as factors
function isothermLevels({ outside, inside }) {
  const levels = [];
  for (let t = Math.ceil(outside / ISOTHERM_STEP) * ISOTHERM_STEP; t < inside; t += ISOTHERM_STEP)
    levels.push((t - outside) / (inside - outside));
  return levels;
}
// The pixel of an air space that lies farthest from anything else, for its name
function middleOfAir(cellAt, { content, parts }, air, W, H) {
  const step = 6,
    isAir = (x, y) => {
      const cell = x < 0 || y < 0 || x >= W || y >= H ? -1 : cellAt[y * W + x];
      return cell >= 0 && parts[content[cell]].air === air && !parts[content[cell]].name;
    };
  let best = null,
    most = 14; // px, less room than this holds no name
  for (let y = step; y < H; y += step)
    for (let x = step; x < W; x += step) {
      let reach = 0;
      while (reach < 200 && [-1, 0, 1].every(a => [-1, 0, 1].every(b => isAir(x + a * reach, y + b * reach)))) reach += step; // prettier-ignore
      if (reach > most) {
        most = reach;
        best = [x, y];
      }
    }
  return best;
}
const JUNCTION_MAP = { width: 560, height: 560 }; // px at most
function drawJunction() {
  const box = $('junction-map'),
    context = box && junctionContext(currentJunction()),
    result = context && junctionResult(context);
  if (box?.clientWidth && result?.map) drawSectionMap(box, result, { name: junctionName(currentJunction()), view: state.junctionView }); // prettier-ignore
}
// Temperatures or materials of a solved section. noAirNames: the names of the air are put there by the caller
function drawSectionMap(box, { map, climate }, { name, view, noAirNames, height = JUNCTION_MAP.height }) {
  const [left, right, bottom, top] = map.box,
    scale = Math.min(Math.min(box.clientWidth, JUNCTION_MAP.width) / (right - left), height / (top - bottom)), // prettier-ignore
    [W, H] = [Math.round((right - left) * scale), Math.round((top - bottom) * scale)],
    isTemperature = view === 'temperature',
    colourOf = colourScale(temperatureColours()),
    dark = pageTheme() === 'dark' ? 1 : 0,
    shades = map.parts.map(p => (p.name && partShades(p)[dark].length === 7 ? rgbOf(partShades(p)[dark]) : null)),
    { cellAt, factorAt } = rasterCells(map, map.box, scale, W, H),
    degrees = factor => climate.outside + factor * (climate.inside - climate.outside),
    canvas = document.createElement('canvas'),
    toX = x => (x - left) * scale,
    toY = y => (top - y) * scale;
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = `width:${W}px;height:${H}px;display:block`;
  const drawing = canvas.getContext('2d'),
    image = drawing.createImageData(W, H);
  cellAt.forEach((cell, pixel) => {
    if (cell < 0) return;
    const part = map.content[cell],
      colour = isTemperature && map.parts[part].k > 0 ? colourOf(factorAt[pixel]) : shades[part];
    if (colour) image.data.set([...colour, isTemperature && !(map.parts[part].k > 0) ? 90 : 255], pixel * 4);
  });
  drawing.putImageData(image, 0, 0);

  const { edges, isotherms } = junctionLines(map, toX, toY, isTemperature ? isothermLevels(climate) : []),
    [coldX, coldY] = [toX(map.coldest[0]), toY(map.coldest[1])],
    airNames = noAirNames ? [] : [[1, 'Room'], [0, 'Outdoors']], // prettier-ignore
    names = airNames.map(([air, name]) => {
      const at = middleOfAir(cellAt, map, air, W, H);
      return at ? svgText(clamp(at[0], LABEL_ROOM, W - LABEL_ROOM), at[1] + 4, name, `font-weight="700" text-anchor="middle" ${HALO_STYLE}`) : '';
    }),
    ring = isTemperature ? `<circle cx="${coldX}" cy="${coldY}" r="8" fill="none" stroke="var(--bg)" stroke-width="6"/><circle cx="${coldX}" cy="${coldY}" r="8" fill="none" stroke="var(--bad)" stroke-width="3"/>` : '', // prettier-ignore
    lines = `<path d="${isotherms}" fill="none" stroke="var(--ink)" stroke-opacity=".28"/><path d="${edges}" fill="none" stroke="var(--ink)" stroke-opacity="${isTemperature ? 0.6 : 0.8}"/>`; // prettier-ignore
  const holder = document.createElement('div');
  holder.style.cssText = `position:relative;width:${W}px;height:${H}px;border:1px solid var(--line);border-radius:4px;overflow:hidden;box-sizing:content-box`;
  holder.innerHTML = svg(W, H, `${name}: ${isTemperature ? 'temperatures' : 'materials'} in the section`, lines + names.join('') + ring, `width="${W}" style="position:absolute;inset:0;width:${W}px;pointer-events:none"`); // prettier-ignore
  holder.prepend(canvas);
  box.replaceChildren(holder);

  canvas.onpointermove = event => {
    const pointer = pointerIn(canvas, event),
      pixel = clamp(Math.floor(pointer.y), 0, H - 1) * W + clamp(Math.floor(pointer.x), 0, W - 1),
      cell = cellAt[pixel],
      part = cell >= 0 && map.parts[map.content[cell]];
    if (!part?.name) return hideTip();
    showTip(event, `<b>${escapeHtml(part.name)}</b>${part.k ? `<br>${formatNumber(degrees(factorAt[pixel]), 1)} °C, factor ${formatNumber(factorAt[pixel], 2)}` : ''}`); // prettier-ignore
  };
  canvas.onpointerleave = hideTip;
}

// ---------- in the report ----------
function junctionReport() {
  const rows = junctionsOf(state.set).map(junction => {
    const context = junctionContext(junction),
      result = junctionResult(context);
    if (!result || result.error)
      return `<tr><td>${escapeHtml(junctionName(junction))}</td><td colspan="5">${result ? escapeHtml(result.error) : 'Calculating…'}</td></tr>`;
    const between = [context.wallDesign, context.otherDesign].filter(Boolean).map(fullTitle).join(' and '),
      settings = (junction.drawing ? [] : shownSettings(context)).map(key => {
        const s = JUNCTION_SETTINGS[key],
          value = context.value(key);
        return `${lowerFirst(settingLabel(key, context))} ${s.choices ? lowerFirst(s.choices[value].name) : `${value} ${s.unit}`}`;
      });
    return `<tr><td><b>${escapeHtml(junctionName(junction))}</b><br>${escapeHtml(`${between}. ${junction.drawing ? 'Detail drawn in basilcad' : capitalise(settings.join(', '))}`)}</td>${numberCells([formatNumber(result.psi, 3), formatNumber(result.psiExternal, 3), formatNumber(result.factor, 2), junction.length ?? '', lossText(junction, result)])}</tr>`; // prettier-ignore
  });
  if (!rows.length) return '';
  const { loss, count } = junctionTotals();
  return `<h3>Junctions of the set</h3>
  ${scrollTable(['Junction', '#ψ inside, W/mK', '#ψ outside, W/mK', '#Temperature factor', '#Length, m', '#Heat loss'], rows)}
  <p class="note">Steady two-dimensional conduction (BS EN ISO 10211) with the conventions of BR 497. ψ inside goes with areas measured in the rooms, ψ outside with outer faces. The temperature factor is that of the coldest room surface with 0.25 m²K/W.${count ? ` Total ${formatNumber(loss, 1)} W/K.` : ''}</p>`; // prettier-ignore
}
