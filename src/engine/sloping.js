// ---------- details with sloping or curved shapes ----------
// The same as details.js for a drawing in which an edge is neither level nor upright. A curve is a row of short straight edges.
// Input and results are those of detailLayout() and detail(), but:
//   regions     have triangles, [[x, y, x, y, x, y], ...] in mm, in place of rectangles, and reach: how far from "at" it is free
//   elements    have a tilt in degrees, 0 level and 90 upright, and their place is { path, out }: the room surface as points
//               from the cut inwards, and the direction from the room to the outside there
//   map         has triangles, [node, node, node, ...] flat, in place of columns, and lines between unlike parts
// Where an element is cut it goes on straight, at its own angle, to an end that is square to it. A cut lies on a side of the
// drawing, or on a line that joins two of its outermost points, such as the square end of a rafter.
// All lengths are in mm here, until the net takes over with its own units.

const LINE_UP = 0.3, // mm by which points can be off a line that they belong to
  CURVE = (14 * Math.PI) / 180, // a surface that turns by less at a point goes on there
  STEEP = 0.25, // sine of the least angle between a cut and the layers that it cuts
  LEAST_COVER = 0.6, // share of a cut between two outermost points that has to be material
  SPLAY = 1.5, // times the width of a cut, a side that leads off another way goes on if it is longer
  SLIVER = 2.5, // mm, a closed gap that is thinner on average comes from two curves that do not quite match
  FINEST_SLOPING = [16, 8, 4], // mm, longest edges beside a corner, of each net in turn
  GROWTH = 0.35, // of the edges, for each mm away from it
  LONGEST = 150, // mm
  HEAT_UP = 0.5 + 1e-6; // a surface that is steeper than 60° counts as upright (BS EN ISO 6946)

