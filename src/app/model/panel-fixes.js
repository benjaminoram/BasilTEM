// ---------- changes that could help, in the live panel ----------
// The changes of fixes.js are tried on the design of a plain part. Some of them can be made here: a membrane and the conditions
// that are kept with the detail. All others are edits of the drawing.
// Returns what to change in the detail as { conditions, membranes, sealed, and voidAir if that changes }, or null if it has to be drawn. membranes: { key: id, or null for none }.
// sealed: { key: whether it is airtight }
function fixForDetail(design, before, part) {
  if (!panel.detail || part.kind === 'design') return null;
  const isKept = key => PANEL_CONDITIONS.includes(key),
    others = conditions => Object.entries(conditions).filter(([key]) => !isKept(key)),
    rest = d => JSON.stringify([{ ...d, id: null, layers: null, conditions: others(d.conditions) }, d.layers.filter(layer => !MATERIALS[layer.id]?.mem)]), // prettier-ignore
    sheets = sheetsOf(design, part);
  // better ventilation of the void below a floor is something to say, not to draw
  const airChangesOf = d => d.layers[voidOfDesign(d)]?.airChanges ?? 0,
    isVented = !!part.void && airChangesOf(design) !== airChangesOf(before);
  if (isVented) return { conditions: {}, membranes: {}, sealed: {}, voidAir: 'vented' };
  if (rest(design) !== rest(before) || !sheets) return null;
  const were = sheetsOf(before, part) ?? {},
    changed = PANEL_CONDITIONS.filter(key => design.conditions[key] !== before.conditions[key]);
  return {
    conditions: Object.fromEntries(changed.map(key => [key, design.conditions[key]])),
    membranes: { ...Object.fromEntries(Object.keys(were).map(key => [key, null])), ...sheets },
    sealed: Object.fromEntries([...sealedKeys(before, part).map(key => [key, false]), ...sealedKeys(design, part).map(key => [key, true])]), // prettier-ignore
  };
}
// The membranes of a design and where they are: [{ id, sealed, index in the design, joint, key }]. joint: number of the drawn layer
// on the room side, or how many there are for the room surface. null above the drawn layers, and undefined inside one
function placedSheets({ layers }, { layers: drawn, origins, design, roomKey }) {
  const solid = origins.filter((_, n) => !MATERIALS[design.layers[n].id]?.mem);
  let count = 0;
  return layers.flatMap(({ id, sealed }, index) => {
    if (!MATERIALS[id]?.mem) {
      count++;
      return [];
    }
    const [outer, inner = drawn.length] = [solid[count - 1], solid[count]],
      joint = inner === null ? null : inner === outer ? undefined : inner,
      key = joint == null ? null : joint === drawn.length ? roomKey : drawn[joint].key;
    return [{ id, sealed: !!sealed, index, joint, key }];
  });
}
// The membranes of a design by the joints of the drawing: { key: id }. null if one is at no joint between two
// drawn layers, or if one that is drawn as a line would change
function sheetsOf(design, part) {
  const { sheets: lines = {}, layers: drawn } = part,
    sheets = {};
  let unchanged = 0;
  for (const { id, joint, key } of placedSheets(design, part)) {
    const line = lines[joint];
    if (line) {
      if (line.id !== id) return null;
      unchanged++;
      continue;
    }
    if (joint === null || joint === 0) continue; // above the drawn layers, such as the underlay over a loft
    if (joint === undefined || joint === drawn.length || sheets[key]) return null;
    sheets[key] = id;
  }
  return unchanged === Object.keys(lines).filter(joint => joint >= part.start).length ? sheets : null;
}
const sealedKeys = (design, part) => placedSheets(design, part).flatMap(({ sealed, key }) => (sealed && key ? [key] : [])); // prettier-ignore
// The joints of a part where a membrane can be sealed: { joint: { key, sealed } }
const sealableJoints = part =>
  Object.fromEntries(
    placedSheets(part.design, part)
      .filter(({ index, key }) => key && canBeSealed(part.design, index))
      .map(({ joint, key, sealed }) => [joint, { key, sealed }]),
  );
