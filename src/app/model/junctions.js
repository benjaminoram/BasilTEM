// ---------- junctions of the open set ----------
// Where a wall of the set meets a window, floor, roof or another wall. Each one is plain data in set.junctions:
//   { id, type, name, wall, other, length, options, drawing }
//   type         key of JUNCTION_TYPES
//   wall, other  the build-ups that meet: 'set:' and the id of a build-up, or 'preset:' and the id of a construction
//   length       m of this junction in the building, or null
//   drawing      shapes from basilcad in place of the detail, or null, see drawings.js
//   options      settings that the user changed, by key of JUNCTION_SETTINGS. The others follow the build-ups
// The engine does the calculation (engine/junctions.js). view/junctions.js draws it.
const MAX_JUNCTIONS = 60,
  MAX_JUNCTION_NAME = 80,
  JUNCTION_LENGTH = [0, 100000];

// sap: reference, default and notional psi of SAP 10.2 (tables K1 and R2)
const sapValue = (ref, usual, notional) => ({ ref, usual, notional });
const isFramed = design => design.frameShare > 0;
// other, wall: elements that can take part. The first side is a wall unless wall says otherwise. fits: what a build-up of
// the set must be to be chosen at first, or else the preset in usual is
const JUNCTION_TYPES = {
  jamb: {
    name: 'Window or door, side',
    group: 'Windows and doors',
    hint: 'The jamb, where the wall ends beside the frame.',
    settings: ['setback', 'frame', 'frameDepth', 'overlap', 'closer', 'lining'],
    sap: () => sapValue('E4', 0.1, 0.05),
  },
  head: {
    name: 'Window or door, head',
    group: 'Windows and doors',
    hint: 'Above the frame, with the lintel.',
    settings: ['lintel', 'setback', 'frame', 'frameDepth', 'overlap', 'closer', 'lining'],
    sap: () => sapValue('E2', 1, 0.05),
  },
  sill: {
    name: 'Window, sill',
    group: 'Windows and doors',
    hint: 'Below the frame.',
    settings: ['sill', 'setback', 'frame', 'frameDepth', 'overlap', 'closer', 'lining'],
    sap: () => sapValue('E3', 0.1, 0.05),
  },
  threshold: {
    name: 'Door threshold',
    group: 'Windows and doors',
    hint: 'Where a door stands on the edge of the ground floor.',
    other: ['floor', 'susp'],
    settings: ['setback', 'frame', 'frameDepth', 'groundLevel', 'block', 'strip', 'below'],
  },
  foot: {
    name: 'Wall to ground floor',
    group: 'Walls and floors',
    hint: 'The foot of the wall, with the foundation and the soil, or above a void.',
    other: ['floor', 'susp'],
    settings: ['below', 'strip', 'block', 'groundLevel'],
    sap: ({ otherDesign }) => (otherDesign.element === 'floor' ? sapValue('E5', 0.32, 0.16) : sapValue('E20', 0.32, 0.32)), // prettier-ignore
  },
  storey: {
    name: 'Wall to floor between storeys',
    group: 'Walls and floors',
    hint: 'A floor with heated rooms above and below, or a balcony slab.',
    settings: ['floorKind', 'floorDepth', 'floorEdge'],
    sap: ({ value }) => (value('floorEdge').startsWith('balcony') ? sapValue('E23', 1, 0.02) : sapValue('E6', 0.14, 0)),
  },
  eaves: {
    name: 'Eaves or roof edge',
    group: 'Roof edges and parapets',
    hint: 'The roof or loft ceiling comes down onto the wall.',
    other: ['loft', 'pitch', 'flat'],
    settings: ['heel', 'reach'],
    sap: ({ otherDesign: { element } }) =>
      ({ loft: sapValue('E10', 0.12, 0.06), pitch: sapValue('E11', 0.15, 0.04), flat: sapValue('E14', 0.16, 0.08) })[element], // prettier-ignore
  },
  verge: {
    name: 'Gable or verge',
    group: 'Roof edges and parapets',
    hint: 'The end wall below or beside a sloping roof.',
    other: ['loft', 'pitch'],
    settings: ['reach', 'block'],
    sap: ({ otherDesign: { element } }) =>
      element === 'loft' ? sapValue('E12', 0.25, 0.06) : sapValue('E13', 0.25, 0.08),
  },
  parapet: {
    name: 'Parapet to flat roof',
    group: 'Roof edges and parapets',
    hint: 'The wall rises above a flat roof.',
    other: ['flat'],
    settings: ['parapetHeight', 'parapetFaces', 'parapetInsulation', 'block'],
    sap: () => sapValue('E15', 0.3, 0.56),
  },
  abutment: {
    name: 'Lower roof against a taller wall',
    group: 'Roofs meeting walls',
    hint: 'Such as an extension. The outside wall carries on down into the heated rooms.',
    other: ['flat', 'pitch'],
    settings: ['wallBelow'],
  },
  terrace: {
    name: 'Wall to roof terrace',
    group: 'Roofs meeting walls',
    hint: 'An upper wall stands on the flat roof of the rooms below, and the roof carries on indoors as a floor.',
    other: ['flat'],
    settings: ['wallBase', 'block'],
  },
  dormer_roof: {
    name: 'Dormer roof to mansard',
    group: 'Dormers and mansards',
    hint: 'The flat roof of a dormer meets the steep slope behind it.',
    wall: ['pitch'],
    other: ['flat'],
    labels: { wall: 'Mansard slope', other: 'Dormer roof' },
    settings: ['slope', 'trimmer'],
  },
  dormer_cheek: {
    name: 'Dormer cheek to mansard',
    group: 'Dormers and mansards',
    hint: 'The side wall of a dormer meets the slope. The section is seen along the slope.',
    other: ['pitch'],
    usual: { wall: 'w_tf_clad' },
    fits: { wall: isFramed },
    labels: { wall: 'Dormer cheek', other: 'Mansard slope' },
    settings: ['trimmer'],
  },
  dormer_sill: {
    name: 'Dormer window to the roof below',
    group: 'Dormers and mansards',
    hint: 'The upright window of a dormer stands on the steep slope below it.',
    wall: ['pitch'],
    labels: { wall: 'Mansard slope' },
    settings: ['slope', 'setback', 'sill', 'frame', 'frameDepth', 'lining'],
  },
  mansard: {
    name: 'Mansard behind a parapet',
    group: 'Dormers and mansards',
    hint: 'The slope rises behind the parapet of the wall below, with a gutter between them. All heat lost through the gutter is part of ψ.',
    other: ['pitch'],
    labels: { other: 'Mansard slope' },
    settings: [
      'slope',
      'gutter',
      'gutterInsulation',
      'parapetHeight',
      'parapetFaces',
      'parapetInsulation',
      'floorKind',
      'floorDepth',
    ],
  },
  corner_out: {
    name: 'Outward corner',
    group: 'Changes in wall direction',
    hint: 'An ordinary corner of the building.',
    settings: ['angle'],
    sap: () => sapValue('E16', 0.18, 0.09),
  },
  corner_in: {
    name: 'Inward corner',
    group: 'Changes in wall direction',
    hint: 'The corner points into the room, as in an L-shaped plan.',
    settings: ['angle'],
    sap: () => sapValue('E17', 0, -0.09),
  },
};

