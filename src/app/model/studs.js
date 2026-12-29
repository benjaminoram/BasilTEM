// ---------- studs, rafters and joists in the insulation ----------
// Layers marked "Between studs" are crossed by the studs of design.stud: { material, width, spacing, thickness }. The engine
// simulates a section across a stud (engine/studs.js) after the plain area, and its results are added to the others.
const isStudPlace = position => position.kind.startsWith('stud');
const hasStuds = design => !!HX.studZone(layersWithMaterials(design));
const isSteelFrame = design => !!STUD_MATERIALS[design.stud.material].steel;
const FRAME_NAMES = { wall: 'stud', bwall: 'stud', pitch: 'rafter' };
// What the crossing parts are called in this element: stud, rafter or joist
const studName = design => (isSteelFrame(design) ? 'steel stud' : FRAME_NAMES[design.element] || 'joist');

function studInput(design) {
  if (!hasStuds(design)) return null;
  const { material: kind, width, spacing, thickness } = design.stud;
  return {
    m: MATERIALS[STUD_MATERIALS[kind].id],
    width,
    spacing,
    thickness: isSteelFrame(design) ? thickness : 0,
  };
}
// The results of the plain area together with those of the section, and without them
const withStuds = (result, studs) => ({
  ...result,
  studs,
  positions: [...result.positions, ...studs.places],
  timber: studs.timber ? [...result.timber, { ...studs.timber, isStud: true }] : result.timber,
});
const withoutStuds = result => ({
  ...result,
  studs: null,
  positions: result.positions.filter(p => !isStudPlace(p)),
  timber: result.timber.filter(t => !t.isStud),
});
const studSummary = design => {
  const { width, spacing, thickness } = design.stud,
    steel = isSteelFrame(design) ? ` of ${thickness} mm steel` : '';
  return `${STUD_MATERIALS[design.stud.material].name}, ${width} mm wide${steel}, ${spacing} mm apart`;
};
// ---------- where the studs sit in the depth of their layers ----------
// { whole, cold, depth } in mm: the layers that the studs stand in, how far from their cold side the studs start, and how deep
// they are. The rest is on the room side. A layer that they cross partly is split in two or three of the same material.
const LEAST_DEPTH = 10, // mm, of studs
  LEAST_REST = 1; // mm of a layer beside the studs
const tenths = mm => Math.round(mm * 10) / 10;
function movedStuds({ whole, cold, depth }, key, value) {
  const least = Math.min(LEAST_DEPTH, whole);
  if (key === 'cold') {
    const start = toNumber(value, 0, 0, whole - least);
    return { whole, cold: start, depth: Math.min(depth, whole - start) };
  }
  const deep = toNumber(value, whole, least, whole);
  return { whole, cold: Math.min(cold, whole - deep), depth: deep };
}
// The part of each layer that is on the cold side of the studs, between them and on their room side
function layersAcrossStuds(layers, { cold, depth }) {
  let from = 0;
  return layers.map(({ d }) => {
    const reach = [0, cold, cold + depth, Infinity],
      share = n => Math.max(0, Math.min(from + d, reach[n + 1]) - Math.max(from, reach[n])),
      parts = { above: share(0), crossed: share(1), below: share(2) };
    from += d;
    return parts;
  });
}
function splitByStuds(layer, { above, crossed, below }) {
  if (crossed < LEAST_REST) return [layer];
  const outer = above < LEAST_REST ? 0 : tenths(above),
    inner = below < LEAST_REST ? 0 : tenths(below);
  return [
    ...(outer ? [{ ...layer, d: outer }] : []),
    { ...layer, d: tenths(layer.d - outer - inner), bridged: 1 },
    ...(inner ? [{ ...layer, d: inner }] : []),
  ];
}
// Layers of a design that the studs stand in, with what they leave of the same material on either side:
// { first, last, whole, cold, depth }, or null without studs
function studPlace({ layers, ...design }) {
  const zone = HX.studZone(layersWithMaterials({ ...design, layers }));
  if (!zone) return null;
  let { first, last } = zone;
  const goesOn = (n, { id }) => layers[n]?.id === id && !layers[n].bridged && !layers[n].airChanges,
    depthOf = (from, to) => tenths(layers.slice(from, to).reduce((sum, { d }) => sum + d, 0));
  while (goesOn(first - 1, layers[zone.first])) first--;
  while (goesOn(last + 1, layers[zone.last])) last++;
  return { first, last, whole: depthOf(first, last + 1), cold: depthOf(first, zone.first), depth: depthOf(zone.first, zone.last + 1) }; // prettier-ignore
}
// Studs that reach the room side of their layers stay there when their depth changes, unless they were given a distance from
// the cold side of a wall
function placeStuds(design, key, text) {
  const place = studPlace(design);
  if (!place) return;
  const { first, last, whole, cold, depth } = place,
    moved = movedStuds(place, key, text === '' ? null : text),
    isFlush = whole - cold - depth < LEAST_REST && (!cold || isRoof(design));
  if (key === 'depth' && isFlush) moved.cold = whole - moved.depth;
  const joined = [];
  for (const own of design.layers.slice(first, last + 1)) {
    const layer = { ...own };
    delete layer.bridged;
    const before = joined.at(-1);
    if (before?.id === layer.id) before.d = tenths(before.d + layer.d);
    else joined.push(layer);
  }
  const parts = layersAcrossStuds(joined, moved);
  design.layers.splice(first, last + 1 - first, ...joined.flatMap((layer, n) => splitByStuds(layer, parts[n])));
}

// Name and material id of a timber result, which is a layer or the studs
const timberName = (t, design) =>
  t.isStud ? `timber ${studName(design)}s` : shortName(design.layers[t.layer].id, design);
const timberMaterial = (t, design) =>
  t.isStud ? MATERIALS[STUD_MATERIALS[design.stud.material].id] : material(design.layers[t.layer].id, design);
