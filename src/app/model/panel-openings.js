// ---------- doors and windows of the walls in basilcad ----------
// basilcad tells where the walls of a detail have doors and windows: drawing.openings, [{ line: [[x, y], [x, y]], points: [[x, y], ...] }]
// in mm. line: along the middle of the wall, from one side of the opening to the other. points: its convex outline, as deep as the
// wall and cut off at the edge of the detail.
// Each is closed right across with a band that is left out of the calculation like a frame, so that it always keeps the air on its two
// sides apart and goes on past a side where the detail cuts through it. A cavity between the leaves of the wall is closed at each side of
// the opening too, or it would count as open air. Openings that nobody told of are found by engine/openings.js.
const OPENING_BAND = 60, // mm, as thick as a frame
  INTO_LEAF = 10, // mm that what closes a cavity goes on into the wall
  MAX_OPENINGS = 100,
  MAX_OPENING_CORNERS = 20,
  SPANS_OPENING = 0.9; // share of its length that drawn frames and glass have to cover to be the whole window

const isOpening = opening =>
  [opening?.line, opening?.points].every(list => Array.isArray(list) && list.every(isPair)) &&
  opening.line.length === 2 &&
  Math.hypot(opening.line[1][0] - opening.line[0][0], opening.line[1][1] - opening.line[0][1]) > 1 &&
  opening.points.length >= 3 &&
  opening.points.length <= MAX_OPENING_CORNERS;

// The bands as shapes of the detail: [{ name, k, cat, points }]. shapes: the other ones, among them any drawn frames and glass
function bandsOfOpenings(drawing, shapes) {
  const openings = Array.isArray(drawing.openings) ? drawing.openings.filter(isOpening).slice(0, MAX_OPENINGS) : [],
    frames = shapes.filter(({ cat }) => DRAWN_GROUPS.includes(cat)).map(({ points }) => pairs(points));
  return openings.flatMap(opening => {
    const place = placeAlong(opening.line);
    return [bandAcross(opening, place, frames), ...cavityEnds(opening, place, shapes)]
      .filter(points => points.length >= 3)
      .map(points => ({ ...LEFT_OUT.frame, name: 'Door or window in the wall, left out of the calculation', points: points.flat() })); // prettier-ignore
  });
}
// Places in an opening: [along the wall from the start, across it from the middle], and back to points of the drawing
function placeAlong([start, end]) {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]),
    [u, v] = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
  return {
    length,
    placeOf: ([x, y]) => [(x - start[0]) * u + (y - start[1]) * v, (y - start[1]) * u - (x - start[0]) * v],
    pointAt: ([s, t]) => [start[0] + s * u - t * v, start[1] + s * v + t * u],
  };
}
const spanOf = (places, axis) => [Math.min(...places.map(p => p[axis])), Math.max(...places.map(p => p[axis]))];
// The band runs along the middle of the wall, or where the frames that are drawn in the opening sit
function bandAcross({ points }, { placeOf, pointAt }, frames) {
  const outline = points.map(placeOf),
    [from, to] = spanOf(outline, 0),
    [inner, outer] = spanOf(outline, 1),
    drawn = frames
      .map(corners => corners.map(placeOf))
      .filter(places => {
        const [[a, b], [c, d]] = [0, 1].map(axis => spanOf(places, axis));
        return (a + b) / 2 > from && (a + b) / 2 < to && (c + d) / 2 > inner && (c + d) / 2 < outer;
      }),
    [near, far] = drawn.length ? spanOf(drawn.flat(), 1) : [inner, outer],
    covered = drawn.length ? spanOf(drawn.flat(), 0) : [0, 0],
    isWhole = covered[1] - covered[0] >= SPANS_OPENING * (to - from),
    middle = drawn.length ? (near + far) / 2 : 0,
    // behind a window that is drawn it must not show
    half = Math.min(OPENING_BAND, isWhole ? far - near : outer - inner) / 2;
  return cutToDepth(outline, middle - half, middle + half).map(pointAt);
}
// The part of a convex outline between two depths
function cutToDepth(outline, low, high) {
  const cutAt = (corners, limit, sign) =>
    corners.flatMap((a, n) => {
      const b = corners[(n + 1) % corners.length],
        [p, q] = [a, b].map(corner => sign * (limit - corner[1])),
        kept = p >= 0 ? [a] : [];
      return p >= 0 === q >= 0 ? kept : [...kept, [a[0] + ((b[0] - a[0]) * p) / (p - q), limit]];
    });
  return cutAt(cutAt(outline, high, 1), low, -1);
}
// What closes the cavities of the wall at the sides of an opening that lie in the detail, as outlines
function cavityEnds({ points }, { length, placeOf, pointAt }, shapes) {
  const outline = points.map(placeOf),
    [from, to] = spanOf(outline, 0),
    [inner, outer] = spanOf(outline, 1),
    walls = shapes.map(shape => pairs(shape.points).map(placeOf)),
    deep = Math.min(OPENING_BAND, length / 2),
    // side: where it is along the wall, into: the way into the opening
    sides = [{ side: 0, into: 1 }, { side: length, into: -1 }].filter(({ side }) => side > from - 1 && side < to + 1); // prettier-ignore
  return sides.flatMap(({ side, into }) => {
    const [a, b] = [side - into * INTO_LEAF, side + into * deep],
      leaves = depthsAt(walls, side - into).filter(([low, high]) => high > inner && low < outer);
    let reached = leaves[0]?.[1];
    return leaves.slice(1).flatMap(([low, high]) => {
      const cavity = [reached, low];
      reached = Math.max(reached, high);
      if (cavity[1] - cavity[0] < 1) return [];
      const [near, far] = [cavity[0] - INTO_LEAF, cavity[1] + INTO_LEAF];
      return [[[a, near], [b, near], [b, far], [a, far]].map(pointAt)]; // prettier-ignore
    });
  });
}
// The depths at which a line across the wall lies in shapes: [[low, high], ...] in order
function depthsAt(outlines, side) {
  return outlines
    .flatMap(corners => {
      const crossings = corners
        .flatMap((p, n) => {
          const q = corners[(n + 1) % corners.length];
          return p[0] > side === q[0] > side ? [] : [p[1] + ((q[1] - p[1]) * (side - p[0])) / (q[0] - p[0])];
        })
        .sort((p, q) => p - q);
      return Array.from({ length: crossings.length / 2 }, (_, n) => [crossings[2 * n], crossings[2 * n + 1]]);
    })
    .sort((p, q) => p[0] - q[0]);
}
