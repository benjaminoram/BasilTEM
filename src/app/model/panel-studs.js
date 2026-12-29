// ---------- studs and joists in the plain parts beside a detail ----------
// A section between two studs does not show them, so the user says in the panel which insulation or still air they cross. They are kept in
// detail.studs, a list with one entry for each object that has them:
//   { kind, shapes, layer, material, width, spacing, thickness, share, depth, cold }
//   kind                          'wall', 'roof' or 'floor'
//   shapes                        ids in basilcad of the shapes that they stand in, or of those beside a still airspace. null: every element of
//                                 this kind, as up to version 53, until the studs of one of them are changed
//   layer                         keys of the layers that they cross, from outside to the room, see studKeys(). They touch
//   material ... share            as stud and frameShare of a design
//   depth                         mm from the room side of these layers, or null for all of them. Joists are often lower than
//                                 the insulation of a loft
//   cold                          mm from the cold side of these layers to the studs, or null for as far as the depth leaves
// Heat: spread evenly through these layers, as in the junctions, so that the plain part gets the U-value with its studs.
// Moisture: simulated in a section across one of them.
const STUD_SETTINGS = {
  material: 'stud.material',
  width: 'stud.width',
  spacing: 'stud.spacing',
  thickness: 'stud.thickness',
  share: 'frameShare',
};
const USUAL_SHARE = { wall: 0.15, roof: 0.1, floor: 0.1 };
const LOFT_JOISTS = 100, // mm
  MAX_STUDS = 60, // objects that have them
  MAX_STUD_SHAPES = 200,
  MAX_LAYER_KEYS = 500,
  DEEP_INSULATION = 150; // mm in a loft, from which it usually covers the joists

function usualStudsFor(kind, layer, material = 'timber') {
  const { width, spacing } = STUD_MATERIALS[material][kind === 'wall' ? 'wall' : 'other'];
  return { layer, material, width, spacing, thickness: 1.6, share: USUAL_SHARE[kind], depth: null, cold: null };
}
function cleanStuds(data) {
  const clean = [],
    list = Array.isArray(data) ? data : Object.entries(data ?? {}).map(([kind, own]) => ({ ...own, kind, shapes: null })); // prettier-ignore
  for (const own of list.slice(0, MAX_STUDS)) {
    const kind = own?.kind,
      shapes = Array.isArray(own?.shapes) ? own.shapes.filter(id => ['number', 'string'].includes(typeof id)).slice(0, MAX_STUD_SHAPES) : null; // prettier-ignore
    if (!Object.hasOwn(USUAL_SHARE, kind) || typeof own.layer !== 'string' || !own.layer) continue;
    const material = cleanSetting(STUD_SETTINGS.material, own.material, 'timber'),
      usual = usualStudsFor(kind, own.layer.slice(0, MAX_LAYER_KEYS), material);
    for (const [key, path] of Object.entries(STUD_SETTINGS)) usual[key] = cleanSetting(path, own[key], usual[key]);
    if (own.depth != null) usual.depth = toNumber(own.depth, null, LEAST_DEPTH, LAYER_LIMITS.d[1]);
    if (own.cold != null) usual.cold = toNumber(own.cold, null, 0, LAYER_LIMITS.d[1]);
    clean.push({ kind, shapes, ...usual });
  }
  return clean;
}
// Tells the layers of an element apart: the name, with a number from the second one of that name on
const LAYER_SIGN = ' + ';
const studKeys = layers => layers.map(({ name }, n) => { const same = layers.slice(0, n).filter(l => l.name === name).length; return same ? `${name} #${same + 1}` : String(name); }); // prettier-ignore
// Studs can stand in insulation and in still air. An air space that is open to the outdoors is not one of them
const canHoldStuds = ({ name, k, cat, ventilated }) => !ventilated && (cat === 'Air' || (k > 0 && k < 0.1) || !!moistureMaterial({ name, k, cat }).ins); // prettier-ignore
// Everything that studs can cross in an element: [{ key, from, to }], single layers first and then those that touch
function studChoices(layers) {
  const keys = studKeys(layers),
    choices = [];
  for (let from = 0; from < layers.length; from++)
    for (let to = from; to < layers.length && canHoldStuds(layers[to]); to++) choices.push({ key: keys.slice(from, to + 1).join(LAYER_SIGN), from, to }); // prettier-ignore
  return choices.sort((a, b) => a.to - a.from - (b.to - b.from));
}
const chosenLayers = (layers, { layer }) => studChoices(layers).find(({ key }) => key === layer);
// ---------- which object they belong to ----------
// Each element of panel.layout is a plain wall, roof or floor at one side of the detail. Two of them are one object where the same
// shapes hold the studs, such as insulation that runs past a floor
const idsOf = ({ shapes }) => shapes.map(n => panel.shapeIds[n]);
// The layers whose shapes tell the object: the crossed ones, or the one beside a still airspace
function holdersOf(layers, { from, to }) {
  const solid = layers.slice(from, to + 1).filter(({ shapes }) => shapes.length);
  return solid.length ? solid : [layers[to + 1] ?? layers[from - 1]].filter(Boolean);
}
function standsIn({ kind, layers }, studs) {
  if (kind !== studs.kind) return false;
  if (!studs.shapes) return true;
  const isOwn = layer => idsOf(layer).some(id => studs.shapes.includes(id)),
    chosen = chosenLayers(layers, studs);
  return chosen ? holdersOf(layers, chosen).every(isOwn) : layers.some(isOwn);
}
// The studs of an element, or null. Those of the object itself count before those of every element
const studsOf = (element, detail = panel.detail) =>
  detail.studs.find(studs => studs.shapes && standsIn(element, studs)) ??
  detail.studs.find(studs => standsIn(element, studs)) ??
  null;
