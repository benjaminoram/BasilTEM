// ---------- the live panel in basilcad ----------
// basilcad shows this app in one of its palettes, at #panel, and sends it the open drawing after each edit. A drawing that
// came from a junction here brings the build-ups with it (setForPanel in drawings.js). Any other is a detail of its own: what
// the user says about it here is kept in the drawing by basilcad, as plain data:
//   { plan, cuts, airs, openings, materials, roof, voidAir, membranes, studs, spaces, and the PANEL_CONDITIONS }
//   voidAir            how the void between a floor and the soil is ventilated, see panel-voids.js
//   plan, cuts, airs   see engine/details.js
//   openings           false: its airs were named before openings were closed, see engine/openings.js
//   materials          material chosen for a type whose name says none for certain, { type name: id }
//   sealed             keys of the joints whose membrane is airtight
//   roof, membranes    for the moisture check, see panel-moisture.js
//   studs              what crosses the insulation, see panel-studs.js
//   spaces             ids of shapes that are part of a floor, roof or wall, see panel-spaces.js
// Nothing is stored in this browser.
const MAX_AIRS = 60,
  MAX_CHOSEN_TYPES = 200,
  MAX_CHOSEN_MEMBRANES = 60;
const PANEL_WALL = 'w_new_full'; // any wall, for the climate of the room
// What is kept of the conditions of a design. Only the first two count for the heat flow
const PANEL_CONDITIONS = ['climate', 'room', 'directions', 'orientation', 'exposure', 'airtightness', 'drivingRain', 'coating', 'moistureLoads']; // prettier-ignore
// Shapes that hold no heat of their own
const LEFT_OUT = {
  frame: { name: 'Window or door frame, left out of the calculation', k: null, cat: 'Frame' },
  glass: { name: 'Glass, left out of the calculation', k: null, cat: 'Pane' },
};
// Choices for a type that leave its shapes out, so that what is behind them counts, or the air between the others
const NO_MATERIAL = { cavity: 'Air or cavity', none: 'Not part of the section, left out' };
const materialForShape = id => (Object.hasOwn(LEFT_OUT, id) ? LEFT_OUT[id] : Object.hasOwn(MATERIALS, id) && MATERIALS[id].k > 0 ? cleanDrawnMaterial(MATERIALS[id]) : null); // prettier-ignore

const panel = {
  id: null, // of the drawing in basilcad
  detail: null, // what the user said about it, or null for a junction
  junction: null, // context of the junction, or null for a detail
  selected: [], // ids of the closed shapes that are selected in basilcad
  selectedLines: [], // and of the open lines
  lines: [], // [{ id, typeName, membrane, points }] of the lines that stand for a membrane, see panel-lines.js
  input: null, // for the engine, or null if there is nothing to calculate
  layout: null, // of a detail, see detailLayout() in the engine
  shapes: [], // of a detail
  shapeIds: [], // of these shapes in basilcad
  spaces: [], // [{ id, elements, problem }] for detail.spaces, see layout.spaces in the engine
  pieces: [], // [{ id, typeName, material, points, choice, isOwn }] of the closed shapes. isOwn: the type itself says the material, else choice does
  matched: [], // [{ typeName, count, id, usual }], types whose material was chosen (id) or found by their name (usual)
  leftOut: [], // [{ typeName, count }], shapes of a detail that have no material
  message: null, // { title, text }: why there is no result
  result: null,
  calculatedKey: '', // what the result belongs to, or '' if it is out of date
  first: null, // { psi, factor } that the result is compared with
  moisture: null, // the last moisture check, see checkMoisture() in the controller
  view: 'temperature', // or 'materials'
  tab: 'build', // of PANEL_TABS
  isNew: false, // no tab was chosen yet for this drawing
  // what is being chosen on the Build-up tab, or null:
  //   { kind: 'material', typeName, ids, all, query }   ids: the shapes it started from. all: for all shapes of the type
  //   { kind: 'membrane', key, between }   { kind: 'line', ids }: a membrane for these lines   { kind: 'studs', elements }: of the part it started from   { kind: 'space', ids }: joists in these shapes   { kind: 'joint' }: where to add a membrane
  picking: null,
  part: null, // partKey() of the part on the Moisture tab, or null for the worst
  caseShown: null, // id of its condition, or null for the worst
  month: null, // 0 to 11, the one graph that is shown larger
  fixes: null, // see testPanelFixes() in the controller
};

