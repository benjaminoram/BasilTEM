// ---------- studs and joists, in the live panel ----------
const STUD_TITLES = { wall: 'Studs in the wall', roof: 'Joists in the ceiling or roof', floor: 'Joists in the floor' };
const STUD_NAMES = { wall: 'Studs', roof: 'Joists', floor: 'Joists' };
// One group of fields for each object of the part that was tapped: elements that look alike can have studs of their own
function panelStuds(elements) {
  const { layout } = panel,
    objects = layout?.elements?.length ? studObjects() : [],
    own = objects.filter(object => object.some(n => elements.includes(n)));
  return (own.length ? own : objects).map(studsOfObject).join('') || '<p class="note">No plain wall, roof or floor goes on beyond this drawing.</p>'; // prettier-ignore
}
// The joists of the shapes that were selected in the drawing, see model/panel-spaces.js
const spaceTitle = ids => (areLevel(ids) ? 'Joisted floor or roof' : 'Stud wall');
const SPACE_PROBLEMS = {
  open: 'This airspace is open to the air beside it. Draw what closes it, or tap the triangle of a side where it carries on, so that it says “Continues”.', // prettier-ignore
  air: 'No air was found on both sides of it. Draw the layers above and below it too.',
};
function spaceRow(chosen) {
  if (!panel.detail || !chosen.every(canBeSpace)) return '';
  const ids = chosen.map(({ id }) => id),
    isSet = chosen.every(isSpacePiece),
    { elements } = foundForSpaces(ids),
    kinds = [...new Set(elements.map(n => panel.layout.elements[n].kind))],
    what = isSet && kinds.length === 1 ? kinds[0] : null,
    name = areLevel(ids) ? 'joists' : 'studs';
  return `<div class="chosen"><span><b>${what ? `Part of a ${what}` : `Are there ${name} in it?`}</b><small>${what ? (elements.some(n => studsOf(panel.layout.elements[n])) ? `With ${name}` : `Without ${name}`) : areLevel(ids) ? 'It then counts as a floor or roof' : 'It then counts as a wall'}</small></span>${button(isSet ? `Edit ${name}` : spaceTitle(ids), 'panelSpace', { value: JSON.stringify(ids), primary: !isSet })}</div>`; // prettier-ignore
}
function panelSpace(ids) {
  const { elements, problem } = foundForSpaces(ids),
    { layout } = panel,
    note = problem
      ? SPACE_PROBLEMS[problem]
      : elements.length
        ? null
        : 'Tap “Outdoors” on the Heat tab where a heated room is. Then choose the joists here.';
  return `${note ? `<p class="note">${note}</p>` : ''}${elements.length ? panelStuds(elements) : ''}
  ${elements.some(n => layout.elements[n].between === 'room') ? '<p class="note">There is a room on both sides, so it loses no heat itself. Its joists still count beside the walls.</p>' : ''}
  <p>${button(areLevel(ids) ? 'Not a floor or roof' : 'Not a wall', 'panelNoSpace', { value: JSON.stringify(ids), link: true })}</p>`; // prettier-ignore
}
const AIRSPACE = 'the still airspace';
const layerName = ({ name, cat, d }) => `${cat === 'Air' ? AIRSPACE : name}, ${formatNumber(d)} mm`;
function studsOfObject(object) {
  const [n] = object,
    element = panel.layout.elements[n],
    { kind, layers } = element,
    studs = studsOf(element),
    choices = new Map(studChoices(layers).map(({ key, from, to }) => [key, `${to > from ? 'Across' : 'In'} ${layers.slice(from, to + 1).map(layerName).join(' and ')}`])), // prettier-ignore
    known = !studs || choices.has(studs.layer),
    options = [['', 'None'], ...(known ? [] : [[studs.layer, 'Layers that are not in the drawing now']]), ...choices], // prettier-ignore
    title = `<h3>${STUD_TITLES[kind]}${sidesText(spotsOf(object))}</h3>`,
    ventilated = layers.some(l => l.ventilated);
  return `${title}${choices.size || studs ? `<div class="f"><select id="panel-studs-${n}" data-panel="studs" data-type="${n}" aria-label="${STUD_TITLES[kind]}">${optionTags(options, studs?.layer ?? '')}</select></div>` : '<p class="note">They can stand in insulation or in still air. This part has neither.</p>'}
    ${ventilated ? '<p class="note">An airspace marked “Outdoors” is ventilated, so battens in it do not count. Tap it in the build-up to make it still air.</p>' : ''}
    ${studs && known ? studSizes(n, studs) : ''}`; // prettier-ignore
}
function studSizes(n, studs) {
  const isSteel = !!STUD_MATERIALS[studs.material].steel,
    element = panel.layout.elements[n],
    { kind, layers } = element,
    place = placeOfStuds(depthForStuds(element, studs), studs),
    number = (key, label, unit, value) =>
      field(`panel-stud-${n}-${key}`, label, withUnit(`<input type="number" inputmode="decimal" step="any" id="panel-stud-${n}-${key}" data-panel="stud" data-type="${n}|${key}" value="${formatNumber(value, value % 1 ? 1 : 0).replace(/,/g, '')}">`, unit)), // prettier-ignore
    material = field(`panel-stud-${n}-material`, 'Material', `<select id="panel-stud-${n}-material" data-panel="stud" data-type="${n}|material">${optionTags(Object.entries(STUD_MATERIALS).map(([id, { name }]) => [id, name]), studs.material)}</select>`); // prettier-ignore
  return `<div class="studs-at">${panelStudPicture({ kind, drawn: layers, studs })}</div><div class="sizes">${material}
    ${number('cold', 'From the cold side', 'mm', tenths(place.cold))}${number('depth', kind === 'wall' ? 'Depth' : 'Depth of the joists', 'mm', tenths(place.depth))}
    ${number('width', 'Width', 'mm', studs.width)}${number('spacing', 'Centre to centre', 'mm', studs.spacing)}
    ${isSteel ? number('thickness', 'Steel thickness', 'mm', studs.thickness) : number('share', 'Timber share', '%', studs.share * 100)}</div>
    ${isSteel ? '' : '<p class="note">The timber share is for heat loss. It counts plates and noggins too.</p>'}`; // prettier-ignore
}
// Where the studs of a plain part sit in it
function panelStudPicture({ kind, drawn, studs }) {
  const chosen = studs && chosenLayers(drawn, studs);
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
    STUD_TITLES[part.kind] + sidesText(part.spots),
    `Spread evenly: ${layers.map(({ layer, k }) => `λ ${formatNumber(layer.k, 3)} of ${escapeHtml(layerName(layer))} counts as ${formatNumber(k, 3)}`).join(', ')}`, // prettier-ignore
  ]);
