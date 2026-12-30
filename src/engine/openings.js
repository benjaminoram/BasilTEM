// ---------- openings between the shapes of a detail ----------
// In a plan the room often reaches the outdoor air through a window or door that was not drawn as a shape, through a small gap
// beside its frame, or round the free end of a wall. Then nothing could be calculated. So such an opening is closed as by a frame:
// with a band that is left out of the calculation and only keeps the air on its two sides apart.
//   openingsOf(input)   the bands, as shapes in mm that lie below those of the drawing: [{ name, k, cat, points, like }]
//                       like: number of the shape that a hairline gap is filled with
// If all the air of a drawing hangs together it cannot be calculated otherwise, so every opening is closed, and free ends are
// joined to the edge of the drawing. If not, only openings that shut off a space, such as a hall behind a doorway, and gaps
// beside frames. If the room is still joined to the outdoor air after that, as round the end of a wall beside a door, every opening is
// closed too, and those of the free ends that it takes. input.openings: false leaves these open, as the airs of the drawing were named without them
const BAND = 60, // mm, as thick as a frame
  INTO = 10, // mm that a band goes on into the shapes at its ends
  WIDEST_OPENING = 3500, // mm
  LEAST_OPENING = 300, // mm, a smaller one stays open where something can be calculated without it
  FITTING_GAP = 25, // mm round a frame
  THICKEST_WALL = 600, // mm
  CUT_OFF = 0.5, // of the length of the end beside it
  WIDEST_SLOT = 150, // mm, a wider gap between two pieces no longer than a wall is thick is an opening, one between two leaves a cavity
  LEAST_SLIM = 0.3, // times its width that a wall goes back behind an end, less is the side of a pane
  LEAST_TURN = (120 * Math.PI) / 180,
  OPENING = { name: 'Opening, closed here', k: null, cat: 'Frame' };

const edgesOf = points => points.map((a, n) => [a, points[(n + 1) % points.length]]);
const middleOf = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const farApart = (a, b) => Math.hypot(...minus(a, b));
// The point of an edge that is nearest to another point
function nearestOn([a, b], point) {
  const way = minus(b, a),
    square = dotOf(way, way);
  return square ? along(a, way, clamp(dotOf(minus(point, a), way) / square, 0, 1)) : a;
}
function edgesCross([a, b], [c, d]) {
  const sideOf = (p, q, r) => Math.sign(crossOf(minus(q, p), minus(r, p)));
  return sideOf(a, b, c) * sideOf(a, b, d) < 0 && sideOf(c, d, a) * sideOf(c, d, b) < 0;
}
function isWithin(points, [x, y]) {
  let inside = false;
  for (const [[a, b], [c, d]] of edgesOf(points)) if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) inside = !inside; // prettier-ignore
  return inside;
}
const extentOf = points => [0, 1].map(axis => [Math.min(...points.map(p => p[axis])), Math.max(...points.map(p => p[axis]))]); // prettier-ignore
const boxesApart = (one, other) => Math.max(0, ...[0, 1].map(axis => Math.max(one[axis][0] - other[axis][1], other[axis][0] - one[axis][1]))); // prettier-ignore

// The shortest ways between two shapes, [[point of the one, point of the other], ...], and their length: { far, ways }. All that are
// about as short, as between two parallel faces
function waysBetween(one, other) {
  const all = [];
  for (const point of one) for (const edge of edgesOf(other)) all.push([point, nearestOn(edge, point)]);
  for (const point of other) for (const edge of edgesOf(one)) all.push([nearestOn(edge, point), point]);
  const far = Math.min(...all.map(way => farApart(...way)));
  return { far, ways: all.filter(way => farApart(...way) <= far + Math.max(LINE_UP, 0.02 * far)) };
}
const doMeet = (one, other) =>
  waysBetween(one, other).far <= DRAWN_TOLERANCE ||
  isWithin(one, other[0]) ||
  isWithin(other, one[0]) ||
  edgesOf(one).some(edge => edgesOf(other).some(own => edgesCross(edge, own)));

