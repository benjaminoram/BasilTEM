// ---------- studs and joists in the plain parts beside a detail ----------
// A section between two studs does not show them, so the user says in the panel which insulation they cross. They are kept in
// detail.studs, for each kind of element ('wall', 'roof', 'floor'):
//   { layer, material, width, spacing, thickness, share, depth }
//   layer                         name of the insulation that they cross
//   material ... share            as stud and frameShare of a design
//   depth                         mm from the room side of the insulation, or null for all of it. Joists are often lower than
//                                 the insulation of a loft
// Heat: spread evenly through the insulation, as in the junctions, so that the plain part gets the U-value with its studs.
// Moisture: simulated in a section across one of them.
const STUD_SETTINGS = {
  material: 'stud.material',
  width: 'stud.width',
  spacing: 'stud.spacing',
  thickness: 'stud.thickness',
  share: 'frameShare',
};
const USUAL_SHARE = { wall: 0.15, roof: 0.1, floor: 0.1 };
const LEAST_DEPTH = 10, // mm
  LOFT_JOISTS = 100, // mm
  DEEP_INSULATION = 150; // mm in a loft, from which it usually covers the joists

function usualStudsFor(kind, layer, material = 'timber') {
  const { width, spacing } = STUD_MATERIALS[material][kind === 'wall' ? 'wall' : 'other'];
  return { layer, material, width, spacing, thickness: 1.6, share: USUAL_SHARE[kind], depth: null };
}
function cleanStuds(data) {
  const clean = {};
  for (const kind in USUAL_SHARE) {
    const own = data?.[kind];
    if (typeof own?.layer !== 'string' || !own.layer) continue;
    const material = cleanSetting(STUD_SETTINGS.material, own.material, 'timber'),
      usual = usualStudsFor(kind, own.layer.slice(0, 100), material);
    for (const [key, path] of Object.entries(STUD_SETTINGS)) usual[key] = cleanSetting(path, own[key], usual[key]);
    if (own.depth != null) usual.depth = toNumber(own.depth, null, LEAST_DEPTH, LAYER_LIMITS.d[1]);
    clean[kind] = usual;
  }
  return clean;
}
// Position of the layer that they cross: the thickest one of that name, or -1
const layerWithStuds = (layers, { layer }) =>
  layers.reduce((best, { name, d }, n) => (name === layer && (best < 0 || d > layers[best].d) ? n : best), -1);
function layersWithStuds(layer, { depth }) {
  const crossed = Math.min(depth ?? layer.d, layer.d),
    above = Math.round((layer.d - crossed) * 10) / 10;
  return above < 1 ? [{ ...layer, bridged: 1 }] : [{ ...layer, d: above }, { ...layer, d: crossed, bridged: 1 }]; // prettier-ignore
}
function setStuds(design, { material, width, spacing, thickness, share }) {
  design.stud = { material, width, spacing, thickness };
  design.frameShare = STUD_MATERIALS[material].steel ? 0 : share;
}
// λ of the insulation with the studs spread through it, or null
function spreadLambda({ design }, { d, k }) {
  const { plainU, unbridgedU } = HX.steady(engineInput(design, null)),
    R = d / 1000 / k - (1 / plainU - 1 / unbridgedU);
  return unbridgedU > plainU && R > 0 ? d / 1000 / R : null;
}
// The parts that have studs: [{ part, layer of the drawing, k with the studs }]
const partsWithStuds = () =>
  plainParts().flatMap(part => {
    const studs = panel.detail?.studs[part.kind],
      layer = studs && hasStuds(part.design) && part.drawn[layerWithStuds(part.drawn, studs)],
      k = layer && spreadLambda(part, layer);
    return k ? [{ part, layer, k }] : [];
  });
// Shapes for the heat flow. What belongs to a crossed layer gets the other λ, and so do pieces in line with it, such as those
// between two floors
function shapesWithStuds(shapes) {
  const changed = new Map();
  for (const { part, layer, k } of partsWithStuds()) {
    const axis = ['left', 'right'].includes(part.sides[0]) ? 1 : 0,
      extent = ({ points }) => {
        const values = pairs(points).map(point => point[axis]);
        return [Math.min(...values), Math.max(...values)];
      },
      spans = layer.shapes.map(n => extent(shapes[n]));
    shapes.forEach((shape, n) => {
      if (changed.has(n) || shape.name !== layer.name) return;
      const own = extent(shape);
      if (layer.shapes.includes(n) || spans.some(span => span.every((v, i) => Math.abs(v - own[i]) < 1))) changed.set(n, { ...shape, k }); // prettier-ignore
    });
  }
  return shapes.map((shape, n) => changed.get(n) ?? shape);
}
// Puts studs in a layer, or takes them out if its name is empty
function chooseStuds(detail, kind, layer) {
  if (!layer) return delete detail.studs[kind];
  const part = plainParts().find(p => p.kind === kind && layerWithStuds(p.drawn, { layer }) >= 0),
    depth = part?.drawn[layerWithStuds(part.drawn, { layer })].d,
    usual = usualStudsFor(kind, layer);
  if (part?.element === 'loft' && depth >= DEEP_INSULATION) usual.depth = LOFT_JOISTS;
  detail.studs[kind] = { ...usual, ...detail.studs[kind], layer, depth: usual.depth };
}
function changeStuds(detail, kind, key, value) {
  const studs = detail.studs[kind],
    part = plainParts().find(p => p.kind === kind && layerWithStuds(p.drawn, studs) >= 0),
    whole = part?.drawn[layerWithStuds(part.drawn, studs)].d;
  if (key === 'material') Object.assign(studs, usualStudsFor(kind, studs.layer, value), { depth: studs.depth });
  else if (key === 'depth') {
    const depth = toNumber(value, null, LEAST_DEPTH, LAYER_LIMITS.d[1]);
    studs.depth = depth === null || depth > whole - 1 ? null : depth;
  } else
    studs[key] = cleanSetting(STUD_SETTINGS[key], key === 'share' && value !== '' ? value / 100 : value, studs[key]);
}
