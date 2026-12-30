// ---------- dialog to choose a construction or material ----------
function materialText(m) {
  let text = `λ ${m.k}, μ ${vapourText(m.mu)}, ${m.rho} kg/m³`;
  if (m.air) text = 'Sealed or ventilated gap';
  if (m.mem) text = (typeof m.sd === 'number' ? `sd ${m.sd} m` : 'variable sd') + (m.note ? `. ${m.note}` : '');
  return text;
}
const materialCard = m => card({ action: 'setMaterial', value: m.id, title: m.name, text: materialText(m) });
// Brackets are not a layer, but people look for them in the list of layers to add. The entry leads to their settings.
const BRACKET_WORDS = 'Helping hand brackets cladding rainscreen aluminium stainless steel';
function bracketEntry(query) {
  const isNewLayer = state.picker.insertAt != null;
  if (!isNewLayer || state.design.element !== 'wall' || !hasWords(BRACKET_WORDS, query)) return '';
  const entry = {
    action: 'showBracketSettings',
    value: '',
    title: 'Helping hand brackets',
    text: 'Not a layer: they pass through the insulation. Opens the bracket settings, where you choose the type and number per m².',
  };
  return cardGroups([entry], () => 'Fixings', card);
}
// Offered above the materials when a layer is swapped
function otherLayers(design, index) {
  const others = design.layers.map(({ id }, i) => {
    const m = material(id, design);
    return i === index
      ? ''
      : `<button data-action="swapLayers" data-value="${i}"><span class="sw" style="background:${materialColour(m)}"></span>${i + 1}. ${escapeHtml(shortName(id, design))}</button>`;
  });
  return `<p>${button('Compare several materials for this layer', 'compareFrom', { value: index })}</p><h3 class="grp">Swap places with</h3><div class="row swap">${fromTop(design, others).join('')}</div><h3 class="grp">Or use another material here</h3>`;
}
function materialPickerTitle() {
  const { layer } = state.picker;
  if (layer == null) return 'Choose a material';
  return `Swap layer ${layer + 1}: ${escapeHtml(shortName(state.design.layers[layer].id, state.design))}`;
}
const PICKER_LISTS = {
  construction: {
    title: () => 'Choose a construction',
    placeholder: 'brick, flat roof, helping hand',
    constructions: CONSTRUCTIONS,
    list: query => constructionCards(CONSTRUCTIONS, query, state.picker.action ?? 'useConstruction'),
  },
  material: {
    title: materialPickerTitle,
    placeholder: 'brick, wool, membrane',
    list(query) {
      const found = allMaterials(state.design).filter(m => hasWords(`${m.name} ${m.cat}`, query));
      return bracketEntry(query) + cardGroups(found, m => m.cat, materialCard);
    },
  },
  junction: {
    title: () => 'Add a junction',
    placeholder: 'window, eaves, corner',
    list: query => junctionCards(query),
  },
  // several materials for the comparison, those like the current one first
  option: {
    title: () => 'Choose materials to compare',
    placeholder: 'wool, cork, membrane',
    list(query) {
      const { design } = state,
        { now } = comparisonOf(design),
        group = material(now.id, design).cat,
        found = allMaterials(design).filter(m => m.id !== now.id && hasWords(`${m.name} ${m.cat}`, query)),
        sorted = [...found.filter(m => m.cat === group), ...found.filter(m => m.cat !== group)];
      return cardGroups(
        sorted,
        m => m.cat,
        m => card({ action: 'toggleOption', value: m.id, title: m.name, text: materialText(m), pressed: state.picker.chosen.includes(m.id) }), // prettier-ignore
      );
    },
  },
};
const dialogTop = (title, close) => `<div class="top"><h2>${title}</h2>${close}</div>`;
const closePickerButton = () => button('Close', 'closePicker');
const pickerList = () => listOf('picker', PICKER_LISTS[state.picker.kind].list(state.picker.query));
function drawPicker() {
  const { kind, query, layer, chosen } = state.picker,
    { design } = state,
    { title, placeholder, constructions } = PICKER_LISTS[kind],
    own = ['material', 'option'].includes(kind) ? button('Add your own material', 'newMaterial', { link: true }) : '',
    swap = layer != null && design.layers.length > 1 ? otherLayers(design, layer) : '',
    add = chosen ? `<div class="bot">${button(chosen.length ? `Add ${chosen.length} to the comparison` : 'Tap the materials to compare', 'addPicked', { primary: true, disabled: !chosen.length })}</div>` : ''; // prettier-ignore
  $('picker').innerHTML = `${dialogTop(title(), closePickerButton())}
  <div class="mid">${swap}${searchFields({ id: 'picker', query, placeholder, constructions })}${own}${pickerList()}</div>${add}`;
}

// ---------- form for a new material ----------
// [key, label, starting value]
const MATERIAL_FIELDS = [
  ['name', 'Name', 'My material'],
  ['rho', 'Density, kg/m³', 300],
  ['k', 'Thermal conductivity λ, W/mK', 0.06],
  ['c', 'Specific heat, J/kgK', 1000],
  ['mu', 'Vapour resistance factor μ, dry', 6],
  ['muw', 'Vapour resistance factor μ, wet', 5],
  ['w80', 'Water content at 80% humidity, kg/m³', 5],
  ['wf', 'Free water saturation, kg/m³', 300],
  ['A', 'Water absorption A, kg/m²√s', 0.02],
  ['por', 'Porosity, 0 to 1', 0.85],
];
const MATERIAL_KINDS = [
  ['', 'Other'],
  ['min', 'Mineral (masonry, plaster)'],
  ['soil', 'Soil below or beside the building'],
  ['w1', 'Solid timber'],
  ['w2', 'Wood-based panel'],
  ['h', 'Plant fibre'],
];
function drawMaterialForm() {
  const inputs = MATERIAL_FIELDS.map(([key, label, value]) => {
    const type = typeof value === 'number' ? 'type="number" step="any"' : 'type="text"';
    return field('material-' + key, label, `<input id="material-${key}" ${type} value="${value}">`);
  });
  const classes = MOULD_CLASSES.map((c, i) => [i, `${c.name}: ${c.examples}`]);
  $('picker').innerHTML = `${dialogTop('Add your own material', closePickerButton())}
  <div class="mid">
    <p class="note">Copy the values from the product data sheet. Values already filled in are reasonable starting points for a light mineral board.</p>
    <div class="form" style="margin-top:16px">${inputs.join('')}${field('material-kind', 'Type', selectBox('material-kind', '', MATERIAL_KINDS, ''))}${field('material-sens', 'Mould sensitivity', selectBox('material-sens', '', classes, 2))}</div>
  </div>
  <div class="bot">${button('Add material', 'createMaterial', { primary: true })}</div>`;
}
function readMaterialForm() {
  const read = key => $('material-' + key).value,
    keys = [...MATERIAL_FIELDS.map(([key]) => key), 'sens'];
  return {
    ...Object.fromEntries(keys.map(key => [key, read(key)])),
    ...materialFlags(read('kind')),
  };
}
