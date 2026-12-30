// ---------- junctions drawn in basilcad ----------
// A junction can be taken to basilcad as a drawing (.json) and back. In it every piece of material is a closed shape whose
// type names the material (basilcad makes a tag of it), and only the part inside the frame counts. What comes back replaces the detail, while the
// build-ups beyond the frame stay as they are (engine/drawn.js).
//   junction.drawing   null, or { shapes: [{ name, k, cat, points }] } as the engine takes them
const DRAWING_FORMAT = 'basil-drawing',
  DRAWING_VERSION = 10, // basilcad's file format since its build 457
  NOTES_KEY = 'x-basiltem', // basilcad leaves keys that start with x- alone
  FORMER_NOTES_KEY = 'x-basilwet', // until version 43, when the app was called BasilWET. Drawings still have it
  MAX_SHAPES = 400,
  MAX_SHAPE_NUMBERS = 2000,
  MAX_DRAWN = 100000, // mm from the room corner
  LEVEL = 0.1, // mm by which an edge may be out of level
  CIRCLE_EDGES = 64;
// Library materials that the drawing offers as types besides its own
const DRAWN_MATERIALS = ['mw35', 'pir_f', 'xps', 'eps38', 'wf_int', 'sw', 'ply', 'osb', 'gyp', 'aac460', 'block_dense', 'conc', 'steel', 'steel_s']; // prettier-ignore

const notesOf = data => data?.[NOTES_KEY] ?? data?.[FORMER_NOTES_KEY];
const threeDigits = k => String(+k.toPrecision(3));
const typeNameOf = ({ name, k }) => (k > 0 ? `${name}, λ ${threeDigits(k)}` : name);
const fitsDrawing = context => !!HX.junctionShapes(junctionInput(context));

// ---------- to basilcad ----------
// The drawing of a junction. title: its name. colourOf(shape) and app come from the page, and so does its address, to
// which basilcad sends the drawing back
function drawingOf(context, { title, colourOf, app, address }) {
  const start = HX.junctionShapes(junctionInput(context)),
    shapes = context.junction.drawing?.shapes ?? start.shapes,
    { window, air } = start,
    [left, bottom, right, top] = window,
    offered = DRAWN_MATERIALS.map(id => MATERIALS[id]),
    types = new Map([...shapes, ...offered].map(m => [typeNameOf(m), m])),
    line = (from, to) => ({ kind: 'line', layer: 'Frame', start: from, end: to, colour: '#d0342c', weight: 1.4 }),
    note = (text, position, height = 16) => ({
      kind: 'text',
      layer: 'Notes',
      text,
      position,
      height,
      colour: '#333333',
    }),
    corners = [[left, bottom], [right, bottom], [right, top], [left, top]], // prettier-ignore
    advice = [
      title,
      'Move, copy or change the shapes inside the red frame. Later shapes cover earlier ones.',
      'The material of a shape is the TEM material in Properties, which also has Own material…',
      'Use level and upright edges only. Outside the frame the build-ups go on as they are.',
      'Then choose Send to BasilTEM, or File ▸ Save and open that file on its Junctions page.',
    ];
  const notes = { junction: context.junction.id, type: context.type, title, address, set: setForPanel(context) };
  return {
    format: DRAWING_FORMAT,
    version: DRAWING_VERSION,
    generator: app,
    units: 'mm',
    layers: [
      { name: 'Materials', colour: '#222222', visible: 1, locked: 0 },
      { name: 'Frame', colour: '#d0342c', visible: 1, locked: 1 },
      { name: 'Notes', colour: '#333333', visible: 1, locked: 1 },
    ],
    types: [...types].map(([name, m]) => ({
      name,
      visible: 1,
      locked: 0,
      appearance: { colour: '#222222', weight: 1, fill: colourOf(m), fillMode: 'solid' },
      [NOTES_KEY]: { label: name, name: m.name, k: m.k > 0 ? m.k : null, cat: m.cat },
    })),
    objects: [
      ...shapes.map(shape => ({
        kind: 'poly',
        layer: 'Materials',
        type: typeNameOf(shape),
        closed: 1,
        points: pairs(shape.points),
        colour: '#222222',
        weight: 1,
        lineStyleFrom: 'type',
        fillFrom: 'type',
      })),
      ...corners.map((corner, n) => line(corner, corners[(n + 1) % 4])),
      ...air.map(({ air: isRoom, at: [x, y] }) => note(isRoom ? 'Room' : 'Outdoors', [x - 30, y - 8])),
      ...advice.map((text, n) => note(text, [left, bottom - 40 - n * 28], n ? 16 : 20)),
    ].map((object, n) => ({ id: n + 1, ...object })),
    currentLayer: 'Materials',
    sheets: [],
    [NOTES_KEY]: notes,
    [FORMER_NOTES_KEY]: notes, // basilcad before its build 579 looks for this one
  };
}
// What the live panel in basilcad needs to calculate the junction without this page: the build-ups that meet, and the
// one in use, whose place and room the presets take
function setForPanel({ junction, wallRef, otherRef }) {
  const { buildUps, current } = state.set,
    used = buildUps.filter((b, n) => n === current || [wallRef, otherRef].includes('set:' + b.design.id));
  return {
    current: used.indexOf(buildUps[current]),
    buildUps: used.map(({ design }) => ({ design })),
    junctions: [{ ...junction, name: junctionName(junction), wall: wallRef, other: otherRef, drawing: null }],
  };
}
const pairs = numbers => Array.from({ length: numbers.length / 2 }, (_, n) => [numbers[2 * n], numbers[2 * n + 1]]);

