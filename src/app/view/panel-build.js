// ---------- Build-up, in the live panel ----------
// One list for each plain part, from outside to the room or for a floor from the room, with the membranes between the layers and the studs beside those that
// they cross. Then the shapes that are in no plain part. A tap on a layer selects its shapes in basilcad and opens the materials.
function panelBuildUp(parts) {
  const { picking, pieces } = panel;
  if (picking?.kind === 'material') return materialPicker();
  if (picking?.kind === 'membrane') return membranePicker();
  if (picking?.kind === 'line') return linePicker();
  if (picking?.kind === 'studs') return backRow('Studs and joists') + panelStuds(picking.elements);
  if (picking?.kind === 'space') return backRow(spaceTitle(picking.ids)) + panelSpace(picking.ids);
  if (!pieces.length) return panel.drawing ? '' : '<p class="waiting">Waiting for the drawing…</p>';
  const elsewhere = piecesElsewhere(parts),
    needed = elsewhere.filter(({ piece }) => !materialNameOf(piece)),
    others = elsewhere.filter(({ piece }) => materialNameOf(piece)),
    loose = linesElsewhere(parts);
  return `${selectionRow()}
  ${needed.length ? `<h3>${needed.length === 1 ? 'This type needs' : 'These types need'} a material</h3><div class="stack">${needed.map(otherRow).join('')}</div>` : ''}
  ${parts.map((part, n) => (part.drawn ? partList(part, n) : `<h3>${escapeHtml(part.name)}</h3><p class="note">This build-up came from BasilTEM. Change its layers there.</p>`)).join('')}
  ${loose.length ? `<h3>Membranes that do not count</h3><p class="note">These lines do not run along a face of the layers of a plain part, or cover less than half of it.</p><div class="stack">${loose.map(({ typeName, membrane, ids }) => sheetRow({ membrane, ids, more: `${typeText(typeName)}, ${lineCount(ids.length)}` })).join('')}</div>` : ''}
  ${others.length ? `<h3>${parts.some(({ drawn }) => drawn) ? 'Elsewhere in the detail' : 'Materials in the drawing'}</h3><div class="stack">${others.map(otherRow).join('')}</div>` : ''}`; // prettier-ignore
}
const pickValue = (typeName, ids, isAll = true) => JSON.stringify([typeName, ids, isAll]);
const typeText = typeName => (typeName === null ? 'Several types' : typeName || 'No type');
const swatchOf = material =>
  `<i class="mat"${material?.k > 0 ? ` style="background:${partColour(material)}"` : ''}></i>`;
const layerButton = ({ swatch: box, name, more, size = '', action, value, isPicked, line }) =>
  `<button class="layer${isPicked ? ' picked' : ''}" data-action="${action}" data-value="${escapeHtml(value)}"${line ? ` style="grid-row:${line}"` : ''}>${box}<span><b>${escapeHtml(name)}</b><small>${escapeHtml(more)}</small></span><span class="d">${size}</span></button>`; // prettier-ignore
// The name of the type is left out where it only repeats the material
const typeAndCount = (typeName, name, count) => [typeName?.startsWith(name) ? null : typeText(typeName), shapeCount(count)].filter(Boolean).join(', '); // prettier-ignore
const isPickedInDrawing = ids => ids.some(id => panel.selected.includes(id));

// The shapes that are selected in the drawing, whatever part they are in
function selectionRow() {
  const chosen = panel.pieces.filter(({ id }) => panel.selected.includes(id));
  if (!chosen.length) return selectedLinesRow();
  const [{ typeName }] = chosen,
    isOneType = chosen.every(piece => piece.typeName === typeName);
  return `<div class="chosen"><span><b>${shapeCount(chosen.length)} selected</b><small>${escapeHtml(isOneType ? typeText(typeName) : 'Several types')}</small></span>${button('Set material', 'panelPick', { value: pickValue(isOneType ? typeName : null, chosen.map(({ id }) => id), isOneType && chosen.length === piecesOfType(typeName).length), primary: true })}</div>${spaceRow(chosen)}${selectedLinesRow()}`; // prettier-ignore
}
const lineCount = count => (count === 1 ? '1 line' : `${count} lines`);
// The lines that are selected in the drawing. A junction from BasilTEM has its membranes there
function selectedLinesRow() {
  const { selectedLines: ids, lines } = panel;
  if (!ids.length || !panel.detail) return '';
  const now = [...new Set(ids.map(id => lines.find(line => line.id === id)?.membrane))],
    text = now.length > 1 ? 'Several kinds' : (MATERIALS[now[0]]?.name ?? 'Not a membrane yet');
  return `<div class="chosen"><span><b>${lineCount(ids.length)} selected</b><small>${escapeHtml(text)}</small></span>${button(now[0] ? 'Change membrane' : 'Set as membrane', 'panelLines', { value: JSON.stringify({ ids }), primary: true })}</div>`; // prettier-ignore
}
// A membrane that is drawn. A tap selects its lines
const sheetRow = ({ membrane, ids, more, line }) =>
  `<button class="sheet${ids.some(id => panel.selectedLines.includes(id)) ? ' picked' : ''}"${line ? ` style="grid-row:${line}"` : ''} data-action="panelLines" data-value="${escapeHtml(JSON.stringify({ ids, isDrawn: true }))}"><b>${escapeHtml(MATERIALS[membrane].name)}</b><small>${escapeHtml(more)}</small></button>`; // prettier-ignore