function cleanDetail(data) {
  const own = data && typeof data === 'object' ? data : {},
    { cuts, airs, materials, roof, membranes, sealed, studs, spaces, voidAir } = own,
    design = newDesign(PANEL_WALL),
    conditionOf = key => cleanSetting('conditions.' + key, own[key], design.conditions[key]);
  const named = (Array.isArray(airs) ? airs : [])
    .filter(air => isPair(air?.at) && ['room', 'outdoors', 'gap'].includes(air.kind))
    .slice(0, MAX_AIRS)
    .map(({ at: [x, y], kind }) => ({ at: [x, y], kind }));
  return {
    plan: !!own.plan,
    cuts: Object.fromEntries(['left', 'right', 'top', 'bottom'].filter(side => typeof cuts?.[side] === 'boolean').map(side => [side, cuts[side]])), // prettier-ignore
    airs: named,
    openings: own.openings === true || !named.length,
    ...Object.fromEntries(PANEL_CONDITIONS.map(key => [key, conditionOf(key)])),
    materials: Object.fromEntries(Object.entries(materials ?? {}).filter(([, id]) => materialForShape(id) || Object.hasOwn(NO_MATERIAL, id)).slice(0, MAX_CHOSEN_TYPES)), // prettier-ignore
    roof: ROOF_KINDS.includes(roof) ? roof : null,
    voidAir: Object.hasOwn(VOID_AIRS, voidAir ?? '') ? voidAir : null,
    membranes: Object.fromEntries(Object.entries(membranes ?? {}).filter(([, id]) => Object.hasOwn(MATERIALS, id) && MATERIALS[id].mem).slice(0, MAX_CHOSEN_MEMBRANES)), // prettier-ignore
    sealed: (Array.isArray(sealed) ? sealed : []).filter(key => typeof key === 'string' && key.length <= MAX_LAYER_KEYS).slice(0, MAX_CHOSEN_MEMBRANES), // prettier-ignore
    studs: cleanStuds(studs),
    spaces: cleanSpaces(spaces),
  };
}
// The design that stands for the conditions of a detail
function detailDesign(detail) {
  const design = newDesign(PANEL_WALL);
  for (const key of PANEL_CONDITIONS) if (detail[key] != null) changeSetting(design, 'conditions.' + key, detail[key]);
  return design;
}
function detailInput({ plan, cuts, airs, openings, ...place }, shapes, spaces = []) {
  const { wall, highIndoor } = climateInput(detailDesign(place));
  return { shapes, plan, cuts, airs, openings, spaces, wall, highIndoor };
}

