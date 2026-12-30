// ---------- the conditions that a design is tested in ----------
// By default a design is simulated facing north, east, south and west, each with a normal and a high indoor moisture load.
// The pages show one case at a time. It starts with the worst.
// A floor or wall against soil has places instead of directions: the edge and the middle, or the top and the foot.
//   case   { id, direction, place, load, design, analysis, studs }
//          design    copy of the design in use that has this direction or place and load only
//          studs     null, 'waiting', 'running' or 'failed'. The result is in analysis.result.studs
const TESTED_DIRECTIONS = ['N', 'E', 'S', 'W'];
const LOAD_NAMES = { normal: 'Normal', high: 'High' };
const LEAST_TILT = 5; // degrees. Below it the direction makes no difference
const hasDirection = design => !ELEMENT(design).outside && design.conditions.tilt >= LEAST_TILT;

function directionsOf(design) {
  if (!hasDirection(design)) return [null];
  return design.conditions.directions === 'four' ? TESTED_DIRECTIONS : [design.conditions.orientation];
}
function loadsOf(design) {
  const { moistureLoads } = design.conditions;
  if (!highLoad(design)) return ['normal'];
  return moistureLoads === 'both' ? ['normal', 'high'] : [moistureLoads];
}
function placesOf(design) {
  if (!isOnGround(design) || lacksSoil(design)) return [null];
  const { place } = design.conditions.ground;
  return place === 'two' ? ['cold', 'deep'] : [place];
}
const groundPlaceName = (place, design) => GROUND_PLACES[place].of[+isBasementWall(design)];
function casesOf(design) {
  const sites = directionsOf(design).flatMap(direction => placesOf(design).map(place => ({ direction, place })));
  return loadsOf(design).flatMap(load =>
    sites.map(({ direction, place }) => {
      const copy = clone(design);
      Object.assign(copy.conditions, { directions: 'one', moistureLoads: load });
      if (direction) copy.conditions.orientation = direction;
      if (place) copy.conditions.ground.place = place;
      return {
        id: `${direction || place || 'any'}-${load}`,
        direction,
        place,
        load,
        design: copy,
        analysis: null,
        studs: null,
      };
    }),
  );
}
// "facing north, high indoor moisture"
const caseName = ({ direction, place, load, design }) =>
  [
    place && `${groundPlaceName(place, design).toLowerCase()} of the ${isBasementWall(design) ? 'wall' : 'floor'}`,
    direction && `facing ${ORIENTATIONS[direction].name.toLowerCase()}`,
    `${load} indoor moisture`,
  ]
    .filter(Boolean)
    .join(', ');

const directionsText = design =>
  directionsOf(design).length > 1 ? DIRECTION_CHOICES.four.name : ORIENTATIONS[design.conditions.orientation].name;
const loadsText = design => {
  const loads = loadsOf(design);
  return loads.length > 1 ? 'Normal and high moisture' : `${LOAD_NAMES[loads[0]]} moisture only`;
};

const shownCase = () => state.cases?.find(c => c.id === state.shownCase) || state.cases?.[0] || null;
const isPending = ({ studs }) => studs === 'waiting' || studs === 'running';
const isChecking = () => !!state.cases?.some(isPending);

// Worst first: by the verdict, then by condensation, then by the score of the other risks
function compareCases(a, b) {
  const [x, y] = [a.analysis, b.analysis];
  return (
    SEVERITY[y.judgement.status] - SEVERITY[x.judgement.status] ||
    compareRisk(condensationOf(y).shown, condensationOf(x).shown) ||
    y.judgement.score - x.judgement.score
  );
}
const byRisk = cases => [...cases].sort(compareCases);
const worstCase = cases => byRisk(cases)[0];

// Shows a case, and in its charts the position that the user chose or else the worst
function showCase(id) {
  if (id !== state.shownCase) Object.assign(state, { fixes: null, gridCheck: null }); // they belong to one case
  state.shownCase = id;
  const { result, design } = state.analysis,
    kept = result.positions.findIndex(p => positionKey(p, design) === state.chosenPosition);
  state.position = kept >= 0 ? kept : worstPosition(result);
}
// Shows the case that the user chose if it is among them, or else the worst
function setCases(cases) {
  Object.assign(state, { cases, stale: false });
  showCase(cases.some(c => c.id === state.chosenCase) ? state.chosenCase : worstCase(cases).id);
}
// The worst case is followed again once the user goes back to it
function chooseCase(id) {
  state.chosenCase = id === worstCase(state.cases).id ? null : id;
  showCase(id);
}