function otherRow({ typeName, piece, ids }) {
  const name = materialNameOf(piece);
  return layerButton({
    swatch: swatchOf(piece.material),
    name: name ?? typeText(typeName),
    more: name ? typeAndCount(typeName, name, ids.length) : shapeCount(ids.length),
    size: name ? '' : 'Choose',
    action: 'panelPick',
    value: pickValue(typeName, ids),
    isPicked: isPickedInDrawing(ids),
  });
}
function partList(part, n) {
  const { kind, sides, spots, drawn, layers, element, needsSheet, sheets, studs, between } = part,
    { membranes, roof } = panel.detail,
    isAdding = panel.picking?.kind === 'joint',
    flank = panel.result?.flanks?.[part.elements[0]], // they come in the order of the elements
    U = flank?.side === sides[0] && flank.kind === kind ? flank.U : null,
    isFloor = kind === 'floor', // with the room at the top
    outer = between === 'room' ? 'Room' : part.void ? 'Ground' : 'Outside',
    inner = between === 'outdoors' ? 'Outside' : 'Room',
    ends = isFloor ? [inner, outer] : [outer, inner],
    groups = [], // { rows, crossed }: a layer, or a membrane with what belongs under it
    sealable = sealableJoints(part),
    // under a membrane on the room side of the insulation
    addJoint = (joint, sheet) => {
      const own = sealable[joint],
        rows = sheet ? [sheet] : [];
      if (own) rows.push(line => `<label class="seal" style="grid-row:${line}"><input type="checkbox" data-panel="sealed" data-type="${escapeHtml(own.key)}"${own.sealed ? ' checked' : ''}><span>Sealed airtight<small>${SEALED_HELP}</small></span></label>`); // prettier-ignore
      if (rows.length) groups.push({ rows });
    };
  drawn.forEach((layer, i) => {
    const { key, name, d, like, crossed, id } = layers[i],
      sheet = MATERIALS[membranes[key]]?.name;
    let joint = null;
    if (sheets[i]) joint = line => sheetRow({ membrane: sheets[i].id, ids: sheets[i].ids, more: 'Drawn membrane', line });
    else if (key && (sheet || isAdding)) joint = line => `<button class="sheet" style="grid-row:${line}" data-action="panelJoint" data-value="${escapeHtml(JSON.stringify([key, layers[i - 1].name, name]))}">${sheet ? `<b>${escapeHtml(sheet)}</b><small>Membrane</small>` : '<b>Add it here</b>'}</button>`; // prettier-ignore
    addJoint(i, joint);
    const size = `${formatNumber(d, d % 1 ? 1 : 0)} mm`;
    const group = { rows: [], crossed: crossed && { ...crossed, d } };
    groups.push(group);
    if (part.void && name === 'Void')
      group.rows.push(line => layerButton({ line, size, swatch: '<i class="mat air"></i>', name: capitalise(VOID_AIRS[part.void.air].part.replace(/^an? /, '')), more: part.void.isAssumed ? 'Assumed. Tap to choose' : 'Tap to change', action: 'panelTab', value: 'moisture' })); // prettier-ignore
    else if (id === 'air')
      group.rows.push(line =>
        layerButton({
          line,
          size,
          swatch: '<i class="mat air"></i>',
          name: layer.ventilated ? 'Ventilated airspace' : 'Still airspace',
          more: layer.ventilated ? 'Tap if closed' : 'Tap if ventilated',
          action: 'panelGap',
          value: JSON.stringify(layer.regions),
        }),
      );
    else {
      const own = piecesOfLayer(layer),
        ids = own.map(piece => piece.id),
        types = [...new Set(own.map(({ typeName }) => typeName))].map(typeText).join(', ');
      group.rows.push(line => layerButton({ line, size, swatch: swatchOf(layer), name, more: `${typeAndCount(types, name, ids.length)}${like ? `. Moisture as ${like}` : ''}`, action: 'panelPick', value: pickValue(own[0]?.typeName ?? null, ids), isPicked: isPickedInDrawing(ids) })); // prettier-ignore
    }
  });
  const last = sheets[drawn.length];
  addJoint(
    drawn.length,
    last && (line => sheetRow({ membrane: last.id, ids: last.ids, more: 'Drawn membrane', line })),
  );
  if (isFloor) groups.reverse();
  const rows = groups.flatMap(group => group.rows.map(row => ({ row, crossed: group.crossed }))),
    crossedRows = rows.flatMap(({ crossed }, i) => (crossed ? [i + 1] : [])),
    crossedParts = rows.flatMap(({ crossed }) => crossed ?? []),
    [above, below] = isFloor ? ['below', 'above'] : ['above', 'below'];
  // it starts and ends within a layer where the studs do
  const share = (part, side) => `calc(var(--row) * ${((part?.[side] ?? 0) / (part?.d || 1)).toFixed(2)})`,
    margins = `margin:${share(crossedParts[0], above)} 0 ${share(crossedParts.at(-1), below)}`;
  const bracket = crossedRows.length
    ? `<button class="bracket" style="grid-row:${crossedRows[0]}/${crossedRows.at(-1) + 1};${margins}" data-action="panelStuds" data-value="[${part.elements}]" aria-label="${STUD_TITLES[kind]}: ${studs.width} mm wide at ${studs.spacing} mm"><b>${STUD_NAMES[kind]}</b><span>${formatNumber(studs.width)} mm</span><span>at ${formatNumber(studs.spacing)}</span></button>` // prettier-ignore
    : '';
  return `<div class="partlist"><div class="partname"><h3>${partName(part)}${sidesText(spots)}</h3>${U ? `<span>U ${formatNumber(U, 2)} W/m²K${infoButton(`U-${n}`, `the U-value of this ${kind}`)}</span>` : ''}</div>${U ? aboutU(`U-${n}`, kind, U, studs) : ''}
    ${kind === 'roof' && element !== 'pitch' ? field(`panel-roof-${n}`, 'Above it', `<select id="panel-roof-${n}" data-panel="roof">${optionTags([['', `${PART_NAMES[element]}${roof ? '' : ' (from the layers)'}`], ...ROOF_KINDS.map(key => [key, PART_NAMES[key]])].slice(roof ? 1 : 0), roof ?? '')}</select>`) : ''}
    ${studs && !crossedRows.length ? `<p class="note">The ${STUD_NAMES[kind].toLowerCase()} do not show, because the layers they cross are not in the drawing now.</p>` : ''}
    <p class="end">${ends[0]}${element === 'loft' ? '. Concrete tiles, a breather membrane and a ventilated loft are added' : !needsSheet ? '' : element === 'pitch' ? '. Concrete tiles, a ventilated batten space and a breather membrane are added, because no waterproof layer is drawn' : '. An EPDM sheet is added, because no waterproof layer is drawn'}</p>
    <div class="layers${bracket ? ' framed' : ''}">${rows.map(({ row }, i) => row(i + 1)).join('')}${bracket}</div>
    <div class="actions"><span class="end">${ends[1]}</span>${button(isAdding ? 'Cancel' : 'Add membrane', 'panelAddMembrane', { link: true, disabled: !isAdding && drawn.length < 2 })}${button(crossedRows.length ? `Edit ${STUD_NAMES[kind].toLowerCase()}` : `Add ${STUD_NAMES[kind].toLowerCase()}`, 'panelStuds', { value: `[${part.elements}]`, link: true })}</div>
    ${bracket ? `<button class="studs-at" data-action="panelStuds" data-value="[${part.elements}]">${panelStudPicture(part)}</button>` : ''}
    ${between ? '' : `<a class="open" data-part="${n}" target="basiltem" hidden>Open this ${kind} in BasilTEM</a>`}
  </div>`; // prettier-ignore
}