// frameU: U-value of the frame in W/m2K. The section shows it as a solid block with that U-value
const JUNCTION_FRAMES = {
  out: { name: 'Leave the frame out (BR 497)', frameU: 0 },
  timber: { name: 'Timber frame, U = 1.4', frameU: 1.4 },
  pvc: { name: 'PVC frame, U = 1.3', frameU: 1.3 },
  alu: { name: 'Aluminium with thermal break, U = 2.0', frameU: 2 },
  low: { name: 'Insulated frame, U = 0.8', frameU: 0.8 },
};
const JUNCTION_BLOCKS = {
  none: { name: 'None' },
  aircrete: { name: 'Aircrete block, λ 0.15', part: { name: 'Aircrete block', k: 0.15, cat: 'Masonry' } },
  glass: { name: 'Cellular glass or similar, λ 0.05', part: { name: 'Insulating block', k: 0.05, cat: 'Insulation' } },
};
const OLD_CAVITY = 0.08; // m. Narrower cavities belong to older walls, closed with masonry
const cavityWidth = ({ gap }) => (gap ? gap[1] - gap[0] : 0);
const insulatedInside = ({ kind, main, carrier }) => kind === 'mass' && !!main && main.to <= carrier[0] + 1e-9;
const insulatedOutside = ({ kind, main, carrier }) => kind === 'mass' && !!main && main.from >= carrier[1] - 1e-9;
const isFloorCast = ({ value }) => value('floorKind') !== 'timber';

