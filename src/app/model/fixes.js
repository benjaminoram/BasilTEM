// ---------- changes that could help ----------
// Each one is tried on a copy of the design and simulated, see testFixes().
//   applies(facts)          whether it makes sense for this design
//   change(design, facts)   makes the change
const OPEN_TO_VAPOUR = ['brm', 'brm_air', 'paint_v', 'paint_br', 'paper'];
const VAPOUR_BARRIERS = ['vcl_pe', 'vcl_pe25', 'vcl_foil'];
const MOISTURE_ROOM_MODES = ['en', 'class', 'bal']; // room humidity that follows moisture production
const TARGET_AIRTIGHTNESS = 3,
  TARGET_WEAK_SPOT = 0.85;
const isVapourControl = m => m.mem && !OPEN_TO_VAPOUR.includes(m.id);
const isGap = layer => layer.id.startsWith('air');
const renderedInsulation = d => [
  { id: 'pl_sil', d: 7 },
  { id: 'rw38', d },
  { id: 'adh', d: 8 },
];

// Sealing only counts on the room side of the insulation, where room air would enter
function canBeSealed(design, index) {
  const insulation = mainInsulation(design);
  return SEALABLE.includes(design.layers[index].id) && insulation >= 0 && index > insulation;
}

function factsOf({ design, input, judgement }) {
  const { layers } = design,
    materials = layers.map(l => material(l.id, design)),
    insulation = mainInsulation(design),
    outside = layers.slice(0, Math.max(insulation, 0)),
    wall = isOutdoorWall(design),
    masonry = wall && !!materials[0].min;
  return {
    design,
    conditions: design.conditions,
    room: ROOMS[design.conditions.room],
    layers,
    insulation,
    hasInsulation: insulation >= 0,
    vapourTight: !!materials[insulation]?.tight,
    vapourControl: materials.findIndex((m, i) => i > insulation && isVapourControl(m)),
    unsealed: layers.some(l => l.sealed) ? -1 : layers.findIndex((_, i) => canBeSealed(design, i)),
    void: voidOfDesign(design), // below a floor, above the soil
    gap: outside.findLastIndex(isGap),
    masonry,
    // old wall with the insulation on the room side and no cavity in between
    insulatedInside: masonry && insulation > 0 && !outside.some(isGap) && outside.reduce((sum, l) => sum + l.d, 0) > 90,
    coldSurface:
      input.weakSpotFactor > 0 &&
      input.weakSpotFactor < TARGET_WEAK_SPOT - 0.01 &&
      judgement.checks.some(c => ['surfaceMould', 'surfaceFactor'].includes(c.kind) && c.status !== 'ok'),
  };
}