const dotOf = ([a, b], [c, d]) => a * c + b * d;
const crossOf = ([a, b], [c, d]) => a * d - b * c;
const unitOf = ([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
const minus = ([a, b], [c, d]) => [a - c, b - d];
const along = ([x, y], [u, v], s) => [x + s * u, y + s * v];
const needsNet = ({ shapes }) =>
  shapes.some(({ points }) =>
    pairsOf(points).some(([x, y], n, all) => {
      const [u, v] = all[(n + 1) % all.length];
      return Math.abs(x - u) > DRAWN_TOLERANCE / 2 && Math.abs(y - v) > DRAWN_TOLERANCE / 2;
    }),
  );

// The corners of the smallest convex outline round some points, against the clock
function hullOf(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = list => {
      const chain = [];
      for (const point of list) {
        while (chain.length > 1 && crossOf(minus(chain.at(-1), chain.at(-2)), minus(point, chain.at(-2))) <= 0) chain.pop(); // prettier-ignore
        chain.push(point);
      }
      return chain.slice(0, -1);
    };
  return [...half(sorted), ...half(sorted.reverse())];
}
// Where a ray meets the outline of a shape, as distances
const meets = (points, from, direction) =>
  points
    .flatMap((a, n) => {
      const b = points[(n + 1) % points.length],
        [s, t] = [a, b].map(point => crossOf(direction, minus(point, from)));
      if (s > 0 === t > 0) return [];
      return dotOf(along(a, minus(b, a), s / (s - t)).map((v, i) => v - from[i]), direction); // prettier-ignore
    })
    .sort((a, b) => a - b);

// How much of a line at the edge of the drawing cuts through elements: { runs: whether they go on beyond it, cover: share of its length that is
// material, contact: length of material }. face: { normal: outwards, at: distance along the normal, from, to: along the line, whole: places of
// all points along it }. As runsInto(), but the depth
// of a shape is measured along its own edges
function cutThrough(shapes, face) {
  const inwards = face.normal.map(v => -v),
    line = [-face.normal[1], face.normal[0]],
    depthAt = point => face.at - dotOf(point, face.normal),
    spots = shapes.flatMap(({ points }) => points.filter(p => depthAt(p) <= JOINT * MM + LINE_UP).map(p => dotOf(p, line))), // prettier-ignore
    lines = [...new Set([Math.min(...face.whole), Math.max(...face.whole), ...spots])].sort((a, b) => a - b),
    strips = [];
  for (let n = 0; n + 1 < lines.length; n++) {
    const width = lines[n + 1] - lines[n],
      middle = lines[n] + width / 2,
      placeAt = share => [0, 1].map(i => face.normal[i] * face.at + line[i] * (lines[n] + share * width));
    if (width < LINE_UP) continue;
    let first = null;
    shapes.forEach(({ points }, shape) => {
      const [gap] = meets(points, placeAt(0.5), inwards);
      if (gap <= JOINT * MM + LINE_UP && (!first || gap <= first.gap + DRAWN_TOLERANCE)) first = { shape, gap };
    });
    if (!first) continue;
    const { points } = shapes[first.shape],
      hit = along(placeAt(0.5), inwards, first.gap),
      [p, q] = [0.02, 0.98].map(share => meets(points, placeAt(share), inwards)[0]),
      direction = sidesAt(points, face, middle)[0];
    // a corner that only touches the line is not cut by it
    if (!(Math.abs(p - q) < LINE_UP + CURVE * width)) continue;
    // nor does a pier or a splayed end go on, whose sides lead apart and soon end
    if (!direction || isSplayed(points, face)) {
      strips.push({ ...first, middle, width, depth: 0 });
      continue;
    }
    const steep = dotOf(direction, inwards),
      through = meets(points, along(hit, direction, 1e-3), direction).find(s => s > 0) ?? 0;
    strips.push({ ...first, middle, width, depth: through / steep });
  }
  const widthOf = list => sum(list.map(({ width }) => width)),
    running = strips.filter(({ shape, depth }) => depth > 1.001 * widthOf(strips.filter(s => s.shape === shape))),
    hasFrame = shapes.some(({ points, part }) => (part.frame || part.cat === 'Pane') && points.some((a, n) => [a, points[(n + 1) % points.length]].every(p => Math.abs(depthAt(p)) < LINE_UP))); // prettier-ignore
  return {
    runs: hasFrame || (2 * widthOf(running) > widthOf(strips) && (new Set(running.map(s => s.shape)).size > 1 || widthOf(running) >= LEAST_CUT * MM || running.some(isLongAndThin(MM)))), // prettier-ignore
    contact: widthOf(strips),
    cover: widthOf(strips.filter(({ middle }) => middle > face.from && middle < face.to)) / (face.to - face.from),
  };
}
// Whether the two sides of a shape that leave a cut lead apart, and one of them is hardly longer than the cut is wide
function isSplayed(points, { normal, at }) {
  const isNear = p => at - dotOf(p, normal) <= JOINT * MM + LINE_UP,
    near = points.map(isNear),
    first = points.findIndex((_, n) => near[n] && !near.at(n - 1)),
    count = near.filter(Boolean).length;
  if (first < 0 || count < 2) return false;
  const pointAt = n => points[(first + n) % points.length];
  // more than one part of it is cut
  if (Array.from({ length: count }, (_, n) => near[(first + n) % points.length]).includes(false)) return false;
  const [from, to] = [pointAt(0), pointAt(count - 1)],
    sides = [minus(pointAt(points.length - 1), from), minus(pointAt(count), to)];
  return dotOf(...sides.map(unitOf)) < Math.cos(CURVE) && Math.min(...sides.map(side => Math.hypot(...side))) < SPLAY * Math.hypot(...minus(to, from)); // prettier-ignore
}
// Directions, inwards, of the edges of a shape that leave a cut: the nearest to a place on it first
function sidesAt(points, { normal, at }, place) {
  const line = [-normal[1], normal[0]],
    isNear = p => at - dotOf(p, normal) <= JOINT * MM + LINE_UP,
    found = [];
  points.forEach((p, n) => {
    const [before, after] = [points.at(n - 1), points[(n + 1) % points.length]];
    // on a curve there is no end
    if (!isNear(p) || dotOf(unitOf(minus(p, before)), unitOf(minus(after, p))) > Math.cos(CURVE)) return;
    for (const direction of [before, after].map(q => unitOf(minus(q, p))))
      if (-dotOf(direction, normal) > STEEP) found.push({ direction, far: Math.abs(dotOf(p, line) - place) });
  });
  return found.sort((a, b) => a.far - b.far).map(({ direction }) => direction);
}
const sideOfNormal = ([x, y]) => Math.abs(x) >= Math.abs(y) - 1e-9 ? (x > 0 ? 'right' : 'left') : y > 0 ? 'top' : 'bottom'; // prettier-ignore
const NORMALS = { right: [1, 0], left: [-1, 0], top: [0, 1], bottom: [0, -1] };
// The lines where elements are cut and go on: [{ normal, at, from, to, side }]. given: { side: true or false } as the user wants it
function cutFaces(shapes, given) {
  const points = shapes.flatMap(s => s.points),
    faceOf = (normal, own, side) => {
      const line = [-normal[1], normal[0]],
        places = own.map(p => dotOf(p, line));
      return { normal, side, at: Math.max(...own.map(p => dotOf(p, normal))), from: Math.min(...places), to: Math.max(...places), whole: points.map(p => dotOf(p, line)) }; // prettier-ignore
    },
    level = Object.entries(NORMALS).map(([side, normal]) => faceOf(normal, points, side)),
    hull = hullOf(points),
    leaning = hull
      .map((a, n) => {
        const b = hull[(n + 1) % hull.length],
          [x, y] = unitOf(minus(b, a));
        return faceOf([y, -x], [a, b], sideOfNormal([y, -x]));
      })
      .filter(({ normal }) => Math.max(...normal.map(Math.abs)) < 1 - 1e-6),
    chosen = [];
  for (const face of [...level, ...leaning]) Object.assign(face, cutThrough(shapes, face));
  // of lines that are nearly parallel the one with the most material along it counts, and a side of the drawing if in doubt
  const weight = face => face.contact * (level.includes(face) ? 1.05 : 1);
  for (const face of [...level, ...leaning].sort((a, b) => weight(b) - weight(a))) {
    if (!face.runs || given[face.side] === false || (face.cover < LEAST_COVER && !level.includes(face))) continue;
    if (!chosen.some(({ normal }) => dotOf(normal, face.normal) > Math.cos(CURVE))) chosen.push(face);
  }
  // a side that is switched on by hand: the line there with the most material
  for (const side in given)
    if (given[side] && !chosen.some(f => f.side === side)) {
      const own = [level.find(f => f.side === side), ...leaning.filter(f => f.side === side && f.cover >= LEAST_COVER)];
      chosen.push(own.reduce((a, b) => (b.contact > a.contact ? b : a)));
    }
  return chosen;
}
// The part of a convex outline behind a line
function clipped(outline, { normal, at }) {
  return outline.flatMap((a, n) => {
    const b = outline[(n + 1) % outline.length],
      [s, t] = [a, b].map(p => at - dotOf(p, normal));
    return [...(s >= 0 ? [a] : []), ...((s > 0 && t < 0) || (s < 0 && t > 0) ? [along(a, minus(b, a), s / (s - t))] : [])]; // prettier-ignore
  });
}

const VOID = {}; // where nothing is drawn
// What the drawing says before anything is calculated: a net with a part in every triangle, the cuts, and the air
// openings: bands across them, see openings.js
function readSloping({ shapes: drawn, cuts: given = {}, airs = [], stillAir = [], spaces = [] }, openings = []) {
  const shapes = drawn.map(({ name, k, cat, points }, n) => ({
      points: pairsOf(points).filter((p, i, all) => Math.hypot(...minus(p, all.at(i - 1))) > DRAWN_TOLERANCE),
      part: partOfShape({ name, k, cat }, n),
    })),
    // those of the drawing cover the bands
    all = [...openings.map(({ like, points, ...band }) => ({ points: pairsOf(points), part: shapes[like]?.part ?? partOfShape(band) })), ...shapes], // prettier-ignore
    faces = cutFaces(shapes, given),
    cuts = Object.fromEntries(Object.keys(DETAIL_SIDES).map(side => [side, faces.some(f => f.side === side)])),
    corners = shapes.flatMap(s => s.points),
    [left, bottom] = [0, 1].map(i => Math.min(...corners.map(p => p[i]))),
    [right, top] = [0, 1].map(i => Math.max(...corners.map(p => p[i]))),
    beyond = side => (faces.some(f => f.normal === NORMALS[side]) ? 0 : AIR_BEYOND * MM),
    [x0, x1, y0, y1] = [left - beyond('left'), right + beyond('right'), bottom - beyond('bottom'), top + beyond('top')],
    outline = faces.reduce(clipped, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), // prettier-ignore
    size = Math.max(x1 - x0, y1 - y0),
    border = 2 * LEG * MM + 7 * size, // room for the elements beyond the cuts
    units = Math.min(1000, 2.5e7 / (size + 2 * border)), // for each mm
    [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2],
    toNet = ([x, y]) => [(x - cx) * units, (y - cy) * units],
    reach = Math.round((size / 2 + border) * units),
    net = new TriangleNet([-reach, -reach, reach, reach]),
    OUTLINE = all.length; // its number, after those of the shapes
  net.addOutlines([...all.map(s => s.points.map(toNet)), outline.map(toNet)], 0, DRAWN_TOLERANCE * units);
  net.fill(list => {
    if (!list.includes(OUTLINE)) return null;
    const last = list.findLast(n => n !== OUTLINE);
    return last === undefined ? VOID : all[last].part;
  });
  const reading = {
    net, faces, cuts, shapes, units, toNet,
    toMm: ([x, y]) => [x / units + cx, y / units + cy],
    pointOf: n => [net.x[n] / units + cx, net.y[n] / units + cy],
    box: [x0, x1, y0, y1],
  }; // prettier-ignore
  faces.forEach(face => closeJoints(reading, face));
  const regions = findRegions(reading, airs, stillAir, spaces),
    has = kind => regions.some(r => r.kind === kind),
    problem = !regions.some(r => r.usual === 'outdoors') ? 'full' : !has('room') ? 'room' : !has('outdoors') ? 'joined' : null; // prettier-ignore
  return { ...reading, regions, problem };
}
// Half-edges of the net along a cut, in the drawing, from one end to the other: [{ e, from, to }] in mm along it. The
// points of the net run against the clock, and so does the line of a cut
function edgesOnFace({ net, pointOf }, { normal, at }) {
  const line = [-normal[1], normal[0]],
    isOn = n => Math.abs(dotOf(pointOf(n), normal) - at) < LINE_UP;
  return net.part
    .flatMap((part, t) => (part === null ? [] : [3 * t, 3 * t + 1, 3 * t + 2]))
    .filter(e => net.tags[e] && net.part[triangleOf(net.twin[e])] === null && net.ends(e).every(isOn))
    .map(e => ({ e, places: net.ends(e).map(n => dotOf(pointOf(n), line)) }))
    .map(({ e, places: [from, to] }) => ({ e, from, to }))
    .sort((a, b) => a.from - b.from);
}
// A layer that stops a little short of a cut goes on to it, where nothing else is drawn
function closeJoints({ net, toNet, toMm, shapes, units }, { normal, at }) {
  const depthOf = p => at - dotOf(p, normal);
  for (const { points, part } of shapes)
    points.forEach((a, n) => {
      const [before, b, after] = [points.at(n - 1), points[(n + 1) % points.length], points[(n + 2) % points.length]],
        depths = [a, b].map(depthOf);
      if (Math.max(...depths) > JOINT * MM + LINE_UP || Math.max(...depths) < LINE_UP) return;
      const ways = [minus(a, before), minus(b, after)].map(unitOf);
      if (!ways.every(way => dotOf(way, normal) > STEEP)) return;
      const outline = [a, along(a, ways[0], depths[0] / dotOf(ways[0], normal)), along(b, ways[1], depths[1] / dotOf(ways[1], normal)), b], // prettier-ignore
        corners = outline.map(p => net.pointNear(...toNet(p), DRAWN_TOLERANCE * units));
      corners.forEach((c, i) => net.fix(c, corners[(i + 1) % 4], []));
      const isIn = p => outline.every((c, i) => crossOf(minus(outline[(i + 1) % 4], c), minus(p, c)) <= 0) || outline.every((c, i) => crossOf(minus(outline[(i + 1) % 4], c), minus(p, c)) >= 0); // prettier-ignore
      net.part.forEach((own, t) => own === VOID && isIn(toMm(net.middleOf(t))) && (net.part[t] = part));
    });
}

// The empty spaces, and what the air in each is. Puts its part in every triangle of them
function findRegions(reading, airs, stillAir, spaces) {
  const { net, faces, pointOf, units } = reading,
    onFaces = faces.map(face => new Set(edgesOnFace(reading, face).map(({ e }) => e))),
    onCut = new Set(onFaces.flatMap(list => [...list])),
    regions = [],
    seen = new Set();
  for (let t = 0; t < net.part.length; t++) {
    if (net.part[t] !== VOID || seen.has(t)) continue;
    const group = net.flood(
      t,
      n => net.part[n] === VOID,
      () => false,
    );
    group.forEach(n => seen.add(n));
    const edges = group.flatMap(n => [3 * n, 3 * n + 1, 3 * n + 2]).filter(e => net.part[triangleOf(net.twin[e])] !== VOID), // prettier-ignore
      isOutside = e => net.part[triangleOf(net.twin[e])] === null,
      isOpen = edges.some(e => isOutside(e) && !onCut.has(e)),
      isCut = edges.some(e => onCut.has(e)),
      area = sum(group.map(n => net.areaOf(n))) / units ** 2,
      round = sum(edges.map(e => net.lengthOf(e))) / units,
      spans = spansOf(
        edges.map(e => net.ends(e).map(pointOf)),
        area,
        round,
      ),
      thickness = Math.min(...spans),
      contact = Math.max(
        ...onFaces.map(list => sum(edges.filter(e => list.has(e)).map(e => net.lengthOf(e))) / units),
        0,
      );
    if (!isOpen && !isCut && (2 * area) / round < SLIVER) {
      const beside = edges.map(e => ({ part: net.part[triangleOf(net.twin[e])], length: net.lengthOf(e) })),
        { part } = beside.reduce((a, b) => (b.length > a.length ? b : a));
      group.forEach(n => (net.part[n] = part));
      continue;
    }
    const triangles = group.map(n => [0, 1, 2].flatMap(i => pointOf(net.corner[3 * n + i]))),
      region = { triangles },
      isInside = ({ at }) => isInRegion(region, at),
      chosen = airs.find(isInside),
      usual = isOpen || (isTooWide({ thickness: thickness / MM, area: area / MM ** 2, contact: contact / MM }) && isCut && !isSpaceRegion(region, area, spaces)) ? 'outdoors' : 'gap',
      kind = AIR_KINDS.includes(chosen?.kind) ? chosen.kind : usual,
      index = regions.length,
      closed = () => ({ ...solid('Closed gap', stillAir.find(isInside)?.k ?? thickness / MM / stillAirR(thickness / MM), 'Air'), region: index }), // prettier-ignore
      part = { room: INDOORS, outdoors: usual === 'gap' ? { ...VENTILATED, region: index } : OUTDOORS }[kind] ?? closed(); // prettier-ignore
    regions.push(Object.assign(region, { isOpen, isWide: thickness > LEAST_SPACE * MM, spans, usual, kind, group, part, ...freestSpot(triangles, edges.map(e => net.ends(e).map(pointOf))) })); // prettier-ignore
  }
  for (const { group, part } of regions) for (const t of group) net.part[t] = part;
  return regions;
}
// Whether the air at a point is that of a region of a detail
const isInRegion = ({ rectangles, triangles }, [x, y]) =>
  rectangles
    ? rectangles.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d)
    : triangles.some(([a, b, c, d, e, f]) => [[a, b, c, d], [c, d, e, f], [e, f, a, b]].every(([p, q, r, s]) => (r - p) * (y - q) - (s - q) * (x - p) >= 0)); // prettier-ignore
// Width and length of a space in mm: of the rectangle along its longest edge if it fills that, or else what a strip with this area would have
function spansOf(edges, area, round) {
  const [a, b] = edges.reduce((p, q) => (Math.hypot(...minus(...q)) > Math.hypot(...minus(...p)) ? q : p)),
    direction = unitOf(minus(b, a)),
    spans = [direction, [-direction[1], direction[0]]].map(axis => {
      const places = edges.flat().map(p => dotOf(p, axis));
      return Math.max(...places) - Math.min(...places);
    });
  if (area > 0.98 * spans[0] * spans[1]) return spans;
  // two sides with this product and this sum, or those of a square if it is more compact than that
  const half = round / 2,
    thickness = half ** 2 > 4 * area ? (half - Math.sqrt(half ** 2 - 4 * area)) / 2 : Math.sqrt(area);
  return [thickness, area / thickness];
}
// The point of a space that is farthest from its edges, and that distance: { at, reach }
function freestSpot(triangles, edges) {
  const reachOf = point =>
      Math.min(
        ...edges.map(([a, b]) => {
          const side = minus(b, a),
            share = clamp(dotOf(minus(point, a), side) / dotOf(side, side), 0, 1);
          return Math.hypot(...minus(point, along(a, side, share)));
        }),
      ),
    xs = triangles.flatMap(t => [t[0], t[2], t[4]]),
    ys = triangles.flatMap(t => [t[1], t[3], t[5]]),
    from = [Math.min(...xs), Math.min(...ys)],
    span = [Math.max(...xs) - from[0], Math.max(...ys) - from[1]],
    STEPS = 16,
    grid = Array.from({ length: STEPS ** 2 }, (_, n) => [from[0] + ((n % STEPS) + 0.5) * (span[0] / STEPS), from[1] + (Math.floor(n / STEPS) + 0.5) * (span[1] / STEPS)]), // prettier-ignore
    middles = triangles.map(t => [(t[0] + t[2] + t[4]) / 3, (t[1] + t[3] + t[5]) / 3]),
    spots = [...middles, ...grid.filter(point => isInRegion({ triangles }, point))];
  return spots.map(at => ({ at, reach: reachOf(at) })).reduce((a, b) => (b.reach > a.reach ? b : a));
}

// ---------- the plain elements ----------
// Edges between unlike parts, in mm: [{ a, b, left, right }]. left: the part to the left of a to b
function borders({ net, pointOf }) {
  return net.tags.flatMap((tags, e) => {
    if (!tags || net.twin[e] < e) return [];
    const [left, right] = [net.part[triangleOf(e)], net.part[triangleOf(net.twin[e])]];
    return left === right ? [] : [{ ends: net.ends(e), points: net.ends(e).map(pointOf), left, right }];
  });
}
// The part that a ray comes to first for which stops(part), or null: { part, far }
function firstAlong(edges, from, direction, stops) {
  let best = null;
  for (const {
    points: [a, b],
    left,
    right,
  } of edges) {
    // prettier-ignore
    const [s, t] = [crossOf(direction, minus(a, from)), crossOf(direction, minus(b, from))];
    if (s > 0 === t > 0) continue;
    const far = dotOf(minus(along(a, minus(b, a), s / (s - t)), from), direction),
      part = s > 0 ? left : right; // where the edge runs from the left of the ray to its right, its own left is ahead
    if (far > 1e-6 && (!best || far < best.far) && stops(part)) best = { part, far };
  }
  return best;
}
const isRoom = part => part?.air === 1;
// Follows the room surface of an element from a cut inwards, as surfaceLength() does. from: number of a point of the net, inwards: the direction of
// the element, toRoom: at right angles to it. Returns { length, path }
function followSurface({ pointOf, faces }, edges, from, inwards, toRoom) {
  const surface = new Map(), // point: [other end of each edge between the room and something that conducts heat]
    conducts = (left, right) => [left, right].some(part => part?.k > 0);
  for (const { ends: [a, b], left, right } of edges) // prettier-ignore
    if (isRoom(left) !== isRoom(right) && conducts(left, right))
      for (const [p, q] of [[a, b], [b, a]]) surface.set(p, [...(surface.get(p) ?? []), q]); // prettier-ignore
  const turn = Math.sign(crossOf(inwards, toRoom)), // on which side of the way the room is
    path = [pointOf(from)],
    nodes = [...new Set(edges.flatMap(({ ends, points }) => ends.map((n, i) => ({ n, point: points[i] }))).map(o => JSON.stringify([o.n, ...o.point])))].map(text => { const [n, x, y] = JSON.parse(text); return { n, point: [x, y] }; }), // prettier-ignore
    // whether the element goes on behind the surface, all along from a to b: how far it does
    behind = (a, b) => {
      const way = unitOf(minus(b, a)),
        whole = Math.hypot(...minus(b, a)),
        out = [way[1] * turn, -way[0] * turn],
        stops = [0, ...nodes.map(({ point }) => dotOf(minus(point, a), way)).filter(s => s > LINE_UP && s < whole - LINE_UP).sort((p, q) => p - q), whole]; // prettier-ignore
      for (let i = 0; i + 1 < stops.length; i++) {
        if (stops[i + 1] - stops[i] < LINE_UP) continue;
        const middle = along(a, way, (stops[i] + stops[i + 1]) / 2),
          air = firstAlong(edges, along(middle, out, LINE_UP), out, part => part?.air != null || part === null);
        if (isRoom(air?.part) || isRoomAt(edges, along(middle, out, LINE_UP))) return stops[i];
      }
      return whole;
    };
  let at = from,
    way = inwards,
    length = 0,
    widest = 0,
    middle = null;
  const visited = new Set([from]);
  for (;;) {
    const here = pointOf(at),
      next = (surface.get(at) ?? [])
        .filter(n => !visited.has(n))
        .map(n => ({ n, step: minus(pointOf(n), here) }))
        .map(({ n, step }) => ({ n, step, straight: dotOf(unitOf(step), way) }))
        .filter(({ straight }) => straight > Math.cos(CURVE))
        .sort((a, b) => b.straight - a.straight)[0];
    if (next) {
      const far = behind(here, pointOf(next.n)),
        whole = Math.hypot(...next.step);
      length += far;
      way = unitOf(next.step);
      path.push(along(here, way, far));
      if (far < whole) return { length, path };
      at = next.n;
      visited.add(at);
      if (faces.some(({ normal, at }) => Math.abs(dotOf(path.at(-1), normal) - at) < LINE_UP)) return upTo(middle ?? length / 2, path); // prettier-ignore
      continue;
    }
    // a floor or an inner wall that ends at this element counts as part of it (BR 497)
    const side = [-way[1] * turn, way[0] * turn],
      start = along(along(here, side, 2 * LINE_UP), way, LINE_UP),
      air = isRoomAt(edges, start) ? null : firstAlong(edges, start, way, part => part?.air != null || part === null);
    if (!isRoom(air?.part)) return { length, path };
    const across = air.far + LINE_UP,
      there = along(here, way, across),
      end = nodes.filter(({ n }) => surface.has(n) && !visited.has(n)).map(({ n, point }) => ({ n, far: Math.hypot(...minus(point, there)) })).sort((a, b) => a.far - b.far)[0]; // prettier-ignore
    if (!end || end.far > 5 * LINE_UP || behind(here, there) < across - LINE_UP) return { length, path };
    if (across > widest) [widest, middle] = [across, length + across / 2];
    length += across;
    at = end.n;
    visited.add(at);
    path.push(pointOf(at));
  }
}
// Whether a point lies in a room: a ray from there meets the edge of the room from inside
function isRoomAt(edges, from) {
  const direction = [0.8263, 0.5632]; // along no usual line
  let best = null;
  for (const {
    points: [a, b],
    left,
    right,
  } of edges) {
    // prettier-ignore
    const [s, t] = [crossOf(direction, minus(a, from)), crossOf(direction, minus(b, from))];
    if (s > 0 === t > 0) continue;
    const far = dotOf(minus(along(a, minus(b, a), s / (s - t)), from), direction);
    if (far > 0 && (!best || far < best.far)) best = { far, part: s > 0 ? right : left };
  }
  return isRoom(best?.part);
}
// The beginning of a path, up to a length
function upTo(length, path) {
  const start = [path[0]];
  let left = length;
  for (let n = 1; n < path.length && left > 0; n++) {
    const step = Math.hypot(...minus(path[n], path[n - 1]));
    start.push(along(path[n - 1], unitOf(minus(path[n], path[n - 1])), Math.min(step, left)));
    left -= step;
  }
  return { length, path: start };
}
// The elements that go on beyond the cuts, as flanksOf() gives them: { list, loose, runs }.
// runs: everything there but air, [{ side, outwards: direction in which it goes on, points: [mm] along the cut, parts between them, beside: parts of the air
// before and after }]
function slopingFlanks(reading, plan) {
  const { net, faces, pointOf } = reading,
    edges = borders(reading),
    list = [],
    runs = [];
  let loose = null;
  for (const face of faces) {
    const row = edgesOnFace(reading, face),
      partAt = n => net.part[triangleOf(row[n].e)];
    for (let from = 0; from < row.length; from++) {
      if (isAir(partAt(from))) continue;
      let to = from;
      while (to + 1 < row.length && !isAir(partAt(to + 1))) to++;
      const run = Array.from({ length: to - from + 1 }, (_, n) => from + n),
        drawn = [from ? partAt(from - 1) : null, to + 1 < row.length ? partAt(to + 1) : null],
        [before, after] = airsBeside(...drawn, partAt(from), partAt(to)),
        ends = [...run.map(n => net.ends(row[n].e)[0]), net.ends(row[to].e)[1]],
        // the way of the layers: that of the room surface if there is one
        leaving = n => {
          const own = edges.filter(({ ends }) => ends.includes(n)).map(({ ends, points }) => unitOf(ends[0] === n ? minus(points[1], points[0]) : minus(points[0], points[1]))); // prettier-ignore
          return own.filter(d => -dotOf(d, face.normal) > STEEP).sort((a, b) => dotOf(a, face.normal) - dotOf(b, face.normal))[0]; // prettier-ignore
        },
        roomFirst = isRoom(before),
        order = roomFirst ? ends : [...ends].reverse(),
        inwards = leaving(order[0]) ?? leaving(order.at(-1)) ?? order.map(leaving).find(Boolean) ?? face.normal.map(v => -v), // prettier-ignore
        // in a corner of the drawing the two faces of an element are cut by different sides, and seem to lead apart
        [atRoom, atOther] = [leaving(order[0]), leaving(order.at(-1))],
        isCorner = atRoom && atOther && dotOf(atRoom, atOther) < Math.cos(CURVE),
        square = Math.abs(dotOf(inwards, face.normal)),
        isLeftOut = run.some(n => !(partAt(n).k > 0)),
        whole = { side: face.side, inwards, points: ends.map(pointOf), parts: run.map(partAt), beside: drawn, roomAt: null, flank: null }; // prettier-ignore
      runs.push(whole);
      if (isLeftOut) {
        from = to;
        continue;
      }
      const isParting = before && after && before.air !== after.air;
      if ((drawn.includes(null) && drawn.some(Boolean)) || (isCorner && isParting)) loose ??= face.side;
      if (isParting && !isCorner) {
        // the cut runs against the clock round the drawing
        const line = [-face.normal[1], face.normal[0]],
          across = [-inwards[1], inwards[0]],
          out = across.map(v => v * Math.sign(dotOf(across, line)) * (roomFirst ? 1 : -1)),
          kind = plan || Math.abs(out[1]) <= HEAT_UP ? 'wall' : out[1] > 0 ? 'roof' : 'floor',
          Rsi = { wall: RSI.side, roof: RSI.up, floor: RSI.down }[kind],
          thicknessOf = n => ((row[n].to - row[n].from) * square) / MM,
          R = Rsi + (roomFirst ? after : before).R + sum(run.map(n => thicknessOf(n) / partAt(n).k)),
          numbers = row.map((_, n) => n),
          fromRoom = roomFirst ? numbers.slice(from) : numbers.slice(0, to + 1).reverse(),
          { length, path } = followSurface(reading, edges, order[0], inwards, out.map(v => -v)); // prettier-ignore
        whole.roomAt = roomFirst ? 0 : ends.length - 1;
        whole.flank = {
          side: face.side,
          kind,
          tilt: plan ? 90 : Math.round((Math.acos(Math.min(1, Math.abs(out[1]))) * 180) / Math.PI),
          U: 1 / R,
          depth: sum(run.map(thicknessOf)),
          length: length / MM,
          layers: layersOf(fromRoom, run.length, row.map((_, n) => partAt(n)), thicknessOf), // prettier-ignore
          below: kind === 'floor' ? layersBelow(fromRoom, run.length, row.map((_, n) => partAt(n)), thicknessOf) : null, // prettier-ignore
          place: { path, out },
        };
        list.push(whole.flank);
      }
      from = to;
    }
  }
  return { list, loose, runs };
}
function slopingLayout(input, openings = []) {
  const reading = readSloping(input, openings),
    { box, cuts, regions, problem } = reading,
    { list, runs } = slopingFlanks(reading, input.plan),
    { flanks, inner, spaces } = problem ? NO_ELEMENTS : withSpaces(reading, list, input);
  return {
    box,
    cuts,
    openings: openings.map(({ points }) => points),
    beyond: runs.map(({ points, parts, inwards }) => ({ points, parts, out: inwards.map(v => -v) })), // see partsAtSides()
    regions: regions.map(({ at, reach, kind, usual, triangles }) => ({ at, reach, kind, usual, triangles })),
    problem,
    elements: [...flanks, ...inner].map(({ side, kind, tilt, layers, below, place, between }) => ({ side, kind, tilt, layers, below, place, between })), // prettier-ignore
    spaces,
  };
}

// ---------- the calculation ----------
const areApart = (one, other) =>
  [one, other].some(points =>
    points.some((a, n) => {
      const side = minus(points[(n + 1) % points.length], a),
        axis = [-side[1], side[0]],
        reach = shape => shape.map(p => dotOf(p, axis)),
        [p, q] = [reach(one), reach(other)],
        slack = LINE_UP * Math.hypot(...axis);
      return Math.min(...p) >= Math.max(...q) - slack || Math.min(...q) >= Math.max(...p) - slack;
    }),
  );
// Draws every element on beyond its cut. The parts there have a zone of their own: the number of the run and one more
function goOn({ net, toNet, units }, runs) {
  const usual = runs.map(({ parts, points }) => (parts.some(p => p.k > 0) ? Math.max(LEG * MM, 3 * Math.hypot(...minus(points.at(-1), points[0]))) : 0)), // prettier-ignore
    outlineFor = ({ inwards, points }, leg) => {
      const outwards = inwards.map(v => -v),
        far = Math.max(...points.map(p => dotOf(p, outwards)));
      return [...points].reverse().map(p => along(p, outwards, leg + far - dotOf(p, outwards)));
    };
  let share = 1,
    ends = [];
  for (; ; share *= 0.7) {
    ends = runs.map((run, n) => outlineFor(run, usual[n] * share));
    const whole = runs.map((run, n) => [run.points[0], run.points.at(-1), ends[n][0], ends[n].at(-1)]);
    if (whole.every((a, n) => whole.slice(n + 1).every(b => areApart(a, b)))) break;
    if (share < 0.3) throw new Error('Two parts that go on beyond the drawing run into each other. Draw more of them, or switch one of the sides off.'); // prettier-ignore
  }
  runs.forEach((run, n) => {
    if (!usual[n]) return;
    const outer = [...ends[n]].reverse(),
      [near, far] = [run.points, outer].map(list =>
        list.map(point => net.pointNear(...toNet(point), DRAWN_TOLERANCE * units)),
      );
    for (const i of near.keys()) {
      net.fix(near[i], far[i], []);
      if (i) net.fix(far[i - 1], far[i], []);
    }
    run.parts.forEach((part, i) => {
      // the triangle beside the near edge, outside the drawing
      const e = net.edgeBetween(near[i + 1], near[i]),
        inside = net.flood(triangleOf(e), t => net.part[t] === null && !net.zone[t]);
      for (const t of inside) [net.part[t], net.zone[t]] = [part, n + 1];
    });
    if (run.flank) run.flank.length += Math.hypot(...minus(outer[run.roomAt], run.points[run.roomAt])) / MM;
  });
}
// Points where the temperature bends sharply: where more than two unlike parts meet, or a border between them turns
function sharpPoints({ net }) {
  const ways = new Map();
  net.tags.forEach((tags, e) => {
    const f = net.twin[e];
    if (!tags || f < e) return;
    const [t, u] = [triangleOf(e), triangleOf(f)];
    if (net.part[t] === net.part[u] || ![t, u].some(n => net.part[n]?.k > 0 && !net.zone[n])) return;
    const [a, b] = net.ends(e);
    for (const [p, q] of [[a, b], [b, a]]) ways.set(p, [...(ways.get(p) ?? []), unitOf([net.x[q] - net.x[p], net.y[q] - net.y[p]])]); // prettier-ignore
  });
  return [...ways].filter(([, own]) => own.length !== 2 || dotOf(...own) > -Math.cos(CURVE)).map(([n]) => [net.x[n], net.y[n]]); // prettier-ignore
}
function slopingDetail(input, openings = []) {
  const reading = readSloping(input, openings),
    { net, box, units, pointOf, regions, problem } = reading;
  if (problem) throw new Error(DETAIL_PROBLEMS[problem]);
  const { list, loose, runs } = slopingFlanks(reading, input.plan),
    { flanks } = withSpaces(reading, list, input),
    lines = borders(reading).flatMap(({ points, left, right }) => (left && right && nameOfPart(left) !== nameOfPart(right) ? points.flat() : [])); // prettier-ignore
  goOn(reading, runs);
  const sharp = sharpPoints(reading),
    airAt = e => {
      const t = triangleOf(e),
        other = net.part[triangleOf(net.twin[e])];
      if (other) return other.air == null ? null : other;
      if (!net.zone[t]) return null;
      // the long sides of what goes on beyond the drawing
      const { inwards, points, beside } = runs[net.zone[t] - 1],
        [a, b] = net.ends(e).map(pointOf),
        way = unitOf(minus(b, a));
      if (Math.abs(dotOf(way, inwards)) < 0.99) return null;
      const off = point => Math.abs(crossOf(minus(a, point), inwards));
      return beside[off(points[0]) < off(points.at(-1)) ? 0 : 1];
    },
    // n points into the air
    warmFilm = (air, _, [, ny]) => air.R ?? (input.plan || Math.abs(ny) <= HEAT_UP ? RSI.side : ny > 0 ? RSI.down : RSI.up), // prettier-ignore
    isIn = t => net.part[t]?.k > 0;
  let heat,
    warm,
    psi = NaN,
    change = NaN;
  for (const finest of FINEST_SLOPING) {
    net.refine(isIn, (x, y) => {
      let near = Infinity;
      for (const [u, v] of sharp) near = Math.min(near, (x - u) ** 2 + (y - v) ** 2);
      return Math.min(LONGEST, finest + (GROWTH * Math.sqrt(near)) / units) * units;
    });
    heat = heatNet(net, 1 / units / MM, airAt);
    warm = heat.solve(warmFilm);
    const last = psi;
    psi = lossOf(warm, flanks);
    change = Math.abs(psi - last);
    if (change < PSI_STEP / 2) break;
  }
  const cold = heat.solve(air => air.R ?? 0.25),
    coldest = coldestPoint(cold),
    [ox, oy] = pointOf(0).map((v, i) => (v - [net.x[0], net.y[0]][i] / units) / MM), // the middle of the net in the drawing
    shift = ([x, y]) => [x + ox, y + oy];
  return {
    factor: coldest.factor,
    factorUsual: coldestPoint(warm).factor,
    change,
    settled: change < PSI_STEP,
    climate: junctionClimate(input),
    map: { ...trianglesToDraw(net, heat, cold.T, shift, pointOf), lines: Float32Array.from(lines.map(v => v / MM)), coldest: shift(coldest.at), box: box.map(v => v / MM) }, // prettier-ignore
    psi: loose ? null : psi,
    flanks,
    loose,
    gaps: regions.filter(r => r.kind === 'gap').map(r => r.spans.map(Math.round)),
    steps: [],
  };
}
const nameOfPart = part => part.name ?? `air ${part.air}`;
// What the drawing holds, for the picture: each triangle of a material as four, so that they have the middles of its edges
function trianglesToDraw(net, { elements, xy: own }, T, shift, pointOf) {
  const xy = own.map(shift),
    warmth = [...T],
    triangles = [],
    content = [],
    parts = [],
    add = (part, ...nodes) => {
      if (!parts.includes(part)) parts.push(part);
      content.push(parts.indexOf(part));
      triangles.push(...nodes);
    };
  for (const {
    t,
    nodes: [a, b, c, ab, bc, ca],
  } of elements) {
    // prettier-ignore
    if (net.zone[t]) continue;
    for (const corners of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) add(net.part[t], ...corners); // prettier-ignore
  }
  net.part.forEach((part, t) => {
    if (!part || part.k > 0) return;
    const first = xy.length;
    for (let e = 3 * t; e < 3 * t + 3; e++) {
      xy.push(pointOf(net.corner[e]).map(v => v / MM));
      warmth.push(NaN);
    }
    add(part, first, first + 1, first + 2);
  });
  return { xy: Float32Array.from(xy.flat()), T: Float32Array.from(warmth), triangles: Uint32Array.from(triangles), content: Uint16Array.from(content), parts }; // prettier-ignore
}