const layersKey = layers => JSON.stringify(layers.map(({ name, k, d }) => [name, k, Math.round(d * 10)]));
function isSameObject(a, b) {
  if (a.kind !== b.kind || layersKey(a.layers) !== layersKey(b.layers)) return false;
  const shares = (layer, other) => idsOf(layer).some(id => idsOf(other).includes(id));
  return studChoices(a.layers).every(choice => {
    const others = holdersOf(b.layers, choice);
    return holdersOf(a.layers, choice).every((layer, n) => shares(layer, others[n]));
  });
}
// The objects that can have studs of their own: lists of numbers of elements
function studObjects() {
  const { elements } = panel.layout,
    objects = [];
  elementsInOrder().forEach(n => {
    const same = objects.find(([first]) => isSameObject(elements[first], elements[n]));
    if (same) same.push(n);
    else objects.push([n]);
  });
  return objects;
}
const depthOfLayers = layers => layers.reduce((total, { d }) => total + d, 0);
// Where studs of { cold, depth } sit in layers of that whole depth
function placeOfStuds(whole, studs) {
  const room = studs.cold === null ? 0 : Math.min(studs.cold, whole - Math.min(LEAST_DEPTH, whole)),
    depth = Math.min(studs.depth ?? Infinity, whole - room);
  return { whole, cold: studs.cold === null ? whole - depth : room, depth };
}
// The part of each layer that is on the cold side of the studs, between them and on their room side, in mm
function partsAcrossStuds(layers, studs) {
  const chosen = chosenLayers(layers, studs),
    crossed = chosen ? layers.slice(chosen.from, chosen.to + 1) : [],
    parts = layersAcrossStuds(crossed, placeOfStuds(depthOfLayers(crossed), studs));
  return layers.map(({ d }, n) => parts[n - chosen?.from] ?? { above: d, crossed: 0, below: 0 });
}
function setStuds(design, { material, width, spacing, thickness, share }) {
  design.stud = { material, width, spacing, thickness };
  design.frameShare = STUD_MATERIALS[material].steel ? 0 : share;
}
// The parts that have studs: [{ part, layers: [{ layer of the drawing, k with the studs }] }]. All crossed layers change by the
// same share, so that the element has the U-value with its studs. In a narrow air space timber can lower it
const partsWithStuds = () =>
  plainParts().flatMap(part => {
    const { studs } = part,
      chosen = studs && hasStuds(part.design) && chosenLayers(part.drawn, studs);
    if (!chosen) return [];
    const crossed = part.drawn.slice(chosen.from, chosen.to + 1),
      { plainU, unbridgedU } = HX.steady(engineInput(part.design, null)),
      R = crossed.reduce((total, { d, k }) => total + d / 1000 / k, 0),
      share = 1 - (1 / plainU - 1 / unbridgedU) / R;
    return share > 0 ? [{ part, layers: crossed.map(layer => ({ layer, k: layer.k / share })) }] : [];
  });