// ---------- from basilcad ----------
const isPair = p => Array.isArray(p) && p.length >= 2 && p.slice(0, 2).every(v => Number.isFinite(v) && Math.abs(v) <= MAX_DRAWN); // prettier-ignore
// Corners of a closed object, or null for one that is no area
function cornersOf({ kind, start, end, points, closed, centre, radius }) {
  if (kind === 'circle') {
    if (!isPair(centre) || !(radius > 0 && radius <= MAX_DRAWN)) return null;
    // as wide as the circle on average, so that it holds the same area
    const turn = (2 * Math.PI) / CIRCLE_EDGES,
      own = radius * Math.sqrt(turn / Math.sin(turn));
    return Array.from({ length: CIRCLE_EDGES }, (_, n) => [centre[0] + own * Math.cos(n * turn), centre[1] + own * Math.sin(n * turn)]); // prettier-ignore
  }
  if (kind === 'rect') {
    if (!isPair(start) || !isPair(end)) return null;
    const [[a, b], [c, d]] = [start, end];
    return [[a, b], [c, b], [c, d], [a, d]]; // prettier-ignore
  }
  if (kind !== 'poly' || !Array.isArray(points)) return null;
  const list = typeof points[0] === 'number' ? pairs(points.slice(0, points.length - (points.length % 2))) : points,
    [first, last] = [list[0], list.at(-1)];
  if (list.length < 3 || !list.every(isPair)) return null;
  const meets = Math.abs(first[0] - last[0]) < LEVEL && Math.abs(first[1] - last[1]) < LEVEL;
  return closed || meets ? list.map(([x, y]) => [x, y]) : null;
}
// Whether an outline has a curve: three edges in a row that turn a little each time
const CURVE_TURN = 0.4; // radians
function isCurved(corners) {
  const turns = corners.map(([x, y], n) => {
    const [a, b] = [corners.at(n - 1), corners[(n + 1) % corners.length]],
      turn = Math.atan2(b[1] - y, b[0] - x) - Math.atan2(y - a[1], x - a[0]);
    return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  });
  return turns.some((_, n) => [0, 1, 2].every(k => { const turn = turns[(n + k) % turns.length]; return turn > 1e-4 && turn < CURVE_TURN; })); // prettier-ignore
}
// Points of a line or an open polyline, or null
function openLineOf({ kind, start, end, points }) {
  if (kind === 'line') return isPair(start) && isPair(end) ? [start, end] : null;
  if (kind !== 'poly' || !Array.isArray(points)) return null;
  const list = typeof points[0] === 'number' ? pairs(points.slice(0, points.length - (points.length % 2))) : points;
  return list.length > 1 && list.length <= MAX_SHAPE_NUMBERS && list.every(isPair) ? list : null;
}
// The outline with exact right angles, or null if it has a sloping or curved edge. A hole can be joined to the outside by
// a line that runs there and back, which may slope
function squaredOf(corners) {
  const edges = corners.map((a, n) => [a, corners[(n + 1) % corners.length]]),
    near = (a, b) => Math.abs(a[0] - b[0]) < LEVEL && Math.abs(a[1] - b[1]) < LEVEL,
    isSquare = ([a, b]) => Math.abs(a[0] - b[0]) < LEVEL || Math.abs(a[1] - b[1]) < LEVEL;
  for (const edge of edges)
    if (!isSquare(edge) && !edges.some(([a, b]) => near(a, edge[1]) && near(b, edge[0]))) return null;
  const points = corners.map(p => [...p]);
  points.forEach((p, n) => {
    const next = points[(n + 1) % points.length];
    for (const axis of [0, 1]) if (Math.abs(next[axis] - p[axis]) < LEVEL) next[axis] = p[axis];
  });
  // the first corner was set before the last was known
  for (const axis of [0, 1])
    for (let n = points.length - 1; n > 0 && Math.abs(points[n][axis] - points[0][axis]) < LEVEL; n--) points[n][axis] = points[0][axis]; // prettier-ignore
  return points;
}
const LAMBDA_IN_NAME = /^(.*?)[,;]?\s*(?:λ|lambda|k)\s*=?\s*(\d*[.,]?\d+)\s*(?:W\/mK)?$/i;
// The material that a type stands for, or null
function materialOfType(name, type) {
  const own = notesOf(type);
  if (own && own.label === name) {
    const k = own.k == null ? null : Number(own.k);
    if (k === null || (k > 0 && k < 1000)) return cleanDrawnMaterial({ name: own.name, k, cat: own.cat });
  }
  const plain = name.trim().toLowerCase(),
    known = Object.values(MATERIALS).find(m => !m.mem && m.k > 0 && m.name.toLowerCase() === plain);
  if (known) return cleanDrawnMaterial(known);
  const [, words, number] = LAMBDA_IN_NAME.exec(name) ?? [],
    k = Number(number?.replace(',', '.'));
  if (!(k >= 0.001 && k < 1000)) return null;
  const like = Object.values(MATERIALS).find(m => m.name.toLowerCase() === words.trim().toLowerCase());
  return cleanDrawnMaterial({ name: words.trim() || 'Own material', k, cat: like?.cat ?? (k < 0.07 ? 'Insulation' : 'Boards') }); // prettier-ignore
}
const DRAWN_GROUPS = ['Frame', 'Pane'];
const cleanDrawnMaterial = ({ name, k, cat }) => ({
  name: String(name ?? '').trim().slice(0, 100) || 'Material', // prettier-ignore
  k: k == null ? null : Number(k),
  cat: DRAWN_GROUPS.includes(cat) || Object.hasOwn(MATERIAL_GROUPS, String(cat)) ? cat : 'Boards',
});
const MATERIAL_GROUPS = Object.fromEntries([...Object.values(MATERIALS).map(m => m.cat), 'Air', 'Ground'].map(cat => [cat, true])); // prettier-ignore