// Takes a drawing in. Afterwards panel.input is ready, or panel.message says what is missing
function readForPanel(drawing) {
  Object.assign(panel, {
    input: null,
    layout: null,
    shapes: [],
    shapeIds: [],
    pieces: [],
    spaces: [],
    lines: [],
    leftOut: [],
    matched: [],
    message: null,
  });
  try {
    if (panel.junction) readJunctionForPanel(drawing);
    else readDetailForPanel(drawing);
  } catch (error) {
    panel.message = { title: 'This drawing cannot be calculated yet', text: error.message };
  }
}
// The choice for a type: { typeName, id, usual }. id is what counts, usual what its name says
function choiceFor(typeName) {
  const chosen = panel.detail?.materials ?? {},
    usual = materialOfWords(typeName);
  return { typeName, id: Object.hasOwn(chosen, typeName) ? chosen[typeName] : usual, usual };
}
// Sets panel.pieces, panel.matched and panel.leftOut, and returns the function that gives the material of a shape, or null
function matchMaterials(shapes) {
  const types = groupBy(shapes.filter(s => !s.material), s => s.typeName).map(([typeName, list]) => ({ ...choiceFor(typeName), count: list.length })), // prettier-ignore
    choices = new Map(types.map(type => [type.typeName, type.id]));
  panel.matched = types.filter(({ id }) => id);
  panel.leftOut = types.filter(({ id }) => !id).map(({ typeName, count }) => ({ typeName, count }));
  const materialOf = ({ typeName, material }) => material ?? materialForShape(choices.get(typeName));
  panel.pieces = shapes.map(shape => ({ id: shape.id, typeName: shape.typeName, material: materialOf(shape), points: shape.points, choice: choices.get(shape.typeName) ?? null, isOwn: !!shape.material })); // prettier-ignore
  return materialOf;
}
function readJunctionForPanel(drawing) {
  const { shapes: all } = readDrawing(drawing),
    materialOf = matchMaterials(all),
    unknown = panel.leftOut.map(({ typeName }) => typeName),
    shapes = all.filter(materialOf).map(shape => ({ ...shape, material: materialOf(shape) }));
  if (unknown.length) throw new Error(`Give ${unknown.length === 1 ? 'this type a material' : 'these types materials'}: ${unknown.map(name => name || 'shapes without a type').join(', ')}. Tap them under Build-up.`); // prettier-ignore
  const { junction } = panel.junction,
    drawn = { shapes: shapes.map(({ material, points }) => ({ ...material, points })) },
    context = junctionContext({ ...junction, drawing: drawn }),
    input = junctionInput(context);
  HX.checkJunctionDrawing(input);
  Object.assign(panel, { junction: context, input });
}
function readDetailForPanel(drawing) {
  const { shapes: square, sloping, lines, walls } = readShapes(drawing),
    { detail } = panel,
    // in the order of the drawing, because later shapes cover earlier ones
    order = new Map((drawing.objects ?? []).map(({ id }, n) => [id, n])),
    shapes = sloping.length ? [...square, ...sloping].sort((a, b) => order.get(a.id) - order.get(b.id)) : square,
    materialOf = matchMaterials(shapes),
    // the swing of a door is no part of the section, but its type may name a door
    known = shapes.filter(shape => materialOf(shape) && !(shape.isCurved && !(materialOf(shape).k > 0)));
  refuseTooMany(known);
  panel.lines = lines
    .map(line => ({ ...line, membrane: membraneOfWords(line.typeName) }))
    .filter(line => line.membrane);
  if (!known.length) {
    panel.message = {
      title: 'Which materials are these shapes?',
      text: `Draw the section with closed shapes, one for each piece of material. Tap a type under Build-up and choose its material.${walls && !shapes.length ? ' Walls have to be converted to polygons first.' : ''}`,
    };
    return;
  }
  panel.shapes = known.map(shape => ({ ...materialOf(shape), points: shape.points }));
  panel.shapes.push(...bandsOfOpenings(drawing, panel.shapes)); // last, so that the numbers of the others are those of shapeIds
  panel.shapeIds = known.map(({ id }) => id);
  const marked = panel.pieces.filter(piece => isSpacePiece(piece) && canBeSpace(piece)),
    input = detailInput(detail, panel.shapes, marked.map(({ points }) => ({ points }))); // prettier-ignore
  panel.layout = HX.detailLayout(input);
  for (const piece of marked) if (!piece.material) piece.choice ??= 'cavity';
  panel.spaces = panel.layout.spaces.map((found, n) => ({ id: marked[n].id, ...found }));
  panel.layout.elements.forEach(readVoid);
  for (const element of panel.layout.elements) element.sheets = sheetsOfElement(element, panel.lines);
  const { problem } = panel.layout;
  if (problem) panel.message = PANEL_PROBLEMS[problem];
  else panel.input = { ...input, ...heatWithStuds(panel.shapes) };
}
const PANEL_PROBLEMS = {
  full: { title: 'Where is the air?', text: 'The shapes run to every side, so there is no air beside them. Switch off a side where the building ends, with its triangle in the picture.' }, // prettier-ignore
  room: {
    title: 'Which side is the room?',
    text: 'Tap “Outdoors” in the picture where a heated room is. Mark every room.',
  },
  joined: { title: 'The room is joined to the outdoor air', text: 'Mark air outside the room as “Outdoors”, or close the gap between them. If a wall, roof or floor continues past a side of the drawing, set that side to “Continues” in the picture.' }, // prettier-ignore
};
// The air of one space of a detail
function setAir(region, kind) {
  const isInside = air => HX.isInRegion(region, air.at),
    { at, usual } = region,
    { detail } = panel;
  detail.airs = detail.airs.filter(air => !isInside(air));
  detail.voidAir = null; // it follows what the air is said to be
  if (kind !== usual) detail.airs.push({ at: at.map(v => Math.round(v * 10) / 10), kind });
}
const NEXT_AIR = { outdoors: 'room', room: 'gap', gap: 'outdoors' };

// Results of the drawings and details that were open before, by their id, so that going back to one shows them again. The one
// that was left last comes last. Whether they still fit is found out as after any edit: result by calculatedKey, moisture by its key
const leftPanels = new Map();
const MOST_LEFT = 30;
const LEFT_KEYS = ['result', 'calculatedKey', 'first', 'moisture', 'tab', 'part', 'caseShown', 'month', 'fixes'];
function keepPanel() {
  if (panel.id === null) return;
  const kept = Object.fromEntries(LEFT_KEYS.map(key => [key, panel[key]]));
  if (!kept.fixes?.list) kept.fixes = null; // a test that still ran ends without a result
  leftPanels.delete(panel.id);
  leftPanels.set(panel.id, { isJunction: !!panel.junction, kept });
  if (leftPanels.size > MOST_LEFT) leftPanels.delete(leftPanels.keys().next().value);
}
// Starts with another drawing, or goes back to one
function openInPanel({ id, drawing, detail }) {
  keepPanel();
  Object.assign(panel, {
    id,
    junction: null,
    detail: null,
    result: null,
    calculatedKey: '',
    first: null,
    moisture: null,
    selected: [],
    selectedLines: [],
  });
  Object.assign(panel, {
    tab: 'build',
    isNew: true,
    picking: null,
    part: null,
    caseShown: null,
    month: null,
    fixes: null,
  });
  const set = notesOf(drawing)?.set;
  try {
    if (set) {
      state.set = cleanSet(set);
      const [junction] = junctionsOf(state.set);
      if (junction) panel.junction = junctionContext(junction);
    }
  } catch {
    // the build-ups cannot be read: the drawing still can
  }
  if (!panel.junction) panel.detail = cleanDetail(detail);
  const left = leftPanels.get(id);
  if (left && left.isJunction === !!panel.junction) Object.assign(panel, left.kept, { isNew: false });
}