// The edges at which a wall ends: not longer than one is thick, with corners that turn back on both sides. Against the clock
function endFacesOf(points) {
  const area = sum(edgesOf(points).map(([a, b]) => crossOf(a, b))),
    outline = area > 0 ? points : [...points].reverse(),
    edges = edgesOf(outline).filter(([a, b]) => farApart(a, b) > DRAWN_TOLERANCE),
    turn = (one, other) => {
      const [u, v] = [one, other].map(([a, b]) => minus(b, a));
      return Math.atan2(crossOf(u, v), dotOf(u, v));
    };
  return edges.filter((edge, n) => {
    const turns = [turn(edges.at(n - 1), edge), turn(edge, edges[(n + 1) % edges.length])];
    return farApart(...edge) <= THICKEST_WALL && turns.every(angle => angle > CURVE) && sum(turns) > LEAST_TURN;
  });
}
// The frames that lie against an edge and lead on, as a window does: with others and glass to another wall, or to a side where the
// drawing is cut. Not a lone jamb. reaches(points): whether a shape is at such a side
function hasWindow(edge, shapes, reaches) {
  const isAt = ({ points }) => points.filter(p => farApart(p, nearestOn(edge, p)) <= FITTING_GAP).length > 1,
    parts = shapes.filter(s => s.isFrame),
    chain = parts.filter(isAt),
    isNear = (one, other) => boxesApart(extentOf(one.points), extentOf(other.points)) <= FITTING_GAP && (waysBetween(one.points, other.points).far <= FITTING_GAP || doMeet(one.points, other.points)); // prettier-ignore
  for (const own of chain) {
    if (reaches(own.points)) return true;
    chain.push(...parts.filter(s => !chain.includes(s) && isNear(own, s)));
  }
  return chain.some(own => !isAt(own) && shapes.some(s => !s.isFrame && isNear(own, s)));
}
// Shapes that touch, as lists of their numbers
function bodiesOf(shapes) {
  const body = shapes.map((_, n) => n),
    boxes = shapes.map(({ points }) => extentOf(points));
  shapes.forEach((shape, n) => {
    for (let m = 0; m < n; m++) {
      if (body[m] === body[n] || boxesApart(boxes[m], boxes[n]) > DRAWN_TOLERANCE) continue;
      if (!doMeet(shape.points, shapes[m].points)) continue;
      const [from, to] = [body[n], body[m]];
      body.forEach((own, i) => own === from && (body[i] = to));
    }
  });
  return [...new Set(body)].map(own => body.flatMap((b, n) => (b === own ? n : [])));
}
// A band across an opening from a to b. half: of its thickness. It goes on a little at both ends
function bandBetween(a, b, half, more = {}) {
  const way = unitOf(minus(b, a)),
    across = [-way[1], way[0]],
    [from, to] = [along(a, way, -INTO), along(b, way, INTO)],
    points = [along(from, across, -half), along(to, across, -half), along(to, across, half), along(from, across, half)];
  return { ...OPENING, points: points.flat(), middle: middleOf(a, b), across, half, ...more };
}
// The bands that close the gap between two shapes
function closeGap(one, other, { far, ways }) {
  const [a, b] = ways.reduce((p, q) => (farApart(...q) < farApart(...p) ? q : p)),
    way = unitOf(minus(b, a)),
    side = [-way[1], way[0]],
    placeOf = ([p, q]) => dotOf(middleOf(p, q), side),
    sorted = [...ways].sort((p, q) => placeOf(p) - placeOf(q)),
    ends = [sorted[0], sorted.at(-1)],
    length = placeOf(ends[1]) - placeOf(ends[0]),
    between = share => [0, 1].map(i => along(ends[0][i], minus(ends[1][i], ends[0][i]), share)),
    isLeftOut = [one, other].some(({ k }) => !(k > 0));
  if (far <= SLIVER && !isLeftOut) return [bandBetween(...between(0.5), length / 2, { k: one.k, like: one.number })];
  if (far > (length > THICKEST_WALL ? WIDEST_GAP * MM : WIDEST_SLOT))
    return [bandBetween(...between(0.5), length ? Math.min(BAND, length) / 2 : BAND / 2)];
  if (length <= 2 * BAND || far <= FITTING_GAP) return [bandBetween(...between(0.5), Math.max(length, LINE_UP) / 2)];
  // the space between two leaves stays, as still air
  return [BAND / 2 / length, 1 - BAND / 2 / length].map(share => bandBetween(...between(share), BAND / 2));
}