// Lengths are in mm. default, choices and when can be functions of the context: { type, wall, wallDesign, otherDesign,
// value(key) }, where wall is what the engine knows about the wall, see elementOf() there
const JUNCTION_SETTINGS = {
  setback: {
    label: 'Distance from the outer face to the frame',
    unit: 'mm',
    help: 'Best in line with the insulation.',
    default({ wall }) {
      let outer = wall.depth - 0.1;
      if (wall.gap && wall.kind === 'mass')
        outer = Math.min(wall.main?.from >= wall.gap[0] ? wall.main.to : wall.gap[1], wall.gap[1]) + 0.02; // prettier-ignore
      else if (insulatedOutside(wall) || wall.kind !== 'mass') outer = Math.max(wall.carrier[1], 0.07);
      return Math.max(0, Math.round((wall.depth - outer) * 1000));
    },
    min: 0,
    max: 1500,
  },
  frame: {
    label: 'Window or door frame',
    help: 'UK figures leave it out, because its loss is in the U-value of the window.',
    default: 'out',
    choices: JUNCTION_FRAMES,
  },
  frameDepth: { label: 'Depth of the frame', unit: 'mm', default: 70, min: 30, max: 250 },
  overlap: {
    label: 'Outer layers in front of the frame',
    unit: 'mm',
    help: 'How far the outside insulation or outer leaf covers the frame.',
    default: ({ wall }) => (insulatedOutside(wall) && !wall.outer ? 40 : wall.outer ? 30 : 0),
    min: 0,
    max: 90,
  },
  closer: {
    label: 'Cavity closer',
    help: 'What closes the cavity around the opening.',
    default({ wall }) {
      if (wall.kind === 'frame') return 'timber';
      return wall.main && cavityWidth(wall) >= OLD_CAVITY ? 'insulated' : 'block';
    },
    choices: {
      insulated: { name: 'Insulated cavity closer' },
      block: { name: 'Masonry returned to close the cavity' },
      timber: { name: 'Timber batten or cavity barrier' },
      none: { name: 'None, insulation runs to the frame' },
    },
    when: ({ wall }) => !!wall.gap,
  },
  lining: {
    label: 'Insulation on the reveal',
    unit: 'mm',
    help: 'Behind the plasterboard, from the room to the frame. 0 for none.',
    default: ({ wall }) => (insulatedInside(wall) ? 20 : 0),
    min: 0,
    max: 60,
  },
  lintel: {
    label: 'Lintel',
    help: 'A steel plate across the cavity carries a lot of heat.',
    default: ({ wall }) => (wall.outer ? 'steel' : 'separate'),
    choices: {
      steel: { name: 'Steel, one plate under both leaves' },
      split: { name: 'Steel with a thermal break, or two separate angles' },
      separate: { name: 'Concrete, in the inner leaf only' },
      through: { name: 'Concrete, through the whole wall' },
    },
    when: ({ wall }) => wall.kind === 'mass',
  },
  sill: {
    label: 'Outside sill',
    default: 'light',
    choices: {
      light: { name: 'Thin metal or plastic sill' },
      stone: { name: 'Stone or concrete sill below the frame' },
    },
  },
  below: {
    label: 'Wall insulation below floor level',
    unit: 'mm',
    help: 'How far it carries on down past the floor surface.',
    default: 200,
    min: 0,
    max: 750,
    when: ({ wall }) => !!wall.main && !insulatedInside(wall),
  },
  strip: {
    label: 'Insulation at the edge of the floor',
    unit: 'mm',
    help: 'Upright strip between the floor and the wall, down to the floor insulation.',
    default: 25,
    min: 0,
    max: 100,
  },
  block: {
    label: 'Insulating block course in the wall',
    help: ({ type }) =>
      ['parapet', 'verge'].includes(type)
        ? 'One course at the level of the roof insulation.'
        : type === 'terrace'
          ? 'One course at the foot of the wall.'
          : 'One course at the level of the floor insulation.',
    default: 'none',
    choices: JUNCTION_BLOCKS,
    when: ({ wall, type, otherDesign }) => wall.kind === 'mass' && (type !== 'verge' || otherDesign.element === 'loft'),
  },
  groundLevel: {
    label: 'Ground level below the floor',
    unit: 'mm',
    help: 'Usually 150 mm.',
    default: 150,
    min: 0,
    max: 600,
    when: ({ otherDesign }) => otherDesign.element === 'floor',
  },
  floorKind: {
    label: 'Floor',
    default: ({ wall }) => (wall.carrierPart.cat === 'Concrete' ? 'concrete' : 'timber'),
    choices: {
      timber: { name: 'Timber joists' },
      concrete: { name: 'Concrete slab' },
      block: { name: 'Beam and block' },
    },
  },
  floorDepth: {
    label: 'Depth of the floor',
    unit: 'mm',
    default: context => (isFloorCast(context) ? 200 : 250),
    min: 80,
    max: 700,
  },
  floorEdge: {
    label: 'Edge of the floor',
    default: 'inside',
    choices: {
      inside: { name: 'Stops inside the wall insulation' },
      through: { name: 'Runs through to the outer face' },
      balcony: { name: 'Runs through as a balcony' },
      balcony_break: { name: 'Balcony with a thermal break' },
    },
    help: 'The thermal break is 80 mm thick with λ 0.12.',
    when: isFloorCast,
  },
  heel: {
    label: 'Insulation over the wall head',
    unit: 'mm',
    help: 'Depth above the inner leaf or studs, below the rafters. 0 if it stops short.',
    default: 150,
    min: 0,
    max: 600,
    when: ({ type, otherDesign }) => type === 'eaves' && otherDesign.element === 'loft',
  },
  reach: {
    label: 'Top of the wall',
    default: ({ type }) => (type === 'verge' ? 'wall' : 'over'),
    choices: {
      over: { name: 'Roof insulation runs over the wall' },
      wall: { name: 'Wall runs up past the roof insulation' },
    },
    when: ({ otherDesign }) => otherDesign.element !== 'loft',
  },
  slope: {
    label: 'Slope of the mansard',
    unit: '°',
    help: '70° is usual. 90° is upright.',
    default: 70,
    min: 30,
    max: 85,
  },
  trimmer: {
    label: 'Width of the timber at the opening',
    unit: 'mm',
    help: 'Solid timber beside the opening in the slope. Two 47 mm rafters or trimmers make 94 mm.',
    default: 94,
    min: 20,
    max: 300,
  },
  gutter: {
    label: 'Width of the gutter',
    unit: 'mm',
    help: 'From the slope to the inner face of the parapet, with any insulation on it.',
    default: 300,
    min: 100,
    max: 1000,
  },
  gutterInsulation: {
    label: 'Insulation below the gutter',
    unit: 'mm',
    help: 'Rigid insulation on the floor. 0 for none.',
    default: 100,
    min: 0,
    max: 300,
  },
  wallBase: {
    label: 'Outside of the wall at the terrace',
    default: ({ wall }) => (wall.kind === 'frame' && !wall.outer ? 'inner' : 'whole'),
    choices: {
      whole: { name: 'Stands on the structure of the roof' },
      inner: { name: 'Stops above the terrace, roof insulation runs to the inner leaf or frame' },
    },
    when: ({ wall }) => wall.kind !== 'none',
  },
  parapetHeight: {
    label: ({ type }) => (type === 'mansard' ? 'Height above the floor' : 'Height above the roof'),
    unit: 'mm',
    default: 500,
    min: 50,
    max: 2000,
  },
  parapetFaces: {
    label: 'Insulation on the parapet',
    default: 'face',
    choices: {
      none: { name: 'None' },
      face: { name: 'On the side facing the roof or gutter' },
      wrap: { name: 'On that side and over the top' },
    },
  },
  parapetInsulation: {
    label: 'Thickness of that insulation',
    unit: 'mm',
    default: 50,
    min: 10,
    max: 200,
    when: ({ value }) => value('parapetFaces') !== 'none',
  },
  wallBelow: {
    label: 'Outside wall below the roof',
    default: 'whole',
    choices: {
      whole: { name: 'Carries on down into the rooms' },
      inner: { name: 'Only the inner leaf or frame carries on' },
    },
    when: ({ wall }) => wall.kind !== 'none',
  },
  angle: {
    label: 'Angle between the walls',
    unit: '°',
    help: '90° for a square corner, 135° for a splayed bay.',
    default: 90,
    min: 60,
    max: 150,
  },
};