// ---------- choosing ----------
const backRow = title => `<div class="back">${button(symbol('M15 5l-7 7 7 7'), 'panelBack', { label: 'Back to the build-up' })}<h3>${title}</h3></div>`; // prettier-ignore
function materialPicker() {
  const { typeName, ids, all, query } = panel.picking,
    ofType = typeName === null ? [] : piecesOfType(typeName),
    scope = (value, text) => button(text, 'panelScope', { value, pressed: all === (value === 'all') }),
    canSplit = ofType.length > ids.length;
  return `${backRow(typeName === null ? `Material of ${shapeCount(ids.length)}` : typeName ? `Material of “${escapeHtml(typeName)}”` : 'Material of shapes without a type')}
  ${canSplit ? `<div class="switch">${scope('all', `All ${ofType.length} shapes`)}${scope('own', ids.length === 1 ? 'Only this one' : `Only these ${ids.length}`)}</div>` : ''}
  <input type="search" id="panel-search" data-search="panel" placeholder="Find a material or λ" aria-label="Find a material by name or λ" value="${escapeHtml(query)}" autocomplete="off">
  ${panelPickList()}`; // prettier-ignore
}
const LAMBDA_QUERY = /^\s*(?:λ|lambda)?\s*(\d*[.,]\d*|\d+)\s*$/i;
function panelPickList() {
  const { typeName, all, query, ids } = panel.picking,
    piece = panel.pieces.find(({ id }) => ids.includes(id)),
    now = piece?.material?.name ?? NO_MATERIAL[piece?.choice],
    usual = typeName ? materialOfWords(typeName) : null,
    [, lambda] = LAMBDA_QUERY.exec(query) ?? [],
    library = Object.values(MATERIALS).filter(m => !m.mem && !m.air && m.k > 0),
    row = ([id, name, k]) => `<button class="option" data-action="panelMaterial" data-value="${id}" aria-pressed="${name === now}"><span>${escapeHtml(name)}</span>${k ? `<span class="d">λ ${formatNumber(k, k < 0.1 ? 3 : 2)}</span>` : ''}</button>`, // prettier-ignore
    group = (title, options) => (options.length ? `<h4>${title}</h4>${options.map(row).join('')}` : ''),
    fromLibrary = list => list.map(m => [m.id, m.name, m.k]),
    left = [...Object.entries(NO_MATERIAL), ...Object.entries(LEFT_OUT).map(([id, m]) => [id, m.name])];
  let html;
  if (query.trim()) {
    const found = lambda
      ? library.filter(m => Math.abs(m.k / Number(lambda.replace(',', '.')) - 1) < 0.15).sort((a, b) => a.k - b.k)
      : library.filter(m => hasWords(`${m.name} ${m.cat}`, query));
    html = group(lambda ? 'With a λ close to this' : 'Found', fromLibrary(found)) + group('Not a material', left.filter(([, name]) => !lambda && hasWords(name, query))); // prettier-ignore
    html ||= `<p class="note">Nothing found. For a material of your own, choose Own material… under TEM material in the Properties of the shape.</p>`; // prettier-ignore
  } else {
    const cat = piece?.material?.cat ?? MATERIALS[usual]?.cat,
      groups = groupBy(library, m => m.cat).sort(([a], [b]) => (b === cat) - (a === cat)),
      suggested = usual && [usual, choiceName(usual), materialForShape(usual)?.k];
    html = (suggested ? group('Suggested by the name', [suggested]) : '') + groups.map(([name, list], n) => group(name, fromLibrary(list)) + (n ? '' : group('Not a material', left))).join(''); // prettier-ignore
  }
  return `<div id="panel-list">${all || !typeName ? '' : `<p class="note">${ids.length === 1 ? 'This shape gets' : 'These shapes get'} the material. The others stay as they are.</p>`}${html}</div>`; // prettier-ignore
}
const choiceName = id => NO_MATERIAL[id] ?? LEFT_OUT[id]?.name ?? MATERIALS[id].name;
function linePicker() {
  const { ids } = panel.picking,
    now = panel.lines.find(({ id }) => ids.includes(id))?.membrane ?? '';
  return `${backRow(`Membrane of ${lineCount(ids.length)}`)}<p class="note">It counts in the moisture check where it runs between two layers of a plain wall, roof or floor, or along a face, within ${LINE_REACH} mm.</p>
  ${membraneList(now, 'panelLineMembrane', 'Not a membrane')}`;
}
const membraneList = (now, action, none) =>
  `<div id="panel-list">${[['', none], ...Object.values(MATERIALS).filter(m => m.mem).map(m => [m.id, m.name])].map(([id, name]) => `<button class="option" data-action="${action}" data-value="${id}" aria-pressed="${id === now}"><span>${escapeHtml(name)}</span></button>`).join('')}</div>`; // prettier-ignore
function membranePicker() {
  const { key, between } = panel.picking;
  return `${backRow('Membrane')}<p class="note">Between ${between.map(name => escapeHtml(name ?? 'the ventilated airspace')).join(' and ')}. Or draw it: select a line or polyline in the drawing.</p>
  ${membraneList(panel.detail.membranes[key] ?? '', 'panelMembrane', 'No membrane')}`; // prettier-ignore
}
