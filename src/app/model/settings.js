// ---------- every setting of a design ----------
// One entry for each setting, by its path in the design. New designs, imported files, form fields and edits all read it.
//   label, unit, help   shown beside the field. help can be a function of the design
//   default             value for a new design, or a function of the design
//   choices             table from data.js that holds the allowed keys
//   min, max, step      limits of a number. integer: whole numbers only. optional: may be empty (null)
//   maxLength           text of up to this many characters. placeholder: shown while it is empty
//   options             [value, name] pairs offered for a number. Other values within the limits are kept
//   also                extra allowed value that is not a number
//   optionLabel         text of one choice, if it is not just the name. groupOf: heading in the list
//   ownLabel            text for a number that is not among the options
//   effect              what else changes when the user changes the setting
const ELEMENT = design => ELEMENTS[design.element];
const usualStuds = ({ element, stud }) =>
  STUD_MATERIALS[stud.material][['wall', 'bwall'].includes(element) ? 'wall' : 'other'];
const isOutdoorWall = design => ELEMENT(design).tilt > 60 && !ELEMENT(design).outside;
const isOnGround = design => ELEMENT(design).outside === 'ground';
const isBasementWall = design => isOnGround(design) && ELEMENT(design).tilt > 60;
const usualGroundDepth = design => (isBasementWall(design) ? 2.4 : 0); // m
const CLIMATE_CHOICES = Object.fromEntries(CLIMATES.map(c => [c.name, c]));
const climateOf = design => CLIMATE_CHOICES[design.conditions.climate] || CLIMATES[0];

function climateSummary(design) {
  const c = climateOf(design),
    coldest = Math.min(...c.temperature),
    yearlyRain = mean(c.rain) * DAYS;
  return `Weather station: ${c.station}, ${c.altitude} m. Yearly mean ${formatNumber(mean(c.temperature), 1)} °C, coldest month ${formatNumber(coldest, 1)} °C, rain ${formatNumber(yearlyRain)} mm.`;
}
function useRoomClimate(design) {
  const { T, rh } = ROOMS[design.conditions.room];
  design.conditions.roomTemperature = T;
  if (rh) design.conditions.roomHumidity = rh;
}