// ---------- the build-ups that meet ----------
const USUAL_PRESETS = { wall: 'w_new_full', floor: 'g_slab', loft: 'l_cold_br', pitch: 'r_raft_pir', flat: 'f_warm' };
const elementsFor = (type, role) => JUNCTION_TYPES[type][role] ?? (role === 'wall' ? ['wall'] : undefined);
const presetFor = elements => 'preset:' + USUAL_PRESETS[elements.find(e => USUAL_PRESETS[e])];
// The build-up of the open set that fits best, or a usual construction
function usualRef(type, role) {
  const elements = elementsFor(type, role),
    { usual, fits } = JUNCTION_TYPES[type],
    { set } = state,
    isRight = design => elements.includes(design.element) && (fits?.[role]?.(design) ?? true),
    found = [set.buildUps[set.current], ...set.buildUps].find(b => isRight(b.design));
  if (found) return 'set:' + found.design.id;
  return usual?.[role] ? 'preset:' + usual[role] : presetFor(elements);
}
function lookUpRef(ref, elements) {
  const [kind, id] = String(ref).split(':');
  if (kind === 'set') {
    const design = state.set.buildUps.find(b => b.design.id === id)?.design;
    return design && elements.includes(design.element) ? design : null;
  }
  if (!elements.includes(construction(id)?.element)) return null;
  const design = newDesign(id),
    { tilt } = design.conditions; // its place and room are those of the build-up in use
  design.conditions = { ...clone(state.design.conditions), tilt };
  return design;
}
// { ref, design } of one side of a junction. A build-up that was removed gives way to the usual one
function sideOf(junction, role) {
  const elements = elementsFor(junction.type, role);
  if (!elements) return null;
  const design = lookUpRef(junction[role], elements);
  if (design) return { ref: junction[role], design };
  const ref = usualRef(junction.type, role);
  return { ref, design: lookUpRef(ref, elements) };
}
const buildUpInput = design => engineInput(design, state.weatherFile);