function openingsOf(input) {
  const shapes = input.shapes.map(({ k, cat, points }, number) => ({ k, number, points: pairsOf(points), isFrame: ['Frame', 'Pane'].includes(cat) })), // prettier-ignore
    reading = needsNet(input) ? readSloping(input) : readDetail(input),
    { cuts, regions, problem } = reading,
    spaces = regions.filter(r => r.usual === 'outdoors' || r.isWide),
    joinsAll = spaces.length === 1;
  if (!spaces.some(r => r.isOpen)) return [];
  if (input.openings === false && !(joinsAll ? problem : problem === 'joined')) return [];
  const bodies = bodiesOf(shapes);
  if (bodies.length > MOST_BODIES) return [];
  const corners = shapes.flatMap(s => s.points),
    box = extentOf(corners),
    size = Math.max(...box.map(([from, to]) => to - from)) + 2 * AIR_BEYOND * MM,
    faces = reading.faces ?? Object.keys(cuts).filter(side => cuts[side]).map(side => ({ normal: NORMALS[side], at: Math.max(...corners.map(p => dotOf(p, NORMALS[side]))) })), // prettier-ignore
    // whether the way is free, but for the shapes at its ends
    isFree = (a, b, except = []) => {
      const way = minus(b, a),
        inner = [along(a, way, 0.01), along(a, way, 0.99)];
      return shapes.every(({ points, number }) => except.includes(number) || (!isWithin(points, middleOf(a, b)) && !edgesOf(points).some(edge => edgesCross(inner, edge)))); // prettier-ignore
    },
    reachesCut = points =>
      faces.some(({ normal, at }) => points.some(p => at - dotOf(p, normal) <= JOINT * MM + LINE_UP)),
    links = []; // spots: where the way starts and ends, the middle of a face
  // from each body to those that it needs to hang together with all others, by the shortest ways
  const pairs = [];
  bodies.forEach((body, n) => {
    for (let m = 0; m < n; m++) {
      let best = null;
      for (const i of body)
        for (const j of bodies[m]) {
          const [one, other] = [shapes[i], shapes[j]];
          if (boxesApart(extentOf(one.points), extentOf(other.points)) > Math.min(best?.far ?? Infinity, WIDEST_OPENING)) continue; // prettier-ignore
          const found = waysBetween(one.points, other.points);
          if (!best || found.far < best.far) best = { ...found, bodies: [n, m], one, other };
        }
      if (best && best.far <= WIDEST_OPENING) pairs.push(best);
    }
  });
  const group = bodies.map((_, n) => n);
  for (const pair of pairs.sort((a, b) => a.far - b.far)) {
    const [from, to] = pair.bodies.map(n => group[n]);
    if (from === to) continue;
    const closed = closeGap(pair.one, pair.other, pair),
      // a cavity goes on with its wall where that is cut
      bands = closed.length > 1 ? closed.filter(({ points }) => !reachesCut(pairsOf(points))) : closed,
      [a, b] = pair.ways[0];
    if (pair.far > LINE_UP && !isFree(a, b, [pair.one.number, pair.other.number])) continue;
    group.forEach((own, n) => own === from && (group[n] = to));
    const isUsual = pair.far <= SLIVER || pair.far >= LEAST_OPENING || (pair.far <= FITTING_GAP && (pair.one.isFrame || pair.other.isFrame)); // prettier-ignore
    links.push({ bodies: pair.bodies, bands, isUsual, ways: [minus(b, a), minus(a, b)], spots: [0, 1].map(i => extentOf(pair.ways.map(way => way[i])).map(ends => sum(ends) / 2)) }); // prettier-ignore
  }
  const bandsAcross = list => list.flatMap(link => link.bands),
    bandsPastEnds = isThorough => bodies.flatMap((body, n) => endsOf(n, body, isThorough).map(band => ({ ...band, isEnd: true }))), // prettier-ignore
    usual = joinsAll ? usefulOf([...bandsAcross(links), ...bandsPastEnds(false)], true) : usefulOf(bandsAcross(links.filter(link => link.isUsual)), false); // prettier-ignore
  if (problem !== 'joined' || readingWith(usual).problem !== 'joined') return usual;
  return withoutSpareEnds(usefulOf([...bandsAcross(links), ...bandsPastEnds(true)], true));

  function readingWith(bands) {
    return needsNet({ shapes: [...input.shapes, ...bands] }) ? readSloping(input, bands) : readDetail(input, bands);
  }
  // Leaves out the bands past free ends that the room is kept apart from the outdoor air without
  function withoutSpareEnds(bands) {
    let kept = bands;
    for (const band of bands.filter(({ isEnd }) => isEnd)) {
      const others = kept.filter(other => other !== band);
      if (!readingWith(others).problem) kept = others;
    }
    return kept;
  }

  // Closes the way round the free ends of a body: to the next one if that is near, or else to the edge of the drawing.
  // isThorough: also past an end beside a long face that has an opening somewhere else, but not where a layer ends against another
  function endsOf(n, body, isThorough) {
    const own = body.map(i => shapes[i]),
      hull = edgesOf(hullOf(own.flatMap(s => s.points))),
      held = [
        ...links.flatMap(({ bodies: pair, ways }) => (pair.includes(n) ? [unitOf(ways[pair.indexOf(n)])] : [])),
        ...faces.filter(({ normal, at }) => own.some(s => s.points.some(p => at - dotOf(p, normal) <= JOINT * MM + LINE_UP))).map(f => f.normal), // prettier-ignore
      ];
    if (hull.length < 3) return [];
    const normalOf = ([p, q]) => unitOf([q[1] - p[1], p[0] - q[0]]);
    // Closes the way past an end, straight on from its middle
    const pastEnd = end => {
      const normal = normalOf(end),
        middle = middleOf(...end),
        first = (list, way) =>
          Math.min(...list.flatMap(({ points }) => meets(points, middle, way).filter(s => s > -LINE_UP))),
        back = first(
          own,
          normal.map(v => -v),
        ), // the outline of a body can stand back behind its hull
        far = first(
          shapes.filter(s => !body.includes(s.number)),
          normal,
        ),
        from = along(middle, normal, -Math.max(0, back)),
        half = Math.min(BAND, farApart(...end)) / 2;
      if (!Number.isFinite(back)) return [];
      if (far <= WIDEST_OPENING) return [bandBetween(from, along(middle, normal, far), half)];
      if (Number.isFinite(far)) return [];
      return [bandBetween(from, along(middle, normal, 2 * size), half, { middle: along(middle, normal, 1) })];
    };
    if (held.length) {
      const isTaken = ([a, b], point) => farApart(point, nearestOn([a, b], point)) < LINE_UP,
        walls = own.filter(({ isFrame }) => !isFrame),
        // how far the wall goes back behind an end, against its width there
        slimness = end => {
          const inwards = normalOf(end).map(v => -v),
            from = along(middleOf(...end), inwards, LINE_UP);
          return Math.min(...walls.flatMap(({ points }) => meets(points, from, inwards).filter(s => s > 0))) / farApart(...end); // prettier-ignore
        },
        endsOfWalls = walls.map(({ points }) => endFacesOf(points).filter(end => slimness(end) > LEAST_SLIM)),
        taken = [
          ...own.flatMap(({ points }) => edgesOf(points)).filter(edge => !(isThorough && farApart(...edge) > THICKEST_WALL) && links.some(({ spots }) => spots.some(spot => isTaken(edge, spot)))), // prettier-ignore
          ...endsOfWalls.flat().filter(edge => hasWindow(edge, shapes, reachesCut)),
        ],
        // where a layer ends against another shape of its body, such as a board on the face of a wall
        isCovered = end => own.some(({ points }) => isWithin(points, along(middleOf(...end), normalOf(end), LINE_UP))),
        // a corner that is cut off beside an end is none itself
        isCutOff = (end, all) => all.some(edge => farApart(...end) < CUT_OFF * farApart(...edge) && end.some(point => isTaken(edge, point))), // prettier-ignore
        ends = endsOfWalls
          .flatMap(all => all.filter(end => !isCutOff(end, all) && !(isThorough && isCovered(end))))
          .filter(end => faces.every(({ normal, at }) => end.some(p => at - dotOf(p, normal) > JOINT * MM + LINE_UP)))
          .sort((p, q) => slimness(q) - slimness(p)),
        chosen = [];
      // of edges that share a corner the end is the one that the wall leads up to, not its side
      for (const end of ends) if (![...taken, ...chosen].some(edge => end.some(point => isTaken(edge, point)))) chosen.push(end); // prettier-ignore
      // a wall that goes on beyond the drawing and has an opening beside it can end somewhere else too
      if (held.length > 1 || (isThorough && chosen.length)) return chosen.flatMap(pastEnd);
      const facing = end => -dotOf(normalOf(end), held[0]),
        opposite = chosen.filter(end => facing(end) > 0.5);
      if (opposite.length) return pastEnd(opposite.reduce((p, q) => (facing(q) > facing(p) ? q : p)));
    }
    const longest = hull.reduce((p, q) => (farApart(...q) > farApart(...p) ? q : p)),
      way = unitOf(minus(longest[1], longest[0])),
      directions = held.length ? [held[0].map(v => -v)] : [way, way.map(v => -v)];
    return directions.flatMap(direction => {
      // of ends that face it about as much the longest
      const [{ edge }] = hull
        .map(edge => ({ edge, facing: Math.round(8 * dotOf(normalOf(edge), direction)), length: farApart(...edge) }))
        .sort((p, q) => q.facing - p.facing || q.length - p.length);
      return pastEnd(edge);
    });
  }
  // Those with different air on their two sides. isAll: also those between two spaces that are both open, or else only those
  // that shut off a space
  function usefulOf(list, isAll) {
    const hasRoom = (input.airs ?? []).some(air => air.kind === 'room');
    let kept = list;
    for (;;) {
      if (!kept.length) return [];
      const { regions: now } = readingWith(kept),
        next = kept.filter(({ like, middle, across, half, isEnd }) => {
          if (like !== undefined) return true;
          const sides = [1, -1].map(sign => now.find(r => isInRegion(r, along(middle, across, sign * (half + 1)))));
          // a band out in the open is of no use
          if (isEnd && hasRoom && sides.every(r => r?.isOpen && r.kind === 'outdoors')) return false;
          return sides[0] !== sides[1] && sides.every(Boolean) && (isAll || sides.some(r => !r.isOpen));
        });
      if (next.length === kept.length) return kept;
      kept = next;
    }
  }
}
const MOST_BODIES = 60; // more are an ornament or a pattern