const FIXES = [
  {
    title: 'Ventilate the void under the floor',
    why: 'Clear the air bricks, or add some on opposite sides, so that outdoor air carries the moisture of the soil away.',
    applies: f => f.void >= 0 && !(f.layers[f.void].airChanges >= VOID_AIRS.vented.airChanges),
    change: (design, f) => (design.layers[f.void].airChanges = VOID_AIRS.vented.airChanges),
  },
  {
    title: 'Cover the soil with a damp-proof membrane',
    why: 'Keeps most of the moisture of the soil out of the void. Lap it, and turn it up at the walls.',
    applies: f => f.void >= 0 && !f.layers.slice(0, f.void).some(l => material(l.id, f.design).mem),
    change: (design, f) => design.layers.splice(f.void, 0, { id: 'dpm', d: 0 }),
  },
  {
    title: 'Add a variable vapour control layer',
    why: 'Slows room moisture in winter and still lets the wall dry to the room in summer.',
    applies: f => f.hasInsulation && f.vapourControl < 0 && !f.vapourTight,
    change(design, f) {
      design.layers.splice(f.insulation + 1, 0, { id: 'vcl_hv', d: 0 });
      design.conditions.airtightness = Math.min(design.conditions.airtightness, TARGET_AIRTIGHTNESS);
    },
  },
  {
    title: 'Swap the vapour barrier for a variable membrane',
    why: 'Keeps winter moisture out but allows drying towards the room.',
    applies: f => VAPOUR_BARRIERS.includes(f.layers[f.vapourControl]?.id),
    change: (design, f) => (design.layers[f.vapourControl].id = 'vcl_hv'),
  },
  {
    title: 'Ventilate the gap outside the insulation',
    why: 'Open the cavity top and bottom so outdoor air carries moisture away.',
    applies: f => f.void < 0 && f.gap >= 0 && !(f.layers[f.gap].airChanges >= 20),
    change(design, f) {
      const gap = design.layers[f.gap];
      gap.airChanges = 30;
      gap.d = Math.max(gap.d, 50);
    },
  },
  {
    title: 'Replace the old felt with a breather membrane',
    why: 'Lets the roof dry outwards through the underlay.',
    applies: f => f.layers.some(l => l.id === 'felt1f'),
    change: design => design.layers.filter(l => l.id === 'felt1f').forEach(l => (l.id = 'brm')),
  },
  {
    title: 'Repoint and treat the outer face with water-repellent cream',
    why: 'Cuts rain uptake while staying vapour open. Repair cracks and pointing first.',
    applies: ({ masonry, conditions: c }) =>
      masonry && c.coating === 'none' && DRIVING_RAIN[c.drivingRain].deposition > 0,
    change: design => (design.conditions.coating = 'cream'),
  },
  {
    title: 'Move the insulation to the outside',
    why: 'Keeps the structure warm, dry and out of the rain.',
    applies: f => f.insulatedInside,
    change(design, f) {
      const wall = f.layers.slice(0, f.insulation).filter(l => l.id !== 'adh');
      design.layers = [...renderedInsulation(Math.max(f.layers[f.insulation].d, 80)), ...clone(wall)];
      design.frameShare = 0;
      design.bracket.type = 'none';
    },
  },
  {
    title: 'Use thinner internal insulation',
    why: 'Less insulation leaves the old wall warmer, so it dries faster.',
    applies: f => f.insulatedInside,
    change(design, f) {
      const layer = design.layers[f.insulation];
      layer.d = Math.max(20, Math.round((layer.d * 0.5) / 5) * 5);
    },
  },
  {
    title: 'Lower indoor humidity with better extraction',
    why: 'Continuous extract fans or heat-recovery ventilation, and no washing dried indoors. This takes the high moisture load out of the test.',
    applies: ({ room, conditions }) =>
      conditions.room !== 'low' && MOISTURE_ROOM_MODES.includes(room.mode) && !(room.mode === 'class' && room.cls <= 2),
    change({ conditions: c }, { room }) {
      c.moistureLoads = 'normal';
      if (room.mode === 'bal') {
        c.household.airChanges = Math.max(c.household.airChanges, 0.9);
        c.household.laundryLoads = 0;
      } else if (room.mode === 'class') c.room = 'office';
      else c.room = room.lo > 30 ? 'medium' : 'low';
    },
  },
  {
    title: 'Heat the room to 20 °C',
    why: 'Warmer surfaces and drier air at the same moisture load.',
    applies: ({ room, conditions }) => conditions.roomTemperature < 19 && room.mode !== 'const',
    change: design => (design.conditions.roomTemperature = 20),
  },
  {
    title: 'Seal the membrane airtight',
    why: 'Tape its laps, edges and every pipe or fitting, so that room air cannot leak past it.',
    applies: f => f.unsealed >= 0 && f.conditions.airtightness > HX.SEALED_Q50,
    change: (design, f) => (design.layers[f.unsealed].sealed = 1),
  },
  {
    title: 'Seal air leaks',
    why: 'Tape membranes, seal sockets, loft hatches and joist ends to reach q50 = 3.',
    applies: ({ conditions, layers }) => conditions.airtightness > TARGET_AIRTIGHTNESS && !layers.some(l => l.sealed),
    change: design => (design.conditions.airtightness = TARGET_AIRTIGHTNESS),
  },
  {
    title: 'Insulate the corners, reveals and junctions',
    why: 'Raises the coldest surface to a temperature factor of 0.85.',
    applies: f => f.coldSurface && f.hasInsulation,
    change: design => (design.conditions.weakSpot = TARGET_WEAK_SPOT),
  },
  {
    title: 'Insulate outside with 120 mm rock wool and render',
    why: 'The lowest-risk way to insulate a solid wall.',
    applies: f => f.masonry && !f.hasInsulation,
    change(design) {
      design.layers.unshift(...renderedInsulation(120));
      design.conditions.weakSpot = Math.max(design.conditions.weakSpot, 0.75);
    },
  },
];

// Changes worth testing for this analysis: [{ title, why, design, apply }]. design: the analysed one with the change.
// apply(design) makes the same change to another design with the same layers
function possibleFixes(analysis) {
  const facts = factsOf(analysis),
    bridgeFixes = BRIDGES.flatMap(bridge =>
      bridge.fixes.map(fix => ({
        ...fix,
        applies: ({ design }) => fix.applies(design, effectOf(bridge, analysis.result)),
      })),
    );
  return [...FIXES, ...bridgeFixes]
    .filter(fix => fix.applies(facts))
    .map(({ title, why, change }) => {
      const design = { ...clone(analysis.design), id: newId() };
      change(design, facts);
      return { title, why, design, apply: other => change(other, facts) };
    });
}