// Everything that the settings, the page and the engine need to know about one junction
function junctionContext(junction) {
  const wallSide = sideOf(junction, 'wall'),
    otherSide = sideOf(junction, 'other'),
    wallDesign = wallSide.design,
    context = {
      type: junction.type,
      junction,
      wallRef: wallSide.ref,
      otherRef: otherSide?.ref ?? null,
      wallDesign,
      otherDesign: otherSide?.design ?? null,
      wall: HX.elementOf(buildUpInput(wallDesign)),
      value: key => junction.options[key] ?? defaultFor(key, context),
    };
  return context;
}
function defaultFor(key, context) {
  const value = JUNCTION_SETTINGS[key].default;
  return typeof value === 'function' ? value(context) : value;
}
const settingLabel = (key, context) => {
  const { label } = JUNCTION_SETTINGS[key];
  return typeof label === 'function' ? label(context) : label;
};
const shownSettings = context =>
  JUNCTION_TYPES[context.type].settings.filter(key => JUNCTION_SETTINGS[key].when?.(context) ?? true);

// ---------- input for the engine ----------
const METRES = ['setback', 'frameDepth', 'overlap', 'lining', 'below', 'strip', 'groundLevel', 'floorDepth', 'heel', 'parapetHeight', 'parapetInsulation', 'trimmer', 'gutter', 'gutterInsulation']; // prettier-ignore
function junctionOptions({ value }) {
  const faces = value('parapetFaces');
  return {
    ...Object.fromEntries(Object.keys(JUNCTION_SETTINGS).map(key => [key, value(key)])),
    ...Object.fromEntries(METRES.map(key => [key, value(key) / 1000])),
    frameU: JUNCTION_FRAMES[value('frame')].frameU,
    block: JUNCTION_BLOCKS[value('block')].part ?? null,
    parapetWrap: faces === 'wrap',
    parapetInsulation: faces === 'none' ? 0 : value('parapetInsulation') / 1000,
  };
}
// A wall with the place and room that a section is in, and the room with a high moisture load if there is one
function climateInput(design) {
  const [normal, high] = ['normal', 'high'].map(load => {
    const copy = clone(design);
    copy.conditions.moistureLoads = load;
    return copy;
  });
  return { wall: buildUpInput(normal), highIndoor: highLoad(design) ? roomClimate(high) : null };
}
function junctionInput(context) {
  const { type, wallDesign, otherDesign } = context;
  return {
    kind: type,
    ...climateInput(wallDesign),
    other: otherDesign && buildUpInput(otherDesign),
    options: junctionOptions(context),
    drawing: context.junction.drawing?.shapes ?? null,
  };
}
// Junctions with the same key have the same result
const junctionKey = context =>
  JSON.stringify([
    context.type,
    junctionOptions(context),
    context.junction.drawing,
    ...[context.wallDesign, context.otherDesign].map(
      design => design && { ...design, id: 0, location: 0, shortName: 0, name: 0, preset: 0 },
    ),
    state.weatherFile?.name,
  ]);

