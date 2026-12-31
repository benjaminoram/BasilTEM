// ---------- airspaces and insulation that are part of a floor, roof or wall, in the live panel ----------
// A floor that goes on between rooms is no plain part of the detail by itself, see engine/spaces.js. So the user can select a shape in
// it, such as the airspace between the joists, and say so. detail.spaces keeps the ids of these shapes, panel.spaces what the engine
// found for them. The joists themselves are kept as those of any other element, see panel-studs.js
const MAX_SPACES = 60;
const cleanSpaces = data => (Array.isArray(data) ? [...new Set(data.filter(id => ['number', 'string'].includes(typeof id)))].slice(0, MAX_SPACES) : []); // prettier-ignore
const isSpacePiece = ({ id }) => !!panel.detail?.spaces.includes(id);
// Shapes that joists can stand in: airspaces, also those of a type that names no material, and insulation
const canBeSpace = ({ material }) => !material || (material.k > 0 && canHoldStuds(material));
// Whether shapes are wider than high, as a floor is
function areLevel(ids) {
  const spans = panel.pieces.filter(({ id }) => ids.includes(id)).map(({ points }) => {
    const [x, y] = [0, 1].map(axis => points.filter((_, n) => n % 2 === axis));
    return [x, y].map(list => Math.max(...list) - Math.min(...list));
  }); // prettier-ignore
  return !panel.detail.plan && spans.every(([width, height]) => width >= height);
}
// What the engine found for these shapes: { elements, problem }
function foundForSpaces(ids) {
  const own = panel.spaces.filter(({ id }) => ids.includes(id));
  return {
    elements: [...new Set(own.flatMap(({ elements }) => elements))],
    problem: own.find(({ problem }) => problem)?.problem ?? null,
  };
}
// The key for studs in the layer of an element that these shapes are, or null
function studsKeyFor({ layers }, ids) {
  const { regions } = panel.layout,
    outlines = panel.pieces.filter(({ id }) => ids.includes(id)).map(({ points }) => middleOfShape(points)),
    index = layers.findIndex(layer => idsOf(layer).some(id => ids.includes(id)) || layer.regions.some(n => outlines.some(at => HX.isInRegion(regions[n], at)))); // prettier-ignore
  return studChoices(layers).find(({ from, to }) => from === index && to === index)?.key ?? null;
}
const middleOfShape = points => HX.outlineOfSpace({ points }).at;
// Counts shapes as part of a floor, roof or wall, with the usual joists in them unless it has some
function addSpaces(detail, ids) {
  detail.spaces = cleanSpaces([...detail.spaces, ...ids]);
  // air there that was named before is still air now
  const outlines = panel.pieces.filter(({ id, material }) => ids.includes(id) && !material);
  detail.airs = detail.airs.filter(({ at }) => !outlines.some(({ points }) => HX.isInOutline(points, at)));
  readForPanel(panel.drawing);
  for (const n of foundForSpaces(ids).elements) {
    const element = panel.layout.elements[n],
      key = studsKeyFor(element, ids);
    // joists stand in the floor, not in the void below it
    if (key && key !== studKeys(element.layers)[element.void?.at] && !studsOf(element, detail))
      chooseStuds(detail, n, key);
  }
}
// The shapes are no longer said to be part of anything, and the joists in them go
function removeSpaces(detail, ids) {
  const elements = foundForSpaces(ids).elements.map(n => panel.layout.elements[n]),
    gone = elements
      .filter(element => element.side === 'middle' || studsOf(element, detail)?.layer === studsKeyFor(element, ids))
      .map(element => studsOf(element, detail));
  detail.studs = detail.studs.filter(studs => !gone.includes(studs));
  detail.spaces = detail.spaces.filter(id => !ids.includes(id));
}