// The material tag of an element in basilcad as the type that stands for it, or null. The live panel gets such types from basilcad itself, a saved file has the tags
function typeOfTag({ tags }) {
  const own = tags?.material;
  if (!own || typeof own !== 'object' || typeof own.name !== 'string' || !own.name.trim()) return null;
  const { name, cat } = own,
    k = own.k > 0 ? Number(own.k) : null,
    label = typeNameOf({ name, k }).slice(0, 120);
  return { name: label, ...(cat && { [NOTES_KEY]: { label, name, k, cat } }) };
}
// Everything in a file of basilcad that could be a material: { shapes: [{ id, typeName, material, points }], sloping: [{ id, typeName,
// material, points, isCurved }] those with an edge that is neither level nor upright, lines: [{ id, typeName, points: [[x, y]] }] open ones with a type, walls }. Throws a message for the user if it is no drawing
function readShapes(data) {
  if (data?.format !== DRAWING_FORMAT || !Array.isArray(data.objects))
    throw new Error('This is not a drawing saved by basilcad. In basilcad choose File ▸ Save, or Save a copy (.json).');
  if (!(data.version >= DRAWING_VERSION)) throw new Error('This drawing was saved by an older basilcad. Open it there and save it again.'); // prettier-ignore
  const listOf = key => (Array.isArray(data[key]) ? data[key].filter(item => item && typeof item === 'object') : []),
    types = new Map(listOf('types').map(t => [t.id ?? t.name, t])),
    hidden = new Set(listOf('layers').filter(l => !l.visible).map(l => l.id ?? l.name)), // prettier-ignore
    shapes = [],
    lines = [],
    sloping = [];
  let walls = 0;
  for (const object of listOf('objects')) {
    if (hidden.has(object.layerId ?? object.layer) || object.callout || object.markerHost) continue;
    if (object.wall && object.kind === 'line') walls++;
    const type =
        typeOfTag(object) ??
        types.get(object.typeId ?? object.type) ??
        [...types.values()].find(t => t.name === object.type),
      typeName = String(type?.name ?? object.type ?? '').slice(0, 120);
    const corners = cornersOf(object);
    if (!corners) {
      const points = object.wall ? null : openLineOf(object);
      if (points && typeName) lines.push({ id: object.id, typeName, points });
      continue;
    }
    const squared = squaredOf(corners),
      points = (squared ?? corners).flat();
    if (points.length > MAX_SHAPE_NUMBERS) throw new Error('A shape in the drawing has too many corners.');
    const shape = { id: object.id, typeName, material: materialOfType(typeName, type), points };
    if (squared) shapes.push(shape);
    else sloping.push({ ...shape, isCurved: isCurved(corners) });
  }
  return { shapes, sloping, lines, walls };
}
function refuseSloping(sloping) {
  if (!sloping.length) return;
  const names = [...new Set(sloping.map(s => s.typeName).filter(Boolean))].slice(0, 3).join(', ');
  throw new Error(`${sloping.length === 1 ? 'One shape has' : sloping.length + ' shapes have'} sloping or curved edges${names && ` (${names})`}. A junction from BasilTEM can only have level and upright edges.`); // prettier-ignore
}
function refuseTooMany(shapes) {
  if (shapes.length > MAX_SHAPES) throw new Error(`The drawing has ${shapes.length} shapes. At most ${MAX_SHAPES} can be calculated.`); // prettier-ignore
}
// Reads a drawing for a junction: { junction, type, shapes, unknown: [type name], walls }. Throws a message for the user
function readDrawing(data) {
  const { shapes, sloping, walls } = readShapes(data);
  refuseSloping(sloping);
  if (!shapes.length) throw new Error(walls ? 'The drawing has walls but no closed shapes. In basilcad, convert the walls to polygons first.' : 'The drawing has no closed shapes.'); // prettier-ignore
  refuseTooMany(shapes);
  const notes = notesOf(data);
  return {
    junction: String(notes?.junction ?? ''),
    type: String(notes?.type ?? ''),
    shapes,
    unknown: [...new Set(shapes.filter(s => !s.material).map(s => s.typeName))],
    walls,
  };
}
// The junction of the set that a drawing belongs to. The one on the page if the drawing says nothing else.
// sent: the drawing came by itself, so no junction was chosen for it
function junctionForDrawing({ junction: id, type }, { sent } = {}) {
  const list = junctionsOf(state.set),
    own = list.findIndex(j => j.id === id && j.type === type);
  if (own >= 0) return own;
  if (sent) throw new Error('The junction of this drawing is not in the set that is open here. Open the set it came from, or copy the drawing in basilcad and paste it at a junction.'); // prettier-ignore
  const shown = list.indexOf(currentJunction());
  if (type && Object.hasOwn(JUNCTION_TYPES, type) && list[shown].type !== type)
    throw new Error(`This drawing is of another kind of junction: ${lowerFirst(JUNCTION_TYPES[type].name)}. Open that junction and import the drawing there.`); // prettier-ignore
  return shown;
}
// Puts a drawing that was read in place of the detail. choices: id of the material for each unknown type name.
// Throws a message for the user, and changes nothing then
function putDrawing({ shapes, ...reading }, choices = {}) {
  const index = junctionForDrawing(reading),
    junction = junctionsOf(state.set)[index],
    drawing = {
      shapes: shapes.map(({ typeName, material, points }) => ({
        ...(material ?? cleanDrawnMaterial(MATERIALS[choices[typeName]])),
        points,
      })),
    };
  HX.checkJunctionDrawing(junctionInput(junctionContext({ ...junction, drawing })));
  state.junction = index;
  changeJunctions(list => (list[index].drawing = drawing));
}
function cleanDrawing(data) {
  if (!Array.isArray(data?.shapes)) return null;
  const shapes = data.shapes.slice(0, MAX_SHAPES).flatMap(shape => {
    const points = shape?.points,
      k = shape?.k == null ? null : Number(shape.k);
    if (!Array.isArray(points) || points.length < 6 || points.length % 2 || points.length > MAX_SHAPE_NUMBERS)
      return [];
    if (!points.every(v => Number.isFinite(v) && Math.abs(v) <= MAX_DRAWN) || !(k === null || (k > 0 && k < 1000))) return []; // prettier-ignore
    return [{ ...cleanDrawnMaterial({ ...shape, k }), points: [...points] }];
  });
  return shapes.length ? { shapes } : null;
}