// ---------- judging ----------
const UK_LEAST_FACTOR = 0.75; // homes, with the surface resistances of BR 497
function judgeJunction({ factor, factorUsual, climate: { needed, neededHigh } }) {
  const f = value => formatNumber(value, 2);
  if (factor < needed)
    return {
      status: 'fail',
      title: 'Mould likely at this junction',
      text: `The coldest surface has a temperature factor of ${f(factor)}. It needs ${f(needed)} to stay below 80% humidity in the worst month.`,
    };
  if (factor < neededHigh)
    return {
      status: 'warn',
      title: 'Mould possible if the room is humid',
      text: `The temperature factor of ${f(factor)} is enough for this room use, but a high moisture load needs ${f(neededHigh)}.`,
    };
  if (factorUsual < UK_LEAST_FACTOR)
    return {
      status: 'warn',
      title: 'Below the UK guide value for homes',
      text: `Worked out as in BR 497, the temperature factor is ${f(factorUsual)}. The usual guide for homes is ${UK_LEAST_FACTOR}.`,
    };
  return {
    status: 'ok',
    title: 'Surfaces stay warm enough',
    text: `The coldest surface has a temperature factor of ${f(factor)}. It needs ${f(Math.max(needed, neededHigh))}, even with a high moisture load.`,
  };
}

