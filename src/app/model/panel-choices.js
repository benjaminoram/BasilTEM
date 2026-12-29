// ---------- materials and the shapes they are for, in the live panel ----------
const piecesOfType = typeName => panel.pieces.filter(piece => piece.typeName === typeName);
const materialNameOf = ({ material, choice }) => material?.name ?? NO_MATERIAL[choice] ?? null;

// Shapes that are in none of the plain parts, by type: [{ typeName, piece, ids }]. piece: one of them
function piecesElsewhere(parts) {
  const known = panel.pieces.filter(({ material }) => material), // as in panel.shapes
    used = new Set(parts.flatMap(({ drawn = [] }) => drawn.flatMap(({ shapes }) => shapes.map(n => known[n]))));
  return groupBy(panel.pieces.filter(piece => !used.has(piece)), ({ typeName, material, choice }) => JSON.stringify([typeName, material?.name, choice])) // prettier-ignore
    .map(([, list]) => ({ typeName: list[0].typeName, piece: list[0], ids: list.map(({ id }) => id) }));
}
// The shapes that a drawn layer consists of
function piecesOfLayer({ shapes }) {
  const known = panel.pieces.filter(({ material }) => material);
  return shapes.map(n => known[n]).filter(Boolean);
}

// isAll: offer it for all shapes of the type first
function pickMaterial(typeName, ids, isAll) {
  const all = piecesOfType(typeName);
  panel.picking = { kind: 'material', typeName, ids, all: isAll && typeName !== null, query: '' };
  return all.length ? pickedIds() : ids;
}
// The shapes that the material will be for
function pickedIds() {
  const { typeName, ids, all } = panel.picking;
  return all ? piecesOfType(typeName).map(({ id }) => id) : ids;
}
// The selection in basilcad changed. An open list of materials or membranes goes with it
function followSelection() {
  const { picking, selected, selectedLines } = panel,
    pieces = panel.pieces.filter(({ id }) => selected.includes(id));
  if (selectedLines.length && !pieces.length) {
    if (picking?.kind === 'material') panel.picking = null; // else it would hide that they can be a membrane
    if (picking?.kind === 'line') picking.ids = selectedLines;
  }
  if (picking?.kind !== 'material' || !pieces.length) return;
  const now = pickedIds();
  if (now.length === selected.length && now.every(id => selected.includes(id))) return;
  const [{ typeName }] = pieces,
    isOneType = pieces.every(piece => piece.typeName === typeName);
  Object.assign(picking, {
    typeName: isOneType ? typeName : null,
    ids: pieces.map(({ id }) => id),
    all: isOneType && pieces.length === piecesOfType(typeName).length,
  });
}
// Whether the choice can be kept for the type itself. Otherwise the shapes get a type of that material
const isForType = ({ typeName, all }) =>
  !!panel.detail && all && !!typeName && !piecesOfType(typeName).some(p => p.isOwn);
// The type that shapes get for a choice, as basilcad takes it
function typeForChoice(id) {
  if (Object.hasOwn(NO_MATERIAL, id)) return { name: NO_MATERIAL[id] };
  const material = materialForShape(id);
  return material && { name: typeNameOf(material), material };
}
