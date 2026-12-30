// ---------- guided setup ----------
// The setup works on its own copy of the design, so the design in use is untouched until the last step.
// draft: { design, step, goal, construction (id or null), added: { where, type, thickness }, query, partsFrom }
const GOALS = {
  new: {
    name: 'Design something new',
    hint: 'Check a planned wall, roof or floor before it is built.',
  },
  upgrade: {
    name: 'Insulate or upgrade an existing building',
    hint: 'See whether added insulation could trap moisture.',
  },
  damp: {
    name: 'Find out why there is damp or mould',
    hint: 'Compare your room habits and cold spots with what the building can cope with.',
  },
  learn: { name: 'Explore and learn', hint: 'Try a typical construction with safe defaults.' },
};
// Starting conditions for the damp goal. Taken back if the user changes the goal.
const DAMP_CONDITIONS = { room: 'household', roomTemperature: 19, weakSpot: 0.62, startHumidity: 60 };
const SETUP_STEPS = ['goal', 'element', 'construction', 'place', 'room', 'weakSpots', 'check'];

const FINISHED_INSIDE = [
  { id: 'vcl_pe', d: 0 },
  { id: 'gyp', d: 12.5 },
];
// Ways to insulate an existing wall. weakSpot: temperature factor of its corners afterwards.
// build(wall layers, type, thickness) returns the new layers.
const ADDED_INSULATION = {
  none: { name: 'No added insulation', build: wall => wall },
  inside: {
    name: 'On the inside',
    title: 'insulated inside',
    weakSpot: 0.55,
    thickness: 60,
    types: {
      wf_int: 'Wood fibre board, bonded',
      casi: 'Calcium silicate board, bonded',
      pl_aero: 'Aerogel plaster',
      pir_f: 'Foil-faced PIR boards',
      mw35: 'Mineral wool between studs, with vapour layer',
    },
    advice: {
      title: 'Inside insulation makes the old wall colder',
      text: 'The wall loses the heat that used to dry it. Keep it modest (about 40 to 60 mm), leave no air gap behind the boards, and fix gutters and pointing first.',
      warning: true,
    },
    build(wall, type, d) {
      const lining = {
        pir_f: [{ id: 'air', d: 10 }, { id: type, d }, { id: 'gyp', d: 12.5 }], // prettier-ignore
        mw35: [{ id: type, d, bridged: 1 }, ...FINISHED_INSIDE],
        pl_aero: [{ id: type, d }, { id: 'pl_lime', d: 5 }], // prettier-ignore
      };
      const bonded = [{ id: 'adh', d: 6 }, { id: type, d }, { id: 'pl_lime', d: 8 }]; // prettier-ignore
      return [...wall, ...clone(lining[type] || bonded)];
    },
  },
  outside: {
    name: 'On the outside, rendered',
    title: 'insulated outside',
    weakSpot: 0.75,
    thickness: 100,
    types: {
      rw38: 'Rock wool and render',
      eps31: 'EPS and render',
      wf_ext: 'Wood fibre and render',
      pf_o: 'Phenolic and render',
    },
    advice: {
      title: 'Outside insulation is usually the safest',
      text: 'The wall stays warm and dry. Take the insulation into window reveals and below floor level.',
    },
    build: (wall, type, d) => [
      { id: type === 'wf_ext' ? 'pl_thin' : 'pl_sil', d: 7 },
      { id: type, d },
      { id: 'adh', d: 8 },
      ...wall,
    ],
  },
  rainscreen: {
    name: 'On the outside, rainscreen on helping hand brackets',
    title: 'overclad with rainscreen',
    weakSpot: 0.75,
    thickness: 150,
    types: {
      alu_c: 'Rock wool, aluminium brackets on concrete',
      alu_m: 'Rock wool, aluminium brackets on brick or block',
      ss: 'Rock wool, stainless steel brackets',
      tb: 'Rock wool, thermally broken brackets',
    }, // types of bracket
    advice: {
      title: 'Brackets lose heat',
      text: 'Each “helping hand” bracket passes through the insulation. Aluminium ones can add a third or more to the heat loss. Stainless steel or thermally broken brackets lose much less.',
    },
    build: (wall, type, d) => [
      { id: 'fcb', d: 8 },
      { id: 'air', d: 50, airChanges: 50 },
      { id: 'brm', d: 0 },
      { id: 'rw35r', d },
      ...wall,
    ],
  },
  cavity: {
    name: 'Fill the cavity',
    title: 'cavity filled',
    weakSpot: 0.75,
    types: { mwb: 'Blown mineral wool', epsb: 'EPS beads' },
    advice: {
      title: 'Check the rain exposure',
      text: 'Filled cavities can carry rain across in very exposed places. Choose the driving rain setting carefully in the next step.',
      warning: true,
    },
    build: (wall, type) => wall.map(l => (l.id === 'air' && !l.airChanges ? { id: type, d: l.d } : l)),
  },
};
const ADDED_THICKNESS = [10, 300]; // limits, mm
const NOTHING_ADDED = { where: 'none', type: null, thickness: 60 };