// ---------- changes that could help ----------
// change: settings to try. applies: only where it differs from what is there
const JUNCTION_FIXES = [
  { title: 'Use a lintel with a thermal break', change: { lintel: 'split' }, applies: ({ value }) => ['steel', 'through'].includes(value('lintel')) }, // prettier-ignore
  { title: 'Close the cavity with an insulated closer', change: { closer: 'insulated' }, applies: ({ wall, value }) => wall.kind === 'mass' && value('closer') === 'block' }, // prettier-ignore
  { title: 'Line the reveal with 25 mm of insulation', change: { lining: 25 }, applies: ({ value }) => value('lining') < 20 }, // prettier-ignore
  { title: 'Cover 50 mm of the frame from outside', change: { overlap: 50 }, applies: ({ wall, value }) => insulatedOutside(wall) && value('overlap') < 45 }, // prettier-ignore
  { title: 'Replace the stone sill with a thin one', change: { sill: 'light' }, applies: ({ value }) => value('sill') === 'stone' }, // prettier-ignore
  { title: 'Take the wall insulation 500 mm below the floor', change: { below: 500 }, applies: ({ value }) => value('below') < 450 }, // prettier-ignore
  { title: 'Lay an insulating block course', change: { block: 'glass' }, applies: ({ value }) => value('block') !== 'glass' }, // prettier-ignore
  { title: 'Fit 50 mm of insulation at the floor edge', change: { strip: 50 }, applies: ({ value }) => value('strip') < 45 }, // prettier-ignore
  { title: 'Stop the slab inside the insulation', change: { floorEdge: 'inside' }, applies: ({ value }) => value('floorEdge') === 'through' }, // prettier-ignore
  { title: 'Fit a thermal break in the balcony slab', change: { floorEdge: 'balcony_break' }, applies: ({ value }) => value('floorEdge') === 'balcony' }, // prettier-ignore
  { title: 'Lay the full loft insulation over the wall', change: { heel: 300 }, applies: ({ value }) => value('heel') < 250 }, // prettier-ignore
  { title: 'Run the roof insulation over the wall', change: { reach: 'over' }, applies: ({ value }) => value('reach') === 'wall' }, // prettier-ignore
  { title: 'Insulate the parapet on its side and top', change: { parapetFaces: 'wrap' }, applies: ({ value }) => value('parapetFaces') !== 'wrap' }, // prettier-ignore
  { title: 'Lay 150 mm of insulation below the gutter', change: { gutterInsulation: 150 }, applies: ({ value }) => value('gutterInsulation') < 140 }, // prettier-ignore
  { title: 'Run the roof insulation to the inner leaf', change: { wallBase: 'inner' }, applies: ({ wall, value }) => value('wallBase') === 'whole' && !!(wall.outer || wall.kind === 'frame') }, // prettier-ignore
  { title: 'Stop the outer layers at the roof', change: { wallBelow: 'inner' }, applies: ({ value }) => value('wallBelow') === 'whole' }, // prettier-ignore
];
function fixesOf(context) {
  if (context.junction.drawing) return []; // they change settings, which the drawing replaces
  const shown = shownSettings(context);
  return JUNCTION_FIXES.filter(({ change, applies }) => shown.includes(Object.keys(change)[0]) && applies(context)).map(
    fix => ({
      ...fix,
      context: junctionContext({ ...context.junction, options: { ...context.junction.options, ...fix.change } }),
    }),
  );
}

// ---------- results, kept while the page is open ----------
const JUNCTION_RESULTS_KEPT = 150;
const junctionResults = new Map(); // by key: what the engine returned, or { error }
const junctionResult = context => junctionResults.get(junctionKey(context));
function keepJunctionResult(key, result) {
  junctionResults.set(key, result);
  if (junctionResults.size > JUNCTION_RESULTS_KEPT) junctionResults.delete(junctionResults.keys().next().value);
}

