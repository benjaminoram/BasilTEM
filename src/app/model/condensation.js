// ---------- condensation month by month ----------
// Counted in the final year at each assessed place, as the hours in which the air there is saturated (engine: SATURATED).
const LIKELY_HOURS = 24; // hours in a month from which condensation counts as likely

function hoursByMonth({ wet }, startMonth) {
  const months = Array(12).fill(0);
  finalYear(wet).forEach((hours, day) => (months[monthOfDay(startMonth, day)] += hours));
  return months;
}
// Places that are for information only in the mould check do not count, except the back of an outer skin such as sheet steel:
// nothing there feeds mould, but water runs off it. Masonry skins stay out because rain wets them anyway, and so does foam
// bonded to metal, which leaves no space for water. But where the insulation does collect water, its faces count too: the
// verdict names that water, and this has to agree with it.
const isBondedFoam = (a, b) => a.tight && b.ins && b.mu >= 30;
function countsForCondensation({ info, left, right }, design, isWet) {
  if (!info || isWet(left) || isWet(right)) return true;
  if (left !== 0 || right == null) return false;
  const [skin, behind] = [left, right].map(i => material(design.layers[i].id, design));
  return !skin.min && !isBondedFoam(skin, behind) && !isBondedFoam(behind, skin);
}
const isAtBoth = ({ kind }) => kind === 'junction' || kind === 'chimney'; // cold spots apart from the studs
// How wet a group of places gets: { places: [{ position, hours by month, total }], likelyMonths, worst, peakRH }
function riskOf(positions, startMonth) {
  const places = positions.map(position => {
      const hours = hoursByMonth(position, startMonth);
      return { position, hours, total: hours.reduce((a, b) => a + b, 0), peakRH: Math.max(...finalYear(position.RH)) };
    }),
    likely = MONTHS.map((_, month) => places.some(p => p.hours[month] >= LIKELY_HOURS));
  return {
    places,
    likely,
    likelyMonths: likely.filter(Boolean).length,
    worst: places.reduce((a, p) => (p.total - a.total || p.peakRH - a.peakRH) > 0 ? p : a), // prettier-ignore
  };
}
// Above 0 if a is worse than b
const compareRisk = (a, b) =>
  a.likelyMonths - b.likelyMonths || a.worst.total - b.worst.total || a.worst.peakRH - b.worst.peakRH;

const knownRisks = new WeakMap(); // by result, which a stud check replaces
// { between, beside, line, shown }. between: the plain area. beside: along a stud, or null. line: 'beside' or 'between',
// the one with the higher risk. shown: every place on that line, with the cold spots elsewhere
function condensationOf({ design, result }) {
  if (knownRisks.has(result)) return knownRisks.get(result);
  const { positions, startMonth, studs } = result,
    isWet = i => i != null && waterHeld(result, design, i) > DRIPS,
    counted = positions.filter(p => countsForCondensation(p, design, isWet)),
    cold = counted.filter(isAtBoth),
    plain = counted.filter(p => !isAtBoth(p) && !isStudPlace(p)),
    along = studs
      ? [studs.wettest, ...studs.places.slice(1).filter(p => countsForCondensation(p, design, isWet))]
      : null,
    between = riskOf(plain, startMonth),
    beside = along && riskOf(along, startMonth),
    line = beside && compareRisk(beside, between) >= 0 ? 'beside' : 'between',
    risk = { between, beside, line, shown: riskOf([...(line === 'beside' ? along : plain), ...cold], startMonth) };
  knownRisks.set(result, risk);
  return risk;
}
// "November to March" or "June, and October to February", for twelve true or false values
function monthRanges(marked) {
  if (marked.every(Boolean)) return 'every month';
  const ranges = [];
  marked.forEach((on, month) => {
    if (!on || marked[(month + 11) % 12]) return;
    let last = month;
    while (marked[(last + 1) % 12]) last = (last + 1) % 12;
    ranges.push(last === month ? MONTHS[month] : `${MONTHS[month]} to ${MONTHS[last]}`);
  });
  return ranges.join(', and ');
}
// Depth of a place in the construction, m from the outside. rows: the cells, spans: of the layers
function depthOf({ kind, left, depth }, { cells, spans }, design) {
  if (kind === 'studFace') return spans[HX.studZone(layersWithMaterials(design)).first][0] + depth / 1000;
  if (kind === 'studOutside' || kind === 'studInside' || kind === 'interface') return spans[left][1];
  return cells.at(-1).x + cells.at(-1).dx / 2;
}
