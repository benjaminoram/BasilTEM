// ---------- studs and joists, in the live panel ----------
const STUD_TITLES = { wall: 'Studs in the wall', roof: 'Joists in the ceiling or roof', floor: 'Joists in the floor' };
function panelStuds() {
  const parts = plainParts();
  return Object.keys(STUD_TITLES)
    .map(kind =>
      studsOfKind(
        kind,
        parts.filter(part => part.kind === kind),
      ),
    )
    .join('');
}
function studsOfKind(kind, parts) {
  if (!parts.length) return '';
  const studs = panel.detail.studs[kind],
    names = [...new Set(parts.flatMap(({ layers }) => layers.filter(l => l.insulating).map(l => l.name)))],
    known = !studs || names.includes(studs.layer),
    options = [['', 'None'], ...(known ? [] : [[studs.layer, `${studs.layer} (not in the drawing now)`]]), ...names.map(name => [name, `In ${name}`])], // prettier-ignore
    title = `<h3>${STUD_TITLES[kind]}</h3>`;
  if (!names.length && !studs)
    return `${title}<p class="note">They can be set where there is a layer of insulation.</p>`;
  return `${title}<div class="f"><select id="panel-studs-${kind}" data-panel="studs" data-type="${kind}" aria-label="${STUD_TITLES[kind]}">${optionTags(options, studs?.layer ?? '')}</select></div>
    ${studs && known ? studSizes(kind, studs, parts) : ''}`; // prettier-ignore
}
function studSizes(kind, studs, parts) {
  const isSteel = !!STUD_MATERIALS[studs.material].steel,
    layer = parts.map(({ drawn }) => drawn[layerWithStuds(drawn, studs)]).find(Boolean),
    number = (key, label, unit, value) =>
      field(`panel-stud-${kind}-${key}`, label, withUnit(`<input type="number" inputmode="decimal" step="any" id="panel-stud-${kind}-${key}" data-panel="stud" data-type="${kind}|${key}" value="${formatNumber(value, value % 1 ? 1 : 0).replace(/,/g, '')}">`, unit)), // prettier-ignore
    material = field(`panel-stud-${kind}-material`, 'Material', `<select id="panel-stud-${kind}-material" data-panel="stud" data-type="${kind}|material">${optionTags(Object.entries(STUD_MATERIALS).map(([id, { name }]) => [id, name]), studs.material)}</select>`); // prettier-ignore
  return `<div class="sizes">${material}
    ${number('width', 'Width', 'mm', studs.width)}${number('spacing', 'Centre to centre', 'mm', studs.spacing)}
    ${number('depth', kind === 'wall' ? 'Depth' : 'Depth of the joists', 'mm', Math.round(Math.min(studs.depth ?? layer.d, layer.d) * 10) / 10)}
    ${isSteel ? number('thickness', 'Steel thickness', 'mm', studs.thickness) : number('share', 'Timber share', '%', studs.share * 100)}</div>
    ${isSteel ? '' : '<p class="note">The timber share is for heat loss. It counts plates and noggins too.</p>'}`; // prettier-ignore
}
// For the facts about a result
const spreadFacts = () =>
  partsWithStuds().map(({ part, layer, k }) => [
    STUD_TITLES[part.kind],
    `Spread evenly through ${escapeHtml(layer.name)}: λ ${formatNumber(layer.k, 3)} counts as ${formatNumber(k, 3)}`,
  ]);