// ---------- changes of the list ----------
const junctionsOf = set => set.junctions ?? [];
const currentJunction = () => junctionsOf(state.set)[clamp(state.junction, 0, junctionsOf(state.set).length - 1)];
const junctionName = ({ name, type }) => name || JUNCTION_TYPES[type].name;
function newJunction(type) {
  const { other } = JUNCTION_TYPES[type];
  return { id: newId(), type, name: '', wall: usualRef(type, 'wall'), other: other ? usualRef(type, 'other') : null, length: null, options: {}, drawing: null }; // prettier-ignore
}
function changeJunctions(change) {
  rememberForUndo();
  state.set.junctions ??= [];
  change(state.set.junctions);
  state.set.unsaved = true;
  state.junction = clamp(state.junction, 0, Math.max(0, state.set.junctions.length - 1));
  showChange({ labelsOnly: true });
}
const canAddJunction = () => junctionsOf(state.set).length < MAX_JUNCTIONS;
function addJunctions(types) {
  changeJunctions(list => {
    const added = types.slice(0, MAX_JUNCTIONS - list.length).map(newJunction);
    state.junction = list.length;
    list.push(...added);
  });
}
// Those of an ordinary building that the set does not have yet
function usualJunctions() {
  const elements = state.set.buildUps.map(b => b.design.element),
    hasFlatRoof = elements.includes('flat'),
    hasSlopingRoof = elements.includes('loft') || elements.includes('pitch') || !hasFlatRoof,
    types = ['head', 'sill', 'jamb', 'threshold', 'foot', 'storey', ...(hasSlopingRoof ? ['eaves', 'verge'] : []), ...(hasFlatRoof ? ['parapet'] : []), 'corner_out'], // prettier-ignore
    present = junctionsOf(state.set).map(j => j.type);
  return types.filter(type => !present.includes(type));
}
function changeJunction(key, text) {
  const { min, max, choices } = JUNCTION_SETTINGS[key] ?? {};
  changeJunctions(() => {
    const junction = currentJunction();
    if (key === 'name') junction.name = String(text).trim().slice(0, MAX_JUNCTION_NAME);
    else if (key === 'wall' || key === 'other') junction[key] = text;
    else if (key === 'length')
      junction.length = text === '' ? null : toNumber(text, junction.length, ...JUNCTION_LENGTH);
    else if (choices) junction.options[key] = text;
    else {
      const value = toNumber(text, null, min, max);
      if (value == null)
        delete junction.options[key]; // back to the usual value
      else junction.options[key] = value;
    }
  });
}

// ---------- from files ----------
function cleanJunction(data) {
  if (!Object.hasOwn(JUNCTION_TYPES, String(data?.type))) return [];
  const refOf = ref => (/^(set|preset):[\w-]{1,40}$/.test(ref) ? ref : ''),
    options = {};
  for (const [key, { choices, min, max }] of Object.entries(JUNCTION_SETTINGS)) {
    const value = data.options?.[key];
    if (value == null) continue;
    if (choices) {
      if (Object.hasOwn(choices, String(value))) options[key] = String(value);
    } else {
      const number = toNumber(value, null, min, max);
      if (number != null) options[key] = number;
    }
  }
  return [
    {
      id: /^[\w-]{4,40}$/.test(data.id) ? data.id : newId(),
      type: data.type,
      name: String(data.name ?? '').trim().slice(0, MAX_JUNCTION_NAME), // prettier-ignore
      wall: refOf(data.wall),
      other: JUNCTION_TYPES[data.type].other ? refOf(data.other) : null,
      length: data.length == null ? null : toNumber(data.length, null, ...JUNCTION_LENGTH),
      options,
      drawing: cleanDrawing(data.drawing),
    },
  ];
}
const cleanJunctions = list => (Array.isArray(list) ? list : []).slice(0, MAX_JUNCTIONS).flatMap(cleanJunction);
// For exported sets: the junction with its main figures, if they are known
function junctionRecord(junction) {
  const result = junctionResult(junctionContext(junction));
  if (!result || result.error) return junction;
  const { psi, psiExternal, factor } = result;
  return { ...junction, result: { psi: +psi.toFixed(4), psiExternal: +psiExternal.toFixed(4), factor: +factor.toFixed(3) } }; // prettier-ignore
}