const startSetup = (design, shortName = '') => ({
  design: { ...clone(design), location: '', shortName },
  step: 0,
  goal: 'upgrade',
  construction: null,
  added: { ...NOTHING_ADDED },
  query: '',
  partsFrom: null,
});
const isExistingWall = draft => draft.design.element === 'wall' && !!construction(draft.construction)?.existing;

function chooseGoal(draft, goal, designInUse) {
  const c = draft.design.conditions;
  if (draft.goal === 'damp' && goal !== 'damp')
    for (const key in DAMP_CONDITIONS) if (c[key] === DAMP_CONDITIONS[key]) c[key] = designInUse.conditions[key];
  draft.goal = goal;
  draft.query = '';
  if (goal === 'damp') Object.assign(c, DAMP_CONDITIONS);
  if (goal === 'upgrade') c.startHumidity = 80;
}
function chooseElement(draft, element) {
  draft.query = '';
  draft.design.element = element;
  for (const key of ['tilt', 'colour']) draft.design.conditions[key] = defaultOf('conditions.' + key, draft.design);
}
// Constructions to offer for the chosen element. Existing walls come first when the building exists.
function setupConstructions({ goal, design }) {
  const list = CONSTRUCTIONS.filter(c => c.element === design.element);
  if (goal === 'new') return list.filter(c => !c.existing);
  return goal === 'learn' ? list : list.sort((a, b) => b.existing - a.existing);
}
function chooseConstruction(draft, id) {
  const c = construction(id),
    { design, added } = draft,
    preset = newDesign(id);
  draft.construction = id;
  if (!c.existing || (added.where === 'cavity' && !hasSealedCavity(c.layers))) draft.added = { ...NOTHING_ADDED };
  design.preset = id;
  design.id = preset.id;
  const paths = ['conditions.airtightness', 'conditions.coating'];
  if (c.settings['conditions.room']) paths.push(...ROOM_SETTINGS);
  for (const path of paths) setPath(design, path, getPath(preset, path));
  if (c.element === 'wall') {
    const undrainedTimber = c.group === 'Timber frame walls' && !c.layers.some(l => l.airChanges);
    design.conditions.weakSpot = 0.75;
    design.conditions.rainLeak = undrainedTimber ? 1 : 0;
  }
  applyConstruction(draft);
}
function chooseAddedInsulation(draft, where) {
  const { types = {}, thickness = NOTHING_ADDED.thickness } = ADDED_INSULATION[where],
    { layers } = construction(draft.construction),
    thickest = layers.reduce((a, l) => (l.d > a.d ? l : a));
  let [type = null] = Object.keys(types);
  if (where === 'rainscreen' && !/^(conc|no_f)/.test(thickest.id)) type = 'alu_m';
  draft.added = { where, type, thickness };
  applyConstruction(draft);
}
// Temperature factor of the corners of an old wall without added insulation
const oldWallWeakSpot = layers => (hasSealedCavity(layers) ? 0.62 : 0.45);
// Writes the chosen construction and added insulation into the draft design
function applyConstruction(draft) {
  const c = construction(draft.construction),
    { design, added } = draft,
    way = ADDED_INSULATION[added.where],
    preset = newDesign(c.id);
  if (isExistingWall(draft)) design.conditions.weakSpot = way.weakSpot ?? oldWallWeakSpot(c.layers);
  design.layers = way.build(preset.layers, added.type, added.thickness);
  design.bracket = { ...design.bracket, type: preset.bracket.type, density: preset.bracket.density };
  if (added.where === 'rainscreen') design.bracket.type = added.type;
  if (draft.partsFrom !== c.id) {
    // the user's choice of posts and studs is kept while the added insulation changes
    design.post = { ...design.post, type: preset.post.type, spacing: preset.post.spacing };
    design.stud = preset.stud;
    draft.partsFrom = c.id;
  }
  design.frameShare = added.type === 'mw35' ? 0.1 : preset.frameShare;
  design.name = way.title ? `${c.name.replace(/, un\w+(ed)?\b.*$/, '')}, ${way.title}` : c.name;
}
// Going on from the goal or element drops a construction that belongs to another element
function dropOtherConstruction(draft) {
  if (construction(draft.construction)?.element === draft.design.element) return;
  draft.construction = null;
  draft.added = { ...NOTHING_ADDED };
}

