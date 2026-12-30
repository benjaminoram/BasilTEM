// ---------- moisture in the plain parts beside a detail ----------
// The moisture simulation is one-dimensional, so it cannot follow the detail itself. It can follow the plain wall, roof or
// floor that goes on beyond the drawing, and mould on the coldest surface of the detail, whose temperature factor is known.
//   part   { sides, kind, design, layers, drawn, origins, name, elements, spots, studs }
//            elements  numbers of the elements of the drawing that it stands for, and spots where they are, see spotsOf()
//            studs     of these elements, see panel-studs.js, or null
//            sheets    membranes that are drawn as lines, see panel-lines.js
//            origins   for each layer of the design the number of the drawn one, or null
//            kind      'wall', 'roof' or 'floor', from the drawing, or 'design' for a build-up that came with a junction
//            start     number of the first drawn layer that is simulated, void: see panel-voids.js
//            layers    of the drawing, outside to room: { id, name, d, like, key, crossed }. crossed: by studs. like: name of the material whose moisture
//                      values are used, if it is another one. key: of the joint on its outer side, in detail.membranes
// What the user adds is kept with the detail:
//   roof        'flat' or 'loft': what lies above a ceiling. null follows the outermost layer
//   membranes   { key of a joint: id }, because sheets are too thin to be drawn
const ROOF_KINDS = ['flat', 'loft'];
const ELEMENT_OF_KIND = { wall: 'wall', floor: 'susp', flat: 'flat', loft: 'loft', pitch: 'pitch' };
const LEAST_PITCH = 10, // degrees, a roof that is less steep counts as flat
  LEAST_WALL = 61; // and what is less steep than this gets the rain of a roof
// Layers above the ceiling of a cold loft, and the sheet on a flat roof that is drawn without one
const LOFT_ABOVE = [
  { id: 'tile_k', d: 15 },
  { id: 'air', d: 25, airChanges: 50 },
  { id: 'brm', d: 0 },
  { id: 'air', d: 1000, airChanges: 3 },
];
// Above a pitched roof that is drawn without a waterproof layer
const PITCH_ABOVE = [
  { id: 'tile_k', d: 15 },
  { id: 'air', d: 25, airChanges: 50 },
  { id: 'brm', d: 0 },
];
const ROOF_SHEET = { id: 'epdm', d: 1.5 };
const WATERPROOF = ['Roofing and cladding', 'Metal and glass'];
// Air changes an hour behind a skin: masonry with weep holes, or open cladding
const BEHIND_MASONRY = 10,
  BEHIND_CLADDING = 50;
const MASONRY = ['Masonry', 'Stone', 'Concrete'];

const SAME_LAMBDA = 1.3; // ratio up to which two materials can be of one kind
const SHAPING = ['Insulation', 'Masonry', 'Stone', 'Concrete', 'Plaster and render', 'Boards', 'Timber'];
const BEST_CONDUCTING = 5; // W/mK, above it only metals
// The material of the library whose moisture values fit a drawn material best. Only its λ is known if it is not in the library
function moistureMaterial({ name, k, cat }) {
  const all = Object.values(MATERIALS).filter(m => !m.mem && !m.air),
    same = all.find(m => m.name === name);
  if (same) return same;
  const distance = m => Math.abs(Math.log(m.k / k)),
    isClose = m => distance(m) <= Math.log(SAME_LAMBDA),
    nearest = list => list.reduce((a, m) => (distance(m) < distance(a) ? m : a)),
    named = MATERIALS[materialOfWords(name)];
  if (named && isClose(named)) return named;
  const group = all.filter(m => m.cat === cat);
  if (group.some(isClose)) return nearest(group);
  return nearest(all.filter(m => (k > BEST_CONDUCTING ? m.cat === 'Metal and glass' : SHAPING.includes(m.cat))));
}