// Shapes and closed gaps for the heat flow. What belongs to a crossed layer gets the other λ, and so do pieces in line with
// it, such as those between two floors
function heatWithStuds(shapes) {
  const changed = new Map(),
    stillAir = new Map(),
    // what belongs to an element has its own studs or none
    all = (panel.layout.elements ?? []).flatMap(({ layers }) => layers),
    [ownShapes, ownRegions] = ['shapes', 'regions'].map(key => new Set(all.flatMap(layer => layer[key])));
  for (const { part, layers } of partsWithStuds()) {
    const depthIn = ([x, y]) => x * part.out[0] + y * part.out[1],
      extentOf = values => [Math.min(...values), Math.max(...values)],
      ofShape = ({ points }) => extentOf(pairs(points).map(depthIn)),
      ofRegion = ({ rectangles, triangles }) => extentOf((rectangles ?? triangles).flatMap(pairs).map(depthIn)),
      isInLine = (own, spans) => spans.some(span => span.every((v, i) => Math.abs(v - own[i]) < 1)),
      { regions } = panel.layout;
    for (const { layer, k } of layers) {
      const spans = [...layer.shapes.map(n => ofShape(shapes[n])), ...layer.regions.map(n => ofRegion(regions[n]))];
      if (layer.cat !== 'Air')
        shapes.forEach((shape, n) => {
          if (changed.has(n) || shape.name !== layer.name) return;
          if (layer.shapes.includes(n) || (!ownShapes.has(n) && isInLine(ofShape(shape), spans)))
            changed.set(n, { ...shape, k });
        });
      else
        regions.forEach((region, n) => {
          if (region.kind !== 'gap' || stillAir.has(n)) return;
          if (layer.regions.includes(n) || (!ownRegions.has(n) && isInLine(ofRegion(region), spans)))
            stillAir.set(n, { at: region.at, k });
        });
    }
  }
  return { shapes: shapes.map((shape, n) => changed.get(n) ?? shape), stillAir: [...stillAir.values()] };
}
// The depth in mm of the layers that studs cross in an element, or null if they are not in the drawing now
function depthForStuds({ layers }, studs) {
  const chosen = chosenLayers(layers, studs);
  return chosen ? depthOfLayers(layers.slice(chosen.from, chosen.to + 1)) : null;
}
// Gives each element of a kind studs of its own, where all of them had the same
function separateStuds(detail, kind) {
  const isShared = studs => studs.kind === kind && !studs.shapes;
  for (const shared of detail.studs.filter(isShared))
    for (const element of panel.layout.elements) {
      const chosen = element.kind === kind && chosenLayers(element.layers, shared);
      if (chosen && !studsOf(element, detail)?.shapes)
        detail.studs.push({ ...shared, shapes: holdersOf(element.layers, chosen).flatMap(idsOf) });
    }
  detail.studs = detail.studs.filter(studs => !isShared(studs));
}
// Puts studs in a layer or several of the object that element n belongs to, or takes them out if the key is empty
function chooseStuds(detail, n, layer) {
  const element = panel.layout.elements[n],
    { kind, layers } = element;
  separateStuds(detail, kind);
  const before = studsOf(element, detail),
    others = detail.studs.filter(studs => studs !== before),
    chosen = chosenLayers(layers, { layer });
  detail.studs = others;
  if (!chosen) return;
  const usual = usualStudsFor(kind, layer),
    like = !before && others.find(studs => studs.kind === kind && studs.layer === layer); // another object: a start, not a link
  if (plainParts().find(part => part.elements.includes(n)).element === 'loft' && depthForStuds(element, usual) >= DEEP_INSULATION) usual.depth = LOFT_JOISTS; // prettier-ignore
  const { depth, cold } = like || usual;
  others.unshift({ ...usual, ...(before ?? like), kind, layer, depth, cold, shapes: holdersOf(layers, chosen).flatMap(idsOf) }); // prettier-ignore
}
function changeStuds(detail, n, key, value) {
  const element = panel.layout.elements[n];
  separateStuds(detail, element.kind);
  const studs = studsOf(element, detail);
  if (!studs) return;
  const whole = depthForStuds(element, studs) ?? Infinity;
  if (key === 'material')
    Object.assign(studs, usualStudsFor(element.kind, studs.layer, value), { depth: studs.depth, cold: studs.cold }); // prettier-ignore
  else if (key === 'cold') studs.cold = value === '' ? null : toNumber(value, studs.cold, 0, LAYER_LIMITS.d[1]);
  else if (key === 'depth') {
    const depth = toNumber(value, null, LEAST_DEPTH, LAYER_LIMITS.d[1]);
    studs.depth = depth === null || depth > whole - 1 ? null : depth;
    if (studs.cold !== null && depth !== null) studs.cold = Math.min(studs.cold, Math.max(0, whole - depth)); // moves out to make room
  } else
    studs[key] = cleanSetting(STUD_SETTINGS[key], key === 'share' && value !== '' ? value / 100 : value, studs[key]);
}