// ---------- warnings before the simulation ----------
const COOLED_ROOMS = ['aircon', 'coldstore', 'freezer'],
  VERY_HUMID_ROOMS = ['pool', 'laundry'];
// Vapour resistance of some layers as an equivalent thickness of air, m. variable: value for membranes that change
const vapourResistance = (layers, variable) =>
  layers.reduce((sum, { m, d }) => {
    if (m.mem) return sum + (typeof m.sd === 'number' ? m.sd : variable);
    return sum + (d / 1000) * m.mu;
  }, 0);
function warningSigns(design) {
  const layers = layersWithMaterials(design),
    { room, airtightness, drivingRain } = design.conditions,
    insulation = mainInsulation(design),
    vented = layers.findLastIndex(l => l.m.air && l.airChanges),
    inside = vapourResistance(layers.slice(insulation + 1), 10),
    outside = vapourResistance(layers.slice(vented + 1, Math.max(insulation, 0)), 1),
    main = layers[insulation],
    outer = layers[HX.soilCount(layers)],
    cooled = COOLED_ROOMS.includes(room),
    solidWall = outer?.m.min && outer.d >= 90;
  const signs = [
    {
      when: insulation > 0 && !main.m.tight && !cooled && !ELEMENT(design).outside && outside > 5 && outside > inside,
      title: 'The outer layers are tighter than the inner ones',
      text: 'Moisture from the room can get in more easily than it can get out. Expect condensation in winter.',
    },
    {
      when:
        solidWall && insulation > 1 && main.d >= 40 && outer.m.A >= 0.1 && DRIVING_RAIN[drivingRain].deposition >= 0.5,
      title: 'Absorbent wall, heavy rain and inside insulation',
      text: 'This is the riskiest combination for old walls. Look closely at the layer behind the insulation.',
    },
    {
      when: solidWall && insulation > 1 && main.m.tight,
      title: 'Vapour-tight insulation on an old wall',
      text: 'Foil-faced boards stop the wall drying to the room.',
    },
    {
      when: airtightness >= 10 && insulation >= 0,
      title: 'Leaky construction',
      text: 'At this airtightness, leaking room air can bring in more moisture than diffusion does.',
    },
    {
      when: VERY_HUMID_ROOMS.includes(room),
      title: 'Very humid room',
      text: 'Only constructions with a reliable vapour barrier or full external insulation usually pass. Get specialist design advice.',
    },
    {
      when: cooled,
      title: 'The room is cooler than outside',
      text: 'Vapour flows inwards. The vapour control layer belongs on the outer side of the insulation.',
    },
  ];
  return signs.filter(sign => sign.when);
}