// A design with the layers of an element of the drawing
function designOfElement({ kind, tilt, place, layers: drawn, sheets = {}, studs, void: space }, detail) {
  const design = detailDesign(detail),
    layers = [],
    put = [],
    origins = [], // number of the drawn layer that each of put comes from
    // the room surface has a key of its own
    keyAt = n => (n > 0 ? [kind, drawn[n - 1].name ?? 'cavity', n < drawn.length ? (drawn[n].name ?? 'cavity') : 'room'].join('|') : null), // prettier-ignore
    sheet = (id, key) => ({ id, d: 0, ...(detail.sealed.includes(key) && SEALABLE.includes(id) ? { sealed: 1 } : {}) }),
    crossed = studs ? partsAcrossStuds(drawn, studs) : [],
    below = airOfVoid({ void: space }, detail),
    start = below?.air === 'vented' ? space.at + 1 : 0; // the first drawn layer that is simulated
  drawn.forEach(({ name, k, cat, d, ventilated }, n) => {
    const thickness = Math.round(d * 10) / 10,
      outer = drawn[n - 1],
      key = keyAt(n),
      membrane = sheets[n]?.id ?? detail.membranes[key],
      layer = { id: 'air', d: thickness },
      shown = { name: ventilated ? 'Ventilated cavity' : name, d: thickness, like: null, key };
    if (n === space?.at) {
      shown.name = 'Void';
      if (VOID_AIRS[below.air].airChanges) layer.airChanges = VOID_AIRS[below.air].airChanges;
    } else if (ventilated) layer.airChanges = MASONRY.includes(outer?.cat) ? BEHIND_MASONRY : BEHIND_CLADDING;
    else if (cat !== 'Air') {
      const like = moistureMaterial({ name, k, cat });
      layer.id = like.id;
      if (like.k !== k) {
        layer.id = 'u_' + (n + 1);
        design.materials[layer.id] = { ...like, id: layer.id, name, k, ins: k < 0.1 ? 1 : 0 };
      }
      if (like.name !== name) shown.like = like.name;
    }
    if (n < start) return layers.push({ ...shown, id: layer.id, crossed: null });
    if (membrane) put.push(sheet(membrane, key));
    put.push(...(studs ? splitByStuds(layer, crossed[n]) : [layer]));
    while (origins.length < put.length) origins.push(n);
    layers.push({ ...shown, id: layer.id, crossed: crossed[n]?.crossed >= LEAST_REST ? crossed[n] : null });
  });
  if (sheets[drawn.length]) {
    put.push(sheet(sheets[drawn.length].id, keyAt(drawn.length)));
    origins.push(drawn.length);
  }
  const outermost = material(put.find(l => l.d > 0).id, design),
    element =
      kind !== 'roof' ? kind : tilt >= LEAST_PITCH ? 'pitch' : (detail.roof ?? (outermost.ins ? 'loft' : 'flat')),
    needsSheet = ['flat', 'pitch'].includes(element) && !put.some(l => WATERPROOF.includes(material(l.id, design).cat));
  const above = element === 'loft' ? clone(LOFT_ABOVE) : !needsSheet ? [] : element === 'pitch' ? clone(PITCH_ABOVE) : [{ ...ROOF_SHEET }]; // prettier-ignore
  design.layers = [...above, ...put];
  changeSetting(design, 'element', space && !start ? 'floor' : ELEMENT_OF_KIND[element]);
  if (element === 'pitch' || (element === 'wall' && tilt < 90 && place?.out[1] > 0))
    // prettier-ignore
    design.conditions.tilt = element === 'wall' ? Math.max(tilt, LEAST_WALL) : tilt;
  if (put.some(l => l.bridged)) setStuds(design, studs);
  return {
    design,
    layers,
    roomKey: keyAt(drawn.length),
    element,
    needsSheet,
    start,
    void: below,
    origins: [...above.map(() => null), ...origins],
  };
}
// The numbers of the elements of the drawing, side by side, and on each side from the left or from the top
const isBeside = side => side === 'left' || side === 'right';
function elementsInOrder() {
  const elements = panel.layout?.elements ?? [],
    sides = elements.map(({ side }) => side),
    placeOf = ({ side, place }) =>
      (place.path?.[0][isBeside(side) ? 1 : 0] ?? place.surface) * (isBeside(side) ? -1 : 1);
  return [...elements.keys()].sort((a, b) => sides.indexOf(sides[a]) - sides.indexOf(sides[b]) || placeOf(elements[a]) - placeOf(elements[b])); // prettier-ignore
}
// Where elements are: [{ side, n, of }], the number n among those of its kind on that side
function spotsOf(numbers) {
  const { elements } = panel.layout;
  return numbers.map(number => {
    const { side, kind } = elements[number],
      same = elementsInOrder().filter(n => elements[n].side === side && elements[n].kind === kind);
    return { side, n: same.indexOf(number) + 1, of: same.length };
  });
}
// The parts that can be checked: those between a room and the outdoor air
const plainParts = () => allParts().filter(({ between }) => !between);
// These and the floors and walls between two rooms, which matter only for their joists. Those with the same layers and studs count once
function allParts() {
  const { junction, detail, layout, result } = panel,
    parts = [];
  if (junction) {
    const { wallDesign, otherDesign } = junction;
    for (const design of [wallDesign, otherDesign]) if (design) parts.push({ kind: 'design', sides: [], design: clone(design), layers: [], name: fullTitle(design) }); // prettier-ignore
  } else
    for (const n of elementsInOrder()) {
      const element = layout.elements[n],
        { side, kind, tilt, layers, sheets, place, between, void: space } = element,
        studs = studsOf(element),
        studsKey = own => JSON.stringify({ ...own, shapes: null });
      const membranes = own => Object.entries(own).map(([n, { id }]) => [n, id]),
        makeUp = (list, own) =>
          JSON.stringify([membranes(own), ...list.map(({ name, k, cat, d }) => [name, k, cat, Math.round(d * 10)])]),
        alike = parts.find(
          p =>
            p.kind === kind &&
            p.tilt === tilt &&
            p.between === between &&
            p.void?.isAssumed === airOfVoid(element, detail)?.isAssumed &&
            makeUp(p.drawn, p.sheets) === makeUp(layers, sheets) &&
            studsKey(p.studs) === studsKey(studs),
        );
      if (alike) {
        alike.sides.push(side);
        alike.elements.push(n);
        alike.sheets = Object.fromEntries(Object.entries(sheets).map(([n, { id, ids }]) => [n, { id, ids: [...new Set([...alike.sheets[n].ids, ...ids])] }])); // prettier-ignore
        alike.drawn = alike.drawn.map((layer, n) => ({ ...layer, shapes: [...new Set([...layer.shapes, ...layers[n].shapes])], regions: [...new Set([...layer.regions, ...layers[n].regions])] })); // prettier-ignore
      } else
        parts.push({
          ...designOfElement({ kind, tilt, layers, sheets, place, studs, void: space }, detail),
          kind,
          tilt,
          between, // 'room' or 'outdoors' on both sides
          out: place.out ?? (place.across ? [0, 1] : [1, 0]),
          sides: [side],
          elements: [n],
          studs,
          drawn: layers,
          sheets,
        });
    }
  for (const part of parts) part.spots = part.elements ? spotsOf(part.elements) : [];
  for (const { design } of parts) {
    design.id = 'panel';
    // as “Use as weak spot” on the Junctions page does
    if (result) design.conditions.weakSpot = clamp(Math.floor(result.factor * 100) / 100, 0.01, 1);
  }
  return parts;
}
// Tells one part from the others, also after its layers have changed
const partKey = ({ kind, spots, name }) => [kind, name, ...spots.map(({ side, n }) => (isWholeSide(spots, side) ? side : side + n))].join('|'); // prettier-ignore
const isWholeSide = (spots, side) => {
  const own = spots.filter(spot => spot.side === side);
  return own.length === own[0].of;
};
const moistureKey = parts => JSON.stringify(parts.map(({ design }) => design));
