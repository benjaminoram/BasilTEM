// ---------- changes that could help, in the live panel ----------
// The changes of fixes.js are tried on the design of a plain part. Some of them can be made here: a membrane and the conditions
// that are kept with the detail. All others are edits of the drawing.
// Returns what to change in the detail as { conditions, membranes }, or null if it has to be drawn. membranes: { key: id, or null for none }
function fixForDetail(design, before, part) {
  if (!panel.detail || part.kind === 'design') return null;
  const isKept = key => PANEL_CONDITIONS.includes(key),
    others = conditions => Object.entries(conditions).filter(([key]) => !isKept(key)),
    rest = d => JSON.stringify([{ ...d, id: null, layers: null, conditions: others(d.conditions) }, d.layers.filter(layer => !MATERIALS[layer.id]?.mem)]), // prettier-ignore
    sheets = sheetsOf(design, part);
  if (rest(design) !== rest(before) || !sheets) return null;
  const were = sheetsOf(before, part) ?? {},
    changed = PANEL_CONDITIONS.filter(key => design.conditions[key] !== before.conditions[key]);
  return {
    conditions: Object.fromEntries(changed.map(key => [key, design.conditions[key]])),
    membranes: { ...Object.fromEntries(Object.keys(were).map(key => [key, null])), ...sheets },
  };
}
// The membranes of a design by the joints of the drawing: { key: id }. null if one is at no joint between two
// drawn layers, or if one that is drawn as a line would change
function sheetsOf({ layers }, { layers: drawn, origins, design, sheets: lines = {} }) {
  const solid = origins.filter((_, n) => !MATERIALS[design.layers[n].id]?.mem),
    sheets = {};
  let count = 0,
    unchanged = 0;
  for (const { id } of layers) {
    if (!MATERIALS[id]?.mem) {
      count++;
      continue;
    }
    const [outer, inner] = [solid[count - 1], solid[count]],
      line = lines[inner ?? drawn.length];
    if (line) {
      if (line.id !== id) return null;
      unchanged++;
      continue;
    }
    if (outer == null) continue; // above the drawn layers, such as the underlay over a loft
    if (inner == null || inner === outer || sheets[drawn[inner].key]) return null;
    sheets[drawn[inner].key] = id;
  }
  return unchanged === Object.keys(lines).length ? sheets : null;
}