const SETTINGS = {
  location: {
    label: 'Location',
    help: 'Where it is in the building.',
    placeholder: 'North wall, ground floor',
    default: '',
    maxLength: 80,
  },
  shortName: { label: 'Short name', help: 'As on the drawings.', placeholder: 'EW1', default: '', maxLength: 20 },
  name: { label: 'Build-up name', help: 'What it is made of.', default: 'Untitled', maxLength: 120 },
  element: {
    label: 'Element',
    default: 'wall',
    choices: ELEMENTS,
    effect: design => (design.conditions.tilt = ELEMENT(design).tilt),
  },
  frameShare: {
    label: 'Timber share of the insulated layer',
    unit: '%',
    percent: true, // stored as 0 to 1
    help: 'For the U-value. Includes plates and noggins, so it is more than the studs alone. Typical UK walls 15%, roofs 8 to 10%, floors 10 to 12%.',
    default: 0,
    min: 0,
    max: 0.5,
    step: 0.01,
  },
  'stud.material': {
    label: 'Studs, rafters or joists',
    help: design => STUD_MATERIALS[design.stud.material].hint,
    // before version 12 a share of 1% stood for steel
    default: ({ frameShare }) => (frameShare > 0 && frameShare <= 0.01 ? 'steel' : 'timber'),
    choices: STUD_MATERIALS,
    effect(design) {
      Object.assign(design.stud, usualStuds(design));
      if (!isSteelFrame(design) && design.frameShare <= 0.01) design.frameShare = TYPICAL_FRAME_SHARE;
    },
  },
  'stud.width': {
    label: 'Width of each one',
    unit: 'mm',
    help: design =>
      isSteelFrame(design)
        ? 'Width of the flange, the side that touches the board.'
        : 'The side that touches the board.',
    default: design => usualStuds(design).width,
    min: 20,
    max: 300,
  },
  'stud.thickness': {
    label: 'Steel thickness',
    unit: 'mm',
    help: 'Infill walls usually have 1.2 to 1.6 mm studs, up to 3.2 mm where loads are high.',
    default: 1.6,
    min: 0.4,
    max: 6,
    step: 0.1,
  },
  'stud.spacing': {
    label: 'Spacing, centre to centre',
    unit: 'mm',
    help: 'Usually 400 or 600 mm.',
    default: design => usualStuds(design).spacing,
    min: 100,
    max: 2000,
  },

  'bracket.type': {
    label: 'Helping hand brackets (cladding brackets through the insulation)',
    help: design => BRACKETS[design.bracket.type].hint,
    default: 'none',
    choices: BRACKETS,
    optionLabel: (b, key) => (b.loss && key !== 'own' ? `${b.name}, ${b.loss} W/K` : b.name),
  },
  'bracket.density': {
    label: 'Brackets per square metre',
    help: 'Usually 1.5 to 4. Take it from the cladding supplier’s layout.',
    default: 2,
    min: 0.2,
    max: 12,
    step: 0.1,
  },
  'bracket.loss': {
    label: 'Heat loss of one bracket, χ',
    unit: 'W/K',
    default: BRACKETS.own.loss,
    min: 0,
    max: 1,
    step: 0.001,
  },

  'post.type': {
    label: 'Wind posts',
    help: design => POSTS[design.post.type].hint,
    default: 'none',
    choices: POSTS,
  },
  'post.steel': {
    label: 'Post material',
    help: 'Stainless steel is usual in outside walls. Carbon steel conducts about three times as much.',
    default: 'ss',
    choices: POST_STEELS,
  },
  'post.spacing': {
    label: 'Distance between posts',
    unit: 'm',
    help: 'Take it from the structural engineer’s layout. 3 m is only a starting point.',
    default: 3,
    min: 0.5,
    max: 20,
    step: 0.1,
  },
  'post.loss': {
    label: 'Heat loss of one metre of post, ψ',
    unit: 'W/mK',
    default: 0.1,
    min: 0,
    max: 2,
    step: 0.01,
  },

  'chimney.type': {
    label: 'Chimney stack through the ceiling or roof',
    help: design => CHIMNEYS[design.chimney.type].hint,
    default: 'none',
    choices: CHIMNEYS,
  },
  'chimney.position': {
    label: 'Where the stack stands',
    help: design => CHIMNEY_POSITIONS[design.chimney.position].hint,
    default: 'free',
    choices: CHIMNEY_POSITIONS,
  },
  'chimney.masonry': { label: 'What the stack is built of', default: 'brick_f', choices: CHIMNEY_MASONRY },
  'chimney.flues': {
    label: 'Flues side by side',
    help: 'Count the chimney pots on the roof. Usually one for each fireplace.',
    default: 1,
    min: 1,
    max: 8,
    integer: true,
  },
  'chimney.flueSize': {
    label: 'Width of each flue',
    unit: 'mm',
    help: 'Taken as square. Old brick flues are usually about 225 mm.',
    default: 225,
    min: 100,
    max: 900,
  },
  'chimney.wall': {
    label: 'Thickness of the masonry around each flue',
    unit: 'mm',
    help: 'Usually half a brick, about 100 mm. Stone stacks are thicker.',
    default: 100,
    min: 40,
    max: 700,
  },
  'chimney.breastHeight': {
    label: 'Height of the chimney breast in heated rooms',
    unit: 'm',
    help: 'Outdoor air cools it all the way up. Add up the storeys.',
    default: 2.4,
    min: 0.5,
    max: 15,
    step: 0.1,
  },
  'chimney.gap': {
    label: 'Strip without insulation around the stack',
    unit: 'mm',
    help: '0 if the insulation fits tightly against the brickwork. If the flue is in use, only non-combustible insulation may touch it.',
    default: 0,
    min: 0,
    max: 500,
  },
  'chimney.wrapThickness': {
    label: 'Insulation around the stack in the loft',
    unit: 'mm',
    help: 'Mineral wool turned up against the stack. 0 for none.',
    default: 0,
    min: 0,
    max: 300,
  },
  'chimney.wrapHeight': {
    label: 'Height of that insulation above the ceiling insulation',
    unit: 'mm',
    default: 600,
    min: 50,
    max: 2000,
  },
  'chimney.roofArea': {
    label: 'Area of this ceiling or roof for each stack',
    unit: 'm²',
    help: 'Spreads the heat loss over the U-value.',
    default: 50,
    min: 2,
    max: 5000,
  },

  'conditions.climate': {
    label: 'Location',
    help: climateSummary,
    default: 'London',
    choices: CLIMATE_CHOICES,
    groupOf: c => c.country,
    effect: design => (design.conditions.useWeatherFile = false),
  },
  'conditions.designYear': {
    label: 'Weather year',
    help: 'BS EN 15026 asks for a severe year, met about once in ten years. Use the cold year for winter moisture, the warm year for summer condensation and air-conditioned rooms.',
    default: 'cold',
    choices: DESIGN_YEARS,
  },
  'conditions.altitude': {
    label: 'Site altitude',
    unit: 'm',
    help: 'Leave empty to use the weather station altitude. Each 100 m higher is about 0.65 °C colder.',
    placeholder: design => climateOf(design).altitude,
    default: null,
    min: -400,
    max: 5000,
    optional: true,
  },
  'conditions.useWeatherFile': { default: false, flag: true },

  'conditions.directions': {
    label: 'Directions to test',
    help: 'Sun differs with the direction. The driving rain setting is used for each of them, unless a weather file gives the hourly wind direction.',
    default: 'four',
    choices: DIRECTION_CHOICES,
  },
  'conditions.orientation': { label: 'Direction it faces', default: 'SW', choices: ORIENTATIONS },
  'conditions.tilt': { label: 'Roof pitch', unit: '°', default: design => ELEMENT(design).tilt, min: 0, max: 90 },
  'conditions.colour': {
    label: 'Outer surface colour',
    help: 'Dark surfaces warm up more and dry faster.',
    default: design => (design.element === 'wall' ? 'mid' : 'dark'),
    choices: SURFACE_COLOURS,
  },
  'conditions.exposure': {
    label: 'Shelter',
    help: design => EXPOSURES[design.conditions.exposure].hint,
    default: 'normal',
    choices: EXPOSURES,
  },
  'conditions.drivingRain': {
    label: 'Driving rain',
    help: design => DRIVING_RAIN[design.conditions.drivingRain].hint,
    default: 'some',
    choices: DRIVING_RAIN,
  },
  'conditions.coating': {
    label: 'Outer treatment',
    help: 'Paint or water repellent on the outermost layer.',
    default: 'none',
    choices: COATINGS,
  },
  'conditions.rainLeak': {
    label: 'Rain getting past the cladding',
    help: 'A stress test for leaky joints and window corners. 1% is the usual design assumption where there is no drained cavity.',
    default: 0,
    min: 0,
    max: 10,
    options: [
      [0, 'None'],
      [0.5, '0.5% of driving rain'],
      [1, '1% of driving rain'],
      [2, '2% of driving rain'],
    ],
    ownLabel: value => `${value}% of driving rain`,
  },

  'conditions.ground.place': {
    label: 'Places to test',
    help: 'The edge of a floor and the top of a basement wall lose more heat to the open air. Each is half a metre wide.',
    default: 'two',
    choices: GROUND_PLACES,
  },
  'conditions.ground.moisture': {
    label: 'Moisture of the ground',
    help: design => GROUND_MOISTURE[design.conditions.ground.moisture].hint,
    default: 'moist',
    choices: GROUND_MOISTURE,
  },
  'conditions.ground.depth': {
    label: 'Depth below the ground outside',
    unit: 'm',
    help: design =>
      isBasementWall(design)
        ? 'Height of the wall that has soil against it.'
        : 'Of the floor. Leave empty for a floor level with the ground.',
    placeholder: design => usualGroundDepth(design),
    default: null,
    min: 0,
    max: 20,
    step: 0.1,
    optional: true,
  },
  'conditions.ground.area': {
    label: 'Area of the whole ground floor',
    unit: 'm²',
    help: 'The middle of a large floor loses less heat.',
    default: 50,
    min: 2,
    max: 100000,
  },
  'conditions.ground.perimeter': {
    label: 'Length of its edge along outside walls',
    unit: 'm',
    help: 'Leave out walls to a heated neighbour.',
    default: 28,
    min: 1,
    max: 10000,
  },

  'conditions.room': {
    label: 'Room use',
    help: design => ROOMS[design.conditions.room].hint,
    default: 'medium5',
    choices: ROOMS,
    groupOf: r => r.group,
    effect: useRoomClimate,
  },
  'conditions.moistureLoads': {
    label: 'Indoor moisture to test',
    help: design => {
      const high = highLoad(design);
      return high
        ? `Normal is the room use as chosen. High is ${high.text}.`
        : 'This room use already has the highest moisture load, so it is the only one tested.';
    },
    default: 'both',
    choices: MOISTURE_CHOICES,
  },
  'conditions.roomTemperature': { label: 'Heating temperature', unit: '°C', default: 20, min: -30, max: 45 },
  'conditions.roomHumidity': { label: 'Relative humidity', unit: '%', default: 50, min: 1, max: 99 },
  'conditions.household.people': { label: 'People living here', default: 3, min: 1, max: 30 },
  'conditions.household.floorArea': { label: 'Floor area', unit: 'm²', default: 85, min: 10, max: 5000 },
  'conditions.household.laundryLoads': {
    label: 'Loads of washing dried indoors a week',
    help: 'Each load releases about 5 litres.',
    default: 3,
    min: 0,
    max: 60,
  },
  'conditions.household.gasCooking': {
    label: 'Cooking',
    default: 0,
    min: 0,
    max: 1,
    integer: true,
    options: [
      [0, 'Electric'],
      [1, 'Gas'],
    ],
  },
  'conditions.household.airChanges': {
    label: 'Ventilation',
    default: 0.5,
    min: 0.05,
    max: 20,
    options: [
      [0.3, 'Poor: vents shut, no fans'],
      [0.5, 'Basic: trickle vents, fans now and then'],
      [0.8, 'Good: fans running continuously'],
      [1, 'Very good: heat-recovery ventilation'],
    ],
    ownLabel: value => `${value} air changes an hour`,
  },
  'conditions.finish': {
    label: 'Room-side finish',
    help: 'Affects drying to the room and how easily mould feeds on the surface.',
    default: 'std',
    choices: FINISHES,
  },

  'conditions.weakSpot': {
    label: 'Coldest surface to check',
    help: 'The temperature factor f says how warm the surface is between outdoors (0) and indoors (1). Values are typical. The Junctions page works it out for your own build-ups.',
    default: 0.75,
    min: BEHIND_FURNITURE,
    max: 1,
    step: 0.01,
    options: WEAK_SPOTS.map(w => [w.factor, w.factor > 0 ? `${w.name}, f = ${w.factor}` : w.name]),
    ownLabel: value => `Own value, f = ${value}`,
  },
  'conditions.airtightness': {
    label: 'Airtightness',
    help: 'Room air leaking into the construction carries far more moisture than diffusion.',
    default: 5,
    min: 0,
    max: 30,
    options: Object.entries(AIRTIGHTNESS).map(([q50, a]) => [+q50, a.name]),
    ownLabel: value => `q50 = ${value}`,
  },
  'conditions.stackHeight': {
    label: 'Height of heated space',
    unit: 'm',
    help: 'Warm air pushes harder at the top of tall spaces. A two-storey house is about 5 m.',
    default: 5,
    min: 1,
    max: 200,
  },

  'conditions.years': {
    label: 'Length',
    default: 'auto',
    also: 'auto',
    min: 1,
    max: 20,
    integer: true,
    options: [
      ['auto', 'Until the water settles (3 to 10 years)'],
      [1, '1 year'],
      ...[3, 5, 10, 20].map(n => [n, `${n} years`]),
    ],
    ownLabel: value => `${value} years`,
  },
  'conditions.startHumidity': {
    label: 'Starting humidity in the materials',
    default: 80,
    min: 20,
    max: 99,
    options: [
      [60, '60%, dry existing building'],
      [80, '80%, normal start'],
      [95, '95%, damp from construction'],
      [99, '99%, wet, just built or flooded'],
    ],
    ownLabel: value => `${value}%`,
  },
  'conditions.startMonth': {
    label: 'Starting month',
    default: null, // month before the heating season, see startMonthOf()
    min: 0,
    max: 11,
    integer: true,
    optional: true,
    options: design => [
      ['', `${MONTHS[heatingSeasonStart(climateOf(design))]} (default)`],
      ...MONTHS.map((month, i) => [i, month]),
    ],
  },
};
const heatingSeasonStart = place => (place.latitude >= 0 ? 9 : 3);

const defaultOf = (path, design) => {
  const value = SETTINGS[path].default;
  return typeof value === 'function' ? value(design) : value;
};
// A value that the setting allows: the given one, held within the limits, or the fallback if it makes no sense
function cleanSetting(path, value, fallback) {
  const s = SETTINGS[path];
  if (s.maxLength) return String(value ?? '').trim().slice(0, s.maxLength) || fallback; // prettier-ignore
  if (s.flag) return !!value;
  if (s.choices) return Object.hasOwn(s.choices, String(value)) ? String(value) : fallback;
  if (s.also && value === s.also) return value;
  if (s.optional && (value == null || value === '')) return null;
  const number = toNumber(value, fallback, s.min, s.max);
  return s.integer && typeof number === 'number' ? Math.trunc(number) : number;
}
// What a form field does. Text that makes no sense leaves the setting as it was.
function changeSetting(design, path, text) {
  const s = SETTINGS[path],
    current = s.maxLength ? s.default : getPath(design, path),
    value = s.percent && text !== '' ? text / 100 : text;
  setPath(design, path, cleanSetting(path, value, current));
  s.effect?.(design);
}
