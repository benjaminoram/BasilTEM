// ---------- designs ----------
// A design is plain data: { version, id, location, shortName, name, element, preset, layers, materials, frameShare, stud, bracket, post, chimney, conditions }.
//   layers     outside to room: { id of the material, d thickness in mm, airChanges per hour, bridged by studs }
//   materials  the user's own materials, by id
//   the rest   see SETTINGS
const DESIGN_VERSION = 2;
const FIRST_CONSTRUCTION = 'w_iwi_wf'; // example shown to a new user
const MAX_LAYERS = 40,
  MAX_OWN_MATERIALS = 60,
  OWN_MATERIALS = 'Your materials';
const LAYER_LIMITS = { d: [0.1, 3000], airChanges: [0, 500] };

// What tells one build-up from another. None of it affects the calculation.
const LABELS = ['location', 'shortName', 'name'];
const labelsOf = design => Object.fromEntries(LABELS.map(label => [label, design[label]]));
const placeLabel = ({ shortName, location }) => [shortName, location].filter(Boolean).join(' · ');
const fullTitle = design => [placeLabel(design), design.name].filter(Boolean).join(' · ');

const construction = id => CONSTRUCTIONS.find(c => c.id === id);
const material = (id, design) => design?.materials?.[id] || MATERIALS[id] || MATERIALS.air;
const shortName = (id, design) => material(id, design).name.split(/,| \(/)[0];
const layersWithMaterials = design => design.layers.map(l => ({ ...l, m: material(l.id, design) }));
const hasSealedCavity = layers => layers.some(l => l.id === 'air' && !l.airChanges);

function newDesign(constructionId) {
  const c = construction(constructionId),
    design = {
      version: DESIGN_VERSION,
      id: newId(),
      name: c.name,
      element: c.element,
      preset: c.id,
      layers: clone(c.layers),
      materials: {},
    };
  for (const path in SETTINGS)
    if (getPath(design, path) === undefined) setPath(design, path, c.settings[path] ?? defaultOf(path, design));
  useRoomClimate(design);
  return design;
}
// Puts a construction into a design. Its id, location and short name, the place and the room stay, unless the construction needs its own room.
const TAKEN_FROM_PRESET = [
  'name',
  'element',
  'preset',
  'layers',
  'frameShare',
  'stud.material',
  'stud.width',
  'stud.thickness',
  'stud.spacing',
  'bracket.type',
  'bracket.density',
  'post.type',
  'post.spacing',
  'chimney.type',
  'conditions.tilt',
  'conditions.colour',
  'conditions.airtightness',
  'conditions.coating',
];
const ROOM_SETTINGS = ['conditions.room', 'conditions.roomTemperature', 'conditions.roomHumidity'];
function putConstruction(design, constructionId) {
  const preset = newDesign(constructionId),
    paths = construction(constructionId).settings['conditions.room']
      ? [...TAKEN_FROM_PRESET, ...ROOM_SETTINGS]
      : TAKEN_FROM_PRESET;
  for (const path of paths) setPath(design, path, getPath(preset, path));
}

// ---------- layers ----------
// Position of the insulation layer with the most resistance, or -1
function mainInsulation(design) {
  let best = -1,
    most = 0;
  layersWithMaterials(design).forEach((l, i) => {
    if (l.m.ins && l.d / l.m.k > most) {
      most = l.d / l.m.k;
      best = i;
    }
  });
  return best;
}
const TYPICAL_THICKNESS = {
  Insulation: 100,
  Masonry: 100,
  Stone: 300,
  Concrete: 150,
  'Plaster and render': 15,
  Boards: 12.5,
  Timber: 20,
  'Metal and glass': 1,
  'Roofing and cladding': 5,
  'Floor finishes': 10,
};
const typicalThickness = m => (m.mem ? 0 : (TYPICAL_THICKNESS[m.cat] ?? 50));
// Membranes that can be the airtight layer when they are taped at laps, edges and pipes: { sealed: 1 } in the layer
const SEALABLE = ['vcl_pe', 'vcl_pe25', 'vcl_foil', 'vcl_br', 'vcl_smart', 'vcl_hv', 'dpm', 'liq', 'brm_air'];
// Changes the material of a layer. The thickness is kept unless the new material is of another kind.
function setLayerMaterial(design, index, id) {
  const layer = design.layers[index],
    before = material(layer.id, design),
    after = material(id, design);
  if (!!before.mem !== !!after.mem || !!before.air !== !!after.air) layer.d = typicalThickness(after);
  layer.id = id;
  if (!after.air) delete layer.airChanges;
  if (!after.ins) delete layer.bridged;
  if (!SEALABLE.includes(id)) delete layer.sealed;
}
const insertLayer = (design, index, id) =>
  design.layers.splice(index, 0, { id, d: typicalThickness(material(id, design)) });
function swapLayers({ layers }, a, b) {
  [layers[a], layers[b]] = [layers[b], layers[a]];
}
const TYPICAL_FRAME_SHARE = 0.15;
function changeLayer(design, index, property, value) {
  const layer = design.layers[index];
  if (property === 'bridged') {
    if (value) layer.bridged = 1;
    else delete layer.bridged;
    if (value && !design.frameShare && !isSteelFrame(design)) design.frameShare = TYPICAL_FRAME_SHARE;
  } else if (property === 'sealed') {
    if (value) layer.sealed = 1;
    else delete layer.sealed;
  } else layer[property] = toNumber(value, layer[property], ...LAYER_LIMITS[property]);
}

// ---------- the user's own materials ----------
// kind of the form: soil natural ground, min mineral, w1 solid timber, w2 wood-based panel, h plant fibre
const materialFlags = kind => ({
  min: kind === 'min' || kind === 'soil',
  soil: kind === 'soil' ? 1 : 0,
  wood: { w1: 1, w2: 2 }[kind] || 0,
  h: kind === 'h' ? 1 : 0,
});
function cleanMaterial(m) {
  const name = String(m.name || 'My material').slice(0, 80),
    mouldClass = Math.trunc(toNumber(m.sens, 2, 0, 3)),
    common = { id: m.id, name, cat: OWN_MATERIALS, sens: mouldClass };
  if (m.mem) return { ...common, mem: 1, sd: toNumber(m.sd, 1, 0.001, 5000) };
  const w80 = toNumber(m.w80, 5, 0.05, 300),
    wf = Math.max(toNumber(m.wf, 100, 1, 950), w80 * 1.6), // free saturation lies well above the 80 % value
    mu = toNumber(m.mu, 10, 1, 1e6),
    k = toNumber(m.k, 0.1, 0.002, 400),
    wood = +m.wood ? (+m.wood === 1 ? 1 : 2) : 0;
  return {
    ...common,
    rho: toNumber(m.rho, 500, 1, 12000),
    k,
    c: toNumber(m.c, 1000, 100, 5000),
    mu,
    muw: toNumber(m.muw, mu, 1, mu),
    w80,
    wf,
    A: toNumber(m.A, 0, 0, 3),
    por: Math.max(toNumber(m.por, 0.5, 0.001, 0.999), Math.min(0.999, wf / 1000 + 0.01)),
    ...(k < 0.1 ? { ins: 1 } : {}),
    ...(wood ? { wood } : {}),
    ...(wood || +m.h ? { h: 1 } : {}),
    ...(m.min ? { min: 1, mk: 8 } : {}),
    ...(m.soil ? { min: 1, soil: 1, mk: 0 } : {}),
  };
}

// ---------- designs from files and from earlier versions ----------
// Version 1 used short keys. Path in version 1, for each setting whose name or place changed:
const VERSION_1_PATHS = {
  element: 'el',
  preset: 'base',
  materials: 'mats',
  frameShare: 'frame',
  'bracket.type': 'bk',
  'bracket.density': 'bn',
  'bracket.loss': 'bx',
  'post.type': 'wp',
  'post.steel': 'wm',
  'post.spacing': 'ws',
  'post.loss': 'wx',
  'conditions.climate': 'c.clim',
  'conditions.altitude': 'c.alt',
  'conditions.designYear': 'c.shift',
  'conditions.orientation': 'c.ori',
  'conditions.tilt': 'c.tilt',
  'conditions.colour': 'c.sol',
  'conditions.exposure': 'c.expo',
  'conditions.drivingRain': 'c.rain',
  'conditions.rainLeak': 'c.wet',
  'conditions.coating': 'c.coat',
  'conditions.room': 'c.room',
  'conditions.roomTemperature': 'c.T',
  'conditions.roomHumidity': 'c.rh',
  'conditions.household.people': 'c.hh.n',
  'conditions.household.floorArea': 'c.hh.area',
  'conditions.household.laundryLoads': 'c.hh.dry',
  'conditions.household.gasCooking': 'c.hh.gas',
  'conditions.household.airChanges': 'c.hh.ach',
  'conditions.finish': 'c.fin',
  'conditions.weakSpot': 'c.junc',
  'conditions.airtightness': 'c.q50',
  'conditions.stackHeight': 'c.stack',
  'conditions.years': 'c.years',
  'conditions.startHumidity': 'c.f0',
  'conditions.startMonth': 'c.start',
  'conditions.useWeatherFile': 'c.epw',
};
function upgradeDesign(data) {
  if (data.version) return data;
  const design = { version: DESIGN_VERSION, id: data.id, name: data.name };
  design.layers = data.layers.map(({ vent, br, ...layer }) => ({ ...layer, airChanges: vent, bridged: br }));
  for (const [path, old] of Object.entries(VERSION_1_PATHS)) {
    const value = getPath(data, old);
    if (value !== undefined) setPath(design, path, value);
  }
  return design;
}
function cleanLayer(layer, materials) {
  if (!Object.hasOwn(materials, layer.id) && !Object.hasOwn(MATERIALS, layer.id))
    throw Error('Unknown material in the file: ' + String(layer.id).slice(0, 40));
  return {
    id: layer.id,
    d: toNumber(layer.d, 10, 0, LAYER_LIMITS.d[1]),
    ...(+layer.airChanges > 0 ? { airChanges: toNumber(layer.airChanges, 0, ...LAYER_LIMITS.airChanges) } : {}),
    ...(layer.bridged ? { bridged: 1 } : {}),
    ...(layer.sealed && SEALABLE.includes(layer.id) ? { sealed: 1 } : {}),
  };
}
// Rebuilds a design from known settings only, because the data may come from anywhere.
function cleanDesign(data) {
  if (!Array.isArray(data?.layers)) throw Error('This is not an analysis exported from this app.');
  const from = upgradeDesign(data);
  if (!Object.hasOwn(ELEMENTS, String(from.element))) throw Error('This is not an analysis exported from this app.');
  const materials = {};
  for (const m of Object.values(from.materials || {}).slice(0, MAX_OWN_MATERIALS))
    if (/^u_\w+$/.test(m.id)) materials[m.id] = cleanMaterial(m);
  const design = {
    version: DESIGN_VERSION,
    id: /^[\w-]{4,40}$/.test(from.id) ? from.id : newId(),
    preset: construction(from.preset)?.id ?? null,
    materials,
    layers: from.layers.slice(0, MAX_LAYERS).map(l => cleanLayer(l, materials)),
  };
  for (const path in SETTINGS) setPath(design, path, cleanSetting(path, getPath(from, path), defaultOf(path, design)));
  return design;
}

// ---------- input for the engine ----------
const AIR_HEIGHT = 2.4; // ceiling height assumed for a home, m
// Water released in a home, kg a day: people, cooking and bathing, drying clothes
const householdMoisture = h => h.people * 1.4 + (h.gasCooking ? 3.4 : 2.4) + (h.laundryLoads * 5.1) / 7;
// Highest of the BS EN 15026 loads, and steps up for the other room models
const HIGH_LOAD_LOWEST = ROOMS.high.lo,
  HIGH_LOAD_HOUSEHOLD = 1.5,
  HIGHEST_CLASS = 5,
  HIGH_LOAD_HUMIDITY = 10;
// The room climate with a high moisture load: { change, text }, or null if the room already has the highest one
function highLoad({ conditions: { room, roomHumidity } }) {
  const { mode, lo, cls } = ROOMS[room];
  if (mode === 'en')
    return lo < HIGH_LOAD_LOWEST
      ? {
          change: { lo: HIGH_LOAD_LOWEST },
          text: 'the high moisture load of BS EN 15026: crowded, with little ventilation',
        }
      : null;
  if (mode === 'class')
    return cls < HIGHEST_CLASS ? { change: { cls: cls + 1 }, text: `one humidity class up, class ${cls + 1}` } : null;
  if (mode === 'bal') return { change: { more: HIGH_LOAD_HOUSEHOLD }, text: 'half as much moisture again' };
  const rh = Math.min(roomHumidity + HIGH_LOAD_HUMIDITY, 99);
  return rh > roomHumidity ? { change: { rh }, text: `${formatNumber(rh)}% humidity instead of ${formatNumber(roomHumidity)}%` } : null; // prettier-ignore
}
const isHighLoad = design => design.conditions.moistureLoads === 'high' && !!highLoad(design);
function roomClimate(design) {
  const { room, roomTemperature, roomHumidity, household } = design.conditions,
    { more = 1, ...high } = isHighLoad(design) ? highLoad(design).change : {},
    climate = { ...ROOMS[room], T: roomTemperature, rh: roomHumidity, ...high };
  if (climate.mode !== 'bal') return climate;
  return {
    ...climate,
    G: householdMoisture(household) * more,
    V: household.floorArea * AIR_HEIGHT,
    ach: household.airChanges,
    float: 1,
  };
}
// ---------- soil ----------
const USUAL_SOIL = { id: 'soil', d: 500 }; // as thick as BS EN ISO 13370 has it for simulations
const LEAST_WALL_IN_GROUND = 0.3; // m
const soilLayers = design => HX.soilCount(layersWithMaterials(design));
const lacksSoil = design => isOnGround(design) && !soilLayers(design);
const addSoil = design => design.layers.unshift({ ...USUAL_SOIL });
function groundInput(design) {
  if (!isOnGround(design) || !soilLayers(design)) return null;
  const { place, moisture, depth, area, perimeter } = design.conditions.ground,
    metres = depth ?? usualGroundDepth(design);
  return {
    humidity: GROUND_MOISTURE[moisture].humidity,
    depth: isBasementWall(design) ? Math.max(metres, LEAST_WALL_IN_GROUND) : metres,
    area,
    perimeter,
    place: place === 'two' ? null : place,
  };
}
// Temperature factor of the coldest place to check: the weak spot that the user chose, or colder if a bracket or post is
// worse. 0 if there is nothing to check. A chimney stack is a place of its own.
function weakSpotFactor(design, wall) {
  let chosen = design.conditions.weakSpot;
  if (chosen === BEHIND_FURNITURE) chosen = (wall.R + wall.Rse) / (wall.R + wall.Rse + 1);
  const behindBridges = Math.min(1, ...wall.bridges.filter(b => b.id !== chimney.id).map(b => b.factor ?? 1));
  if (chosen > 0) return Math.min(chosen, behindBridges, wall.factor);
  return behindBridges < 1 ? behindBridges : 0;
}
// weatherFile: hourly year that the user loaded, or null. extra: engine options such as years, refine and substeps
function engineInput(design, weatherFile, extra) {
  const c = design.conditions,
    element = ELEMENT(design),
    climate = climateOf(design),
    weather = c.useWeatherFile && weatherFile ? weatherFile : null,
    rain = DRIVING_RAIN[c.drivingRain],
    exposure = EXPOSURES[c.exposure].factor,
    coating = COATINGS[c.coating],
    finish = FINISHES[c.finish];
  const input = {
    layers: layersWithMaterials(design),
    flow: element.flow,
    tilt: c.tilt,
    outside: element.outside,
    azimuth: ORIENTATIONS[c.orientation].azimuth,
    climate,
    weather,
    altitude: c.altitude,
    shift: weather ? 0 : DESIGN_YEARS[c.designYear].shift,
    start: c.startMonth ?? heatingSeasonStart(weather || climate),
    years: c.years,
    airtightness: c.airtightness,
    frameShare: design.frameShare,
    stackHeight: c.stackHeight,
    loft: design.element === 'loft',
    leakPercent: c.rainLeak,
    rainShare: element.tilt > 60 ? rain.deposition * rain.share * exposure : 1,
    windRainShare: rain.deposition * exposure, // with a weather file the hourly wind direction replaces the mean share
    rainUptake: coating.uptake,
    coatingSd: coating.sd,
    absorptance: SURFACE_COLOURS[c.colour].absorptance,
    finishSd: finish.sd,
    finishClass: finish.mouldClass,
    startHumidity: c.startHumidity / 100,
    ground: groundInput(design),
    indoor: roomClimate(design),
    bridges: bridgeInputs(design),
    studs: studInput(design),
  };
  const wall = HX.steady(input);
  input.weakSpotFactor = weakSpotFactor(design, wall);
  input.chimneyFactor = effectOf(chimney, wall)?.factor ?? 0;
  return Object.assign(input, extra);
}
