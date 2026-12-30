// ---------- build-up page ----------
const AIR_CHANGE_OPTIONS = [
  [0, 'Sealed'],
  [2, 'Slight'],
  [5, 'Weak, 5/h'],
  [10, 'Some, 10/h'],
  [20, 'Good, 20/h'],
  [30, 'Good, 30/h'],
  [50, 'Open, 50/h'],
  [100, 'Open, 100/h'],
];
const vapourText = mu => (mu >= 1e5 ? 'vapour tight' : mu);

const SEALED_HELP = 'Taped at laps, edges and pipes';
function layerRow(design, index, resistance) {
  const layer = design.layers[index],
    m = material(layer.id, design),
    name = escapeHtml(m.name),
    layerField = property => `data-layer="${property}" data-value="${index}"`;

  let facts = `λ ${m.k} W/mK, μ ${vapourText(m.mu)}`;
  if (m.mem) facts = typeof m.sd === 'number' ? `sd ${m.sd} m` : 'sd changes with humidity';
  if (m.air) facts = `Resistance ${formatNumber(resistance, 2)} m²K/W`;

  const thickness = m.mem
    ? ''
    : withUnit(
        `<input type="number" inputmode="decimal" id="layer-${index}-thickness" min="${LAYER_LIMITS.d[0]}" max="${LAYER_LIMITS.d[1]}" step="any" value="${layer.d}" ${layerField('d')} aria-label="Thickness of ${name}">`,
        'mm',
      );

  let extra = '';
  if (m.air) {
    const now = layer.airChanges || 0,
      known = AIR_CHANGE_OPTIONS.some(([n]) => n === now),
      options = known ? AIR_CHANGE_OPTIONS : [...AIR_CHANGE_OPTIONS, [now, `${now}/h`]];
    extra = selectBox(
      `layer-${index}-air-changes`,
      `${layerField('airChanges')} aria-label="Ventilation of the air layer"`,
      options,
      now,
    );
  } else if (m.ins)
    extra = `<label class="row" style="gap:6px;font-size:14px;flex-wrap:nowrap"><input type="checkbox" id="layer-${index}-bridged" ${layerField('bridged')}${layer.bridged ? ' checked' : ''}>Between studs</label>`;
  else if (canBeSealed(design, index))
    extra = `<label class="row" style="gap:6px;font-size:14px;flex-wrap:nowrap" title="${SEALED_HELP}"><input type="checkbox" id="layer-${index}-sealed" ${layerField('sealed')}${layer.sealed ? ' checked' : ''}>Sealed airtight</label>`;

  // the arrows follow the list, which has the room at the top in a floor, and + adds the layer below
  const up = hasRoomOnTop(design),
    out = ['moveLayerOut', `Move ${m.name} outwards`, index === 0],
    inwards = ['moveLayerIn', `Move ${m.name} towards the room`, index === design.layers.length - 1];
  const operation = (sign, action, label, disabled) => button(sign, action, { value: index, label, disabled });
  return `<div class="L">
    <b>${index + 1}</b><span class="sw" style="background:${materialColour(m)}"></span>
    <button class="nm" data-action="pickMaterial" data-value="${index}">${name}<small>${facts}</small></button>
    <div class="thk">${thickness}</div>
    <div class="vt">${extra}</div>
    <div class="ops">${operation('↑', ...(up ? inwards : out))}${operation('↓', ...(up ? out : inwards))}${operation('Swap', 'pickMaterial', `Swap ${m.name}`)}${button('+', 'addLayer', { value: up ? index - 1 : index, label: `Add a layer after ${m.name}` })}${operation('✕', 'removeLayer', `Remove ${m.name}`)}</div>
  </div>`;
}

function heatLossText(design, wall) {
  const studs = hasStuds(design) && (isSteelFrame(design) || design.frameShare > 0),
    bridges = BRIDGES.map(bridge => {
      const effect = effectOf(bridge, wall);
      if (effect) return bridge.added(effect, wall.U, design);
      return hasBridge(bridge, design) && bridge.ignored(design);
    });
  return [
    studs && `${formatNumber(wall.plainU, 2)} between the ${studName(design)}s.`,
    studs && isSteelFrame(design) && 'Their effect comes from a two-dimensional calculation.',
    ...bridges,
    `Surface temperature factor of the plain area: ${formatNumber(wall.factor, 2)}.`,
    wall.groundU != null &&
      `The soil does not count here. With the ground the U-value of the whole is ${formatNumber(wall.groundU, 2)}, from a two-dimensional calculation.`,
    wall.vented >= 0 && 'Layers outside the ventilated gap do not count towards the U-value.',
  ]
    .filter(Boolean)
    .join(' ');
}
const bracketWallsButton = () =>
  `<div class="f">${button('Choose a wall with helping hand brackets', 'pickBracketWall')}<small>Lists ready-made rainscreen walls. Choosing one replaces the layers above. You can undo it.</small></div>`;

// The drawing shows the last calculated design, and follows the edits as soon as they are calculated
function sectionOfDesign() {
  const { analysis } = state;
  if (!analysis) return '';
  return `<section>
    ${heading('Temperature and dew point', 'Where the dew point line touches the temperature line, water condenses. Red dots mark it.')}
    ${sectionFigure(analysis)}
  </section>`;
}
function heatLossTitle(design) {
  if (isRoof(design)) return hasStuds(design) ? `${capitalise(studName(design))}s, chimney stack and heat loss` : 'Chimney stack and heat loss'; // prettier-ignore
  return hasStuds(design) ? 'Studs, heat loss and brackets' : 'Heat loss and brackets';
}
function buildUpPage() {
  const { design } = state,
    fields = settingFields(design),
    wall = HX.steady(engineInput(design, state.weatherFile)),
    counted = design.layers.length - wall.layers.length, // layers before this one do not count towards the U-value
    outsideGap = 0.18; // resistance shown for the air layers among them, m2K/W
  const layers = design.layers.map((_, i) => layerRow(design, i, wall.layers[i - counted]?.R ?? outsideGap)),
    bridges = BRIDGES.filter(bridge => isBridgeOffered(bridge, design)).map(bridge => bridgeFields(bridge, fields));
  return `<div class="wrap build">
    <section>
      ${heading('Layers', `List the layers from ${endNames(design).join(' to ').toLowerCase()}. Everything recalculates as you type.`)}
      <div class="form" style="margin-bottom:20px">${LABELS.map(label => fields.setting(label)).join('')}${fields.setting('element')}</div>
      <div class="row" style="margin-bottom:8px">${button('Start from a preset…', 'pickConstruction')}${button('Reverse order', 'reverseLayers')}${lacksSoil(design) ? addSoilButton() : ''}</div>
      <div class="side">${endNames(design)[0]}</div>${fromTop(design, layers).join('')}<div class="side">${endNames(design)[1]}</div>
      ${row(button('Add a layer on the room side', 'addLayer', { value: design.layers.length - 1 }), button('Add a layer on the outside', 'addLayer', { value: -1 }))}
    </section>
    ${sectionOfDesign()}
    <section>
      ${heading(heatLossTitle(design))}
      <div class="form">
        ${studPosition(design)}
        ${studFields(fields)}
        ${bridges.join('')}
        ${design.element === 'wall' ? bracketWallsButton() : ''}
        <div><p><b style="font-size:27px">${formatNumber(wall.U, 2)}</b> W/m²K overall U-value (BS EN ISO 6946)</p><p class="note">${heatLossText(design, wall)}</p></div>
      </div>
    </section>
  </div>`;
}
