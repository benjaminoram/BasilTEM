// ---------- moisture in the plain parts, in the live panel ----------
const PART_NAMES = { wall: 'Wall', floor: 'Floor over a vented void or open air', flat: 'Flat roof', loft: 'Ceiling below a cold loft' }; // prettier-ignore
const partName = ({ kind, name, element }) => (kind === 'design' ? escapeHtml(name) : PART_NAMES[element]);
const sidesText = sides => (sides.length ? ` <small>${sides.map(side => SIDE_NAMES[side].toLowerCase()).join(' and ')}</small>` : ''); // prettier-ignore
const membraneOptions = () => [['', 'No membrane'], ...Object.values(MATERIALS).filter(m => m.mem).map(m => [m.id, m.name])]; // prettier-ignore

function panelMoisture() {
  const { result, message, moisture } = panel;
  if (!result) return '';
  const parts = plainParts(),
    isOld = !!moisture?.parts && moisture.key !== moistureKey(parts),
    canRun = !message && parts.length > 0;
  return `<h3>Moisture in the plain parts</h3>
  ${parts.length ? '' : '<p class="note">No plain wall, roof or floor goes on beyond this drawing.</p>'}
  ${moisture?.error ? note({ warning: true, title: 'The moisture check stopped', text: escapeHtml(moisture.error) }) : ''}
  ${isOld ? '<p class="note">The drawing or its settings have changed since this check.</p>' : ''}
  ${parts.map((part, n) => `<div class="part"><b>${partName(part)}</b>${sidesText(part.sides)}${partOutcome(moisture?.parts?.find(([worst]) => worst.of === partKey(part)), isOld)}${partLayers(part, n)}</div>`).join('')}
  <p>${moisture?.running ? `<span id="panel-progress">Simulating…</span> ${button('Stop', 'panelStopMoisture', { link: true })}` : button(moisture?.parts ? 'Check again' : 'Check moisture', 'panelMoisture', { disabled: !canRun, primary: isOld || !moisture?.parts })}</p>
  ${parts.length ? aboutMoisture(parts) : ''}`; // prettier-ignore
}
const studsText = ({ studs, design }) => {
  const name = studName(design);
  if (studs === 'running') return `This is between the ${name}s. The check along them follows.`;
  if (studs) return `This is between the ${name}s. The check along them was stopped.`;
  return `This condition is checked along the ${name}s too, the others only between them.`;
};
// What the check found. cases: worst first
function partOutcome(cases, isOld) {
  if (!cases) return '';
  const [worst] = cases,
    { judgement, result, input } = worst.analysis,
    { status, headline, detail, checks } = judgement,
    { likely } = condensationOf(worst.analysis).shown,
    passing = cases.filter(c => c.analysis.judgement.status === 'ok').length,
    count = `All checks pass in ${passing} of ${cases.length} conditions`;
  return `<div${isOld ? ' class="old"' : ''}>
    <p class="st">${icon(status)}${escapeHtml(headline)}</p>
    <p>${escapeHtml(detail)}</p>
    <p class="note">${cases.length > 1 ? `${count}. Shown: ${caseName(worst)}.` : `Shown: ${caseName(worst)}.`} Condensation likely: ${likely.some(Boolean) ? monthRanges(likely) : 'in no month'}.${input.studs ? ` ${studsText(worst)}` : ''}</p>
    <details data-kept="checks-${escapeHtml(worst.part)}"><summary>All checks, after ${result.years} years</summary>
      ${checks.map(c => `<p class="st">${icon(c.status)}${escapeHtml(c.title)}: ${escapeHtml(c.value)}</p>`).join('')}
    </details>
  </div>`; // prettier-ignore
}
// The layers that were read, with a list for a membrane at every joint
function partLayers({ kind, element, layers, needsSheet }, n) {
  if (kind === 'design') return '';
  const { membranes, roof } = panel.detail,
    options = membraneOptions(),
    joint = (key, i) =>
      `<select id="panel-membrane-${n}-${i}" data-panel="membrane" data-type="${escapeHtml(key)}" aria-label="Membrane between ${escapeHtml(layers[i - 1].name)} and ${escapeHtml(layers[i].name)}">${optionTags(options, membranes[key] ?? '')}</select>`; // prettier-ignore
  return `<details data-kept="layers-${n}"><summary>Layers and membranes</summary>
    ${kind === 'roof' ? field(`panel-roof-${n}`, 'Above it', `<select id="panel-roof-${n}" data-panel="roof">${optionTags([['', `${PART_NAMES[element]}${roof ? '' : ' (from the layers)'}`], ...ROOF_KINDS.map(key => [key, PART_NAMES[key]])].slice(roof ? 1 : 0), roof ?? '')}</select>`) : ''}
    <p class="note">From outside to the room. Membranes are too thin to draw, so choose them where they are.</p>
    ${element === 'loft' ? '<p class="note">Above: concrete tiles, a breather membrane and a ventilated loft.</p>' : ''}
    ${needsSheet ? '<p class="note">Above: an EPDM sheet, because the drawing has no waterproof layer.</p>' : ''}
    ${layers.map(({ name, d, like, key }, i) => `${key ? joint(key, i) : ''}<p class="layer">${escapeHtml(name)}, ${formatNumber(d, d % 1 ? 1 : 0)} mm${panel.detail.studs[kind]?.layer === name ? `, with ${kind === 'wall' ? 'studs' : 'joists'}` : ''}${like ? `<small>Moisture values of ${escapeHtml(like)}</small>` : ''}</p>`).join('')}
  </details>`; // prettier-ignore
}
function aboutMoisture(parts) {
  const { airtightness, weakSpot, drivingRain } = parts[0].design.conditions,
    own = parts[0].kind !== 'design';
  return `<details data-kept="moisture"><summary>About this check</summary>
    <p>BasilWET simulates each part hour by hour for several years. ${own ? `It tests every direction and both normal and high indoor moisture, with airtightness ${airtightness} m³/m²h and ${DRIVING_RAIN[drivingRain].name.toLowerCase()}.` : 'It uses the build-ups from BasilWET, with their own conditions. Edits of the drawing change only the temperature factor.'}</p>
    <p>“Cold corners and junctions” is mould on the coldest surface of this detail, at factor ${formatNumber(weakSpot, 2)}.</p>
    <p class="note">Moisture inside the junction itself is not simulated. That needs a specialist two-dimensional study.</p>
  </details>`; // prettier-ignore
}
