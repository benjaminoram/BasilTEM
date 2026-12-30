// ---------- doors and windows of the walls in basilcad ----------
// basilcad tells where the walls of a detail have doors and windows: drawing.openings, [{ line: [[x, y], [x, y]], points: [[x, y], ...] }]
// in mm. line: along the middle of the wall, from one side of the opening to the other. points: its convex outline, as deep as the
// wall and cut off at the edge of the detail.
// Each is closed right across with a band that is left out of the calculation like a frame, so that it always keeps the air on its two
// sides apart and goes on past a side where the detail cuts through it. Openings that nobody told of are found by engine/openings.js.
const OPENING_BAND = 60, // mm, as thick as a frame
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
    const points = bandAcross(opening, frames);
    return points.length < 3 ? [] : [{ ...LEFT_OUT.frame, name: 'Door or window in the wall, left out of the calculation', points: points.flat() }]; // prettier-ignore
  });
}
// The band runs along the middle of the wall, or where the frames that are drawn in the opening sit
function bandAcross({ line: [start, end], points }, frames) {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]),
    [u, v] = [(end[0] - start[0]) / length, (end[1] - start[1]) / length],
    // place of a point: [along the wall from the start, across it from the middle]
    placeOf = ([x, y]) => [(x - start[0]) * u + (y - start[1]) * v, (y - start[1]) * u - (x - start[0]) * v],
    pointAt = ([s, t]) => [start[0] + s * u - t * v, start[1] + s * v + t * u],
    spanOf = (places, axis) => [Math.min(...places.map(p => p[axis])), Math.max(...places.map(p => p[axis]))],
    outline = points.map(placeOf),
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
