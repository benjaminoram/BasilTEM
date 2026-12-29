// ---------- studs and joists, in the live panel ----------
const STUD_TITLES = { wall: 'Studs in the wall', roof: 'Joists in the ceiling or roof', floor: 'Joists in the floor' };
const STUD_NAMES = { wall: 'Studs', roof: 'Joists', floor: 'Joists' };
function panelStuds(parts) {
  return Object.keys(STUD_TITLES)
    .map(kind =>
      studsOfKind(
        kind,
        parts.filter(part => part.kind === kind),
      ),
    )
    .join('');
}
const AIRSPACE = 'the still airspace';
const layerName = ({ name, cat, d }) => `${cat === 'Air' ? AIRSPACE : name}, ${formatNumber(d)} mm`;
function studsOfKind(kind, parts) {
  if (!parts.length) return '';
  const studs = panel.detail.studs[kind],
    choices = new Map(parts.flatMap(({ drawn }) => studChoices(drawn).map(({ key, from, to }) => [key, `${to > from ? 'Across' : 'In'} ${drawn.slice(from, to + 1).map(layerName).join(' and ')}`]))), // prettier-ignore
    known = !studs || choices.has(studs.layer),
    options = [['', 'None'], ...(known ? [] : [[studs.layer, 'Layers that are not in the drawing now']]), ...choices], // prettier-ignore
    title = `<h3>${STUD_TITLES[kind]}</h3>`,
    ventilated = parts.some(({ drawn }) => drawn.some(l => l.ventilated));
  return `${title}${choices.size || studs ? `<div class="f"><select id="panel-studs-${kind}" data-panel="studs" data-type="${kind}" aria-label="${STUD_TITLES[kind]}">${optionTags(options, studs?.layer ?? '')}</select></div>` : '<p class="note">They can stand in insulation or in still air. This part has neither.</p>'}
    ${ventilated ? '<p class="note">An airspace marked “Outdoors” is ventilated, so battens in it do not count. Tap it in the build-up to make it still air.</p>' : ''}
    ${studs && known ? studSizes(kind, studs) : ''}`; // prettier-ignore
}
function studSizes(kind, studs) {
  const isSteel = !!STUD_MATERIALS[studs.material].steel,
    { part, whole } = partOfStuds(kind, studs.layer),
    place = placeOfStuds(whole, studs),
    number = (key, label, unit, value) =>
      field(`panel-stud-${kind}-${key}`, label, withUnit(`<input type="number" inputmode="decimal" step="any" id="panel-stud-${kind}-${key}" data-panel="stud" data-type="${kind}|${key}" value="${formatNumber(value, value % 1 ? 1 : 0).replace(/,/g, '')}">`, unit)), // prettier-ignore
    material = field(`panel-stud-${kind}-material`, 'Material', `<select id="panel-stud-${kind}-material" data-panel="stud" data-type="${kind}|material">${optionTags(Object.entries(STUD_MATERIALS).map(([id, { name }]) => [id, name]), studs.material)}</select>`); // prettier-ignore
  return `<div class="studs-at">${panelStudPicture(part)}</div><div class="sizes">${material}
    ${number('cold', 'From the cold side', 'mm', tenths(place.cold))}${number('depth', kind === 'wall' ? 'Depth' : 'Depth of the joists', 'mm', tenths(place.depth))}
    ${number('width', 'Width', 'mm', studs.width)}${number('spacing', 'Centre to centre', 'mm', studs.spacing)}
    ${isSteel ? number('thickness', 'Steel thickness', 'mm', studs.thickness) : number('share', 'Timber share', '%', studs.share * 100)}</div>
    ${isSteel ? '' : '<p class="note">The timber share is for heat loss. It counts plates and noggins too.</p>'}`; // prettier-ignore
}
// Where the studs of a plain part sit in it
function panelStudPicture({ kind, drawn }) {
  const studs = panel.detail.studs[kind],
    chosen = studs && chosenLayers(drawn, studs);
  if (!chosen) return '';
  return studPicture({
    layers: drawn.map(layer => ({
      d: layer.d,
      colour: layer.ventilated || layer.cat === 'Air' ? 'transparent' : partColour(layer),
    })),
    from: depthOfLayers(drawn.slice(0, chosen.from)),
    place: placeOfStuds(depthOfLayers(drawn.slice(chosen.from, chosen.to + 1)), studs),
    width: studs.width,
    isSteel: !!STUD_MATERIALS[studs.material].steel,
    name: STUD_NAMES[kind].slice(0, -1).toLowerCase(),
    isStacked: kind !== 'wall',
    roomOnTop: kind === 'floor',
  });
}
// For the facts about a result
const spreadFacts = () =>
  partsWithStuds().map(({ part, layers }) => [
    STUD_TITLES[part.kind],
    `Spread evenly: ${layers.map(({ layer, k }) => `λ ${formatNumber(layer.k, 3)} of ${escapeHtml(layerName(layer))} counts as ${formatNumber(k, 3)}`).join(', ')}`, // prettier-ignore
  ]);
