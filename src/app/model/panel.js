// ---------- the live panel in basilcad ----------
// basilcad shows this app in one of its palettes, at #panel, and sends it the open drawing after each edit. A drawing that
// came from a junction here brings the build-ups with it (setForPanel in drawings.js). Any other is a detail of its own: what
// the user says about it here is kept in the drawing by basilcad, as plain data:
//   { plan, cuts, airs, climate, room, materials, roof, membranes, studs }
//   plan, cuts, airs   see engine/details.js
//   climate, room      as in the conditions of a design
//   materials          material chosen for a type whose name says none for certain, { type name: id }
//   roof, membranes    for the moisture check, see panel-moisture.js
//   studs              what crosses the insulation, see panel-studs.js
// Nothing is stored in this browser.
const MAX_AIRS = 60,
  MAX_CHOSEN_TYPES = 200,
  MAX_CHOSEN_MEMBRANES = 60;
const PANEL_WALL = 'w_new_full'; // any wall, for the climate of the room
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
  selected: 0, // closed shapes that are selected in basilcad
  input: null, // for the engine, or null if there is nothing to calculate
  layout: null, // of a detail, see detailLayout() in the engine
  shapes: [], // of a detail
  matched: [], // [{ typeName, count, id, usual }], types whose material was chosen (id) or found by their name (usual)
  leftOut: [], // [{ typeName, count }], shapes of a detail that have no material
  message: null, // { title, text }: why there is no result
  result: null,
  first: null, // { psi, factor } that the result is compared with
  moisture: null, // the last moisture check, see checkMoisture() in the controller
  view: 'temperature', // or 'materials'
};

function cleanDetail(data) {
  const own = data && typeof data === 'object' ? data : {},
    { cuts, airs, materials, roof, membranes, studs } = own,
    design = newDesign(PANEL_WALL),
    conditionOf = key => cleanSetting('conditions.' + key, own[key], design.conditions[key]);
  return {
    plan: !!own.plan,
    cuts: Object.fromEntries(['left', 'right', 'top', 'bottom'].filter(side => typeof cuts?.[side] === 'boolean').map(side => [side, cuts[side]])), // prettier-ignore
    airs: (Array.isArray(airs) ? airs : [])
      .filter(air => isPair(air?.at) && ['room', 'outdoors', 'gap'].includes(air.kind))
      .slice(0, MAX_AIRS)
      .map(({ at: [x, y], kind }) => ({ at: [x, y], kind })),
    climate: conditionOf('climate'),
    room: conditionOf('room'),
    materials: Object.fromEntries(Object.entries(materials ?? {}).filter(([, id]) => materialForShape(id) || Object.hasOwn(NO_MATERIAL, id)).slice(0, MAX_CHOSEN_TYPES)), // prettier-ignore
    roof: ROOF_KINDS.includes(roof) ? roof : null,
    membranes: Object.fromEntries(Object.entries(membranes ?? {}).filter(([, id]) => Object.hasOwn(MATERIALS, id) && MATERIALS[id].mem).slice(0, MAX_CHOSEN_MEMBRANES)), // prettier-ignore
    studs: cleanStuds(studs),
  };
}
// The design that stands for the place and room of a detail
function detailDesign({ climate, room }) {
  const design = newDesign(PANEL_WALL);
  changeSetting(design, 'conditions.climate', climate);
  changeSetting(design, 'conditions.room', room);
  return design;
}
function detailInput({ plan, cuts, airs, ...place }, shapes) {
  const { wall, highIndoor } = climateInput(detailDesign(place));
  return { shapes, plan, cuts, airs, wall, highIndoor };
}

// Takes a drawing in. Afterwards panel.input is ready, or panel.message says what is missing
function readForPanel(drawing) {
  Object.assign(panel, { input: null, layout: null, shapes: [], leftOut: [], matched: [], message: null });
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
// Sets panel.matched and panel.leftOut, and returns the function that gives the material of a shape, or null
function matchMaterials(shapes) {
  const types = groupBy(shapes.filter(s => !s.material), s => s.typeName).map(([typeName, list]) => ({ ...choiceFor(typeName), count: list.length })), // prettier-ignore
    choices = new Map(types.map(type => [type.typeName, type.id]));
  panel.matched = types.filter(({ id }) => id);
  panel.leftOut = types.filter(({ id }) => !id).map(({ typeName, count }) => ({ typeName, count }));
  return ({ typeName, material }) => material ?? materialForShape(choices.get(typeName));
}
function readJunctionForPanel(drawing) {
  const { shapes: all } = readDrawing(drawing),
    materialOf = matchMaterials(all),
    unknown = panel.leftOut.map(({ typeName }) => typeName),
    shapes = all.filter(materialOf).map(shape => ({ ...shape, material: materialOf(shape) }));
  if (unknown.length) throw new Error(`Give ${unknown.length === 1 ? 'this type a material' : 'these types materials'}: ${unknown.map(name => name || 'shapes without a type').join(', ')}. Select the shapes in the drawing, then choose the material below.`); // prettier-ignore
  const { junction } = panel.junction,
    drawn = { shapes: shapes.map(({ material, points }) => ({ ...material, points })) },
    context = junctionContext({ ...junction, drawing: drawn }),
    input = junctionInput(context);
  HX.checkJunctionDrawing(input);
  Object.assign(panel, { junction: context, input });
}
function readDetailForPanel(drawing) {
  const { shapes, sloping, walls } = readShapes(drawing),
    { detail } = panel,
    materialOf = matchMaterials([...shapes, ...sloping]),
    known = shapes.filter(materialOf);
  // the swing of a door is no part of the section, but its type may name a door
  refuseSloping(sloping.filter(shape => shape.material || materialOf(shape)?.k));
  refuseTooMany(known);
  if (!known.length) {
    panel.message = {
      title: 'Which materials are these shapes?',
      text: `Draw the section with closed shapes, one for each piece of material. Select a shape and choose its material below.${walls && !shapes.length ? ' Walls have to be converted to polygons first.' : ''}`,
    };
    return;
  }
  panel.shapes = known.map(shape => ({ ...materialOf(shape), points: shape.points }));
  const input = detailInput(detail, panel.shapes);
  panel.layout = HX.detailLayout(input);
  const { problem } = panel.layout;
  if (problem) panel.message = PANEL_PROBLEMS[problem];
  else panel.input = { ...input, shapes: shapesWithStuds(panel.shapes) };
}
const PANEL_PROBLEMS = {
  full: { title: 'Where is the air?', text: 'The shapes run to every side, so there is no air beside them. Switch off a side where nothing goes on.' }, // prettier-ignore
  room: {
    title: 'Which side is the room?',
    text: 'Tap “Outdoors” in the picture where a heated room is. Mark every room.',
  },
  joined: { title: 'The room is joined to the outdoor air', text: 'Close the gap between them. If a wall, roof or floor goes on at a side of the drawing, switch that side on below.' }, // prettier-ignore
};
// The air of one space of a detail
function setAir({ at, usual, rectangles }, kind) {
  const isInside = ({ at: [x, y] }) => rectangles.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d),
    { detail } = panel;
  detail.airs = detail.airs.filter(air => !isInside(air));
  if (kind !== usual) detail.airs.push({ at: at.map(v => Math.round(v * 10) / 10), kind });
}
const NEXT_AIR = { outdoors: 'room', room: 'gap', gap: 'outdoors' };

// Starts with another drawing
function openInPanel({ id, drawing, detail }) {
  Object.assign(panel, { id, junction: null, detail: null, result: null, first: null, moisture: null });
  const set = drawing?.[NOTES_KEY]?.set;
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
}
