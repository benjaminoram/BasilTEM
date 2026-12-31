// ---------- details drawn from scratch ----------
// A section that belongs to no junction type: closed shapes of material, and the air round them. The user says which air is a
// room. All the rest follows from the drawing: where walls and roofs are cut and go on, their plain area, and so psi.
// input: { shapes, plan, cuts, airs, wall, highIndoor }
//   shapes      as in drawn.js: { name, k, cat, points } in mm, x to the right and y upwards
//   plan        seen from above, so that every surface is upright
//   cuts        { left, right, bottom, top }: whether the elements go on beyond that side. A missing one is worked out
//   airs        [{ at: [x, y] in mm, kind }]: what the air there is, 'room', 'outdoors' or 'gap' for still air
//   openings    false: the airs were named before openings were closed, see openings.js
//   spaces      shapes that the user calls a floor, roof or wall, see spaces.js
//   stillAir    [{ at, k }]: λ of a closed gap in W/mK, where studs cross it. Otherwise it follows from its thickness
//   wall        any design in the right place and room, for the climate

const AIR_BEYOND = 0.1, // m of air shown beyond a side where nothing goes on
  JOINT = 0.025, // m by which a layer may stop short of a cut
  PAST_STUD = 0.005, // m by which a layer is carried past a stud that stands in it right at a cut
  LEAST_CUT = 0.1, // m of one shape at a side, less is only a sill or a coping that ends there
  LEAST_SPACE = 0.3, // m, a closed space at least so wide can be a room
  THIN_WALL = 0.045, // m, such a shape goes on at a side all the same if it is as long as
  LONG_WALL = 0.6, // m, longer than sills and copings are deep
  WIDEST_GAP = 0.301, // m, a wider space that reaches a cut is not taken as a cavity: airspaces up to 0.3 m are layers (BS EN ISO 6946)
  WIDEST_STRIP = 0.151, // m, nor is a wider one that lies along a cut, like the air beside a wall at the edge of the drawing
  LEAST_CAVITY = 2, // times its thickness, a wide cavity is at least so long. Else it is a corner of a larger space
  ALONG_CUT = 1.5, // times its thickness, a space that meets a cut over a greater length lies along it. The end of one at 45° is 1.41 times as long
  VENTILATED = { air: 0, R: 0.13 };
const DETAIL_SIDES = { right: ['p', 0], left: ['p', 1], bottom: ['q', 0], top: ['q', 1] };
const AIR_KINDS = ['outdoors', 'room', 'gap'];
// What a drawn shape is made of. shape: its number
const partOfShape = ({ name, k, cat }, shape) =>
  k > 0 ? { ...solid(name, k, cat), shape } : ['Frame', 'Pane'].includes(cat) ? { name, cat, frame: cat === 'Frame' } : { ...VENTILATED, name, cat }; // prettier-ignore
const isAir = part => part.air != null;
// The air on the two sides of an element, null where it reaches the edge of the drawing. Ground that does so on the far side from a
// room goes on there: the element ends with what is drawn of it, as if the outdoor air came next. first, last: its outermost parts
const isGround = part => part.cat === 'Ground';
const airsBeside = (before, after, first, last) => [
  before ?? (after?.air === 1 && isGround(first) ? OUTDOORS : null),
  after ?? (before?.air === 1 && isGround(last) ? OUTDOORS : null),
];
// Whether an empty space that reaches a cut is too wide for a cavity. All in m and m², contact: its greatest length along one cut
const isTooWide = ({ thickness, area, contact }) =>
  thickness > (contact <= ALONG_CUT * thickness && area >= LEAST_CAVITY * thickness ** 2 ? WIDEST_GAP : WIDEST_STRIP);

// A partition or a sheet that runs into a side, by the depth and the width of a strip of it. unit: how many of their units are a metre
const isLongAndThin = unit => ({ depth, width }) => width >= THIN_WALL * unit && depth >= Math.max(8 * width, LONG_WALL * unit); // prettier-ignore
// Coordinates that almost agree are one line. Returns the line of any of them
function commonLines(values) {
  const lines = [],
    lineOf = new Map();
  for (const v of [...values].sort((a, b) => a - b)) {
    if (!lines.length || (v - lines.at(-1)) * MM > DRAWN_TOLERANCE) lines.push(v);
    lineOf.set(v, lines.at(-1));
  }
  return v => lineOf.get(v);
}
// Whether elements run into this side of the box, or only lie along it. Looked at in strips that go inwards from the side: what
// comes first in a strip, no more than a joint behind the edge, runs into it if it is deeper there than it is wide along the
// side. So a sheet that laps past the layers below it does not hide them, and a capping over the head of a parapet lies along.
// A stud or joist right at the side lies along it too, but where a shape that runs in passes behind it, the element goes on.
// Returns { runs, studs: [{ from, to, shape }] }: whether they do, and the strips with such a stud, each with the shape behind it
function readSide(shapes, [axis, end], box) {
  const [along, across] = axis === 'p' ? [0, 1] : [1, 0],
    edge = box[axis][end],
    isAtEdge = point => sameLine(point[along], edge);
  const hasFrame = shapes.some(({ points, part }) => (part.frame || part.cat === 'Pane') && points.some((a, n) => isAtEdge(a) && isAtEdge(points[(n + 1) % points.length]))), // prettier-ignore
    lines = [...new Set(shapes.flatMap(({ points }) => points.map(point => point[across])))].sort((a, b) => a - b),
    strips = lines.slice(1).flatMap((to, n) => {
      const middle = (lines[n] + to) / 2,
        reaches = [];
      let first = null;
      shapes.forEach(({ points }, shape) => {
        const [gap, back] = points
          .flatMap((a, m) => {
            const b = points[(m + 1) % points.length];
            return a[across] > middle !== b[across] > middle ? Math.abs((a[along] + b[along]) / 2 - edge) : [];
          })
          .sort((a, b) => a - b);
        if (back !== undefined) reaches.push({ shape, back });
        // the later shape covers the earlier one
        if (gap <= JOINT && (!first || gap <= first.gap))
          first = { shape, gap, depth: back - gap, width: to - lines[n], from: lines[n], to, reaches };
      });
      return first ?? [];
    }),
    widthOf = list => sum(list.map(({ width }) => width)),
    widthAtSide = shape => widthOf(strips.filter(s => s.shape === shape)),
    running = strips.filter(({ shape, depth }) => depth > 1.001 * widthAtSide(shape)),
    layers = new Set(running.map(s => s.shape)),
    studs = strips.flatMap(strip => {
      if (running.includes(strip)) return [];
      const { shape, gap, depth, from, to, reaches } = strip,
        behind = reaches.findLast(r => layers.has(r.shape) && r.back - gap - depth > 1.001 * widthAtSide(shape));
      return behind ? { from, to, shape: behind.shape } : [];
    }),
    goingOn = widthOf(running) + sum(studs.map(({ from, to }) => to - from));
  return {
    runs:
      hasFrame ||
      (2 * goingOn > widthOf(strips) && (layers.size > 1 || goingOn >= LEAST_CUT || running.some(isLongAndThin(1)))),
    studs,
  };
}

// What the drawing says before anything is calculated: its cells, its cuts and the air in it
// openings: bands across them, see openings.js
function readDetail({ shapes: drawn, cuts: given = {}, airs = [], stillAir = [], spaces = [] }, openings = []) {
  const [inMetres, bands] = [drawn, openings].map(list => list.map(({ points }) => pairsOf(points).map(([x, y]) => [-x / MM, y / MM]))), // prettier-ignore
    lineOf = [0, 1].map(axis => commonLines([...inMetres, ...bands].flat().map(point => point[axis]))),
    shapes = drawn.map(({ name, k, cat }, n) => ({
      points: inMetres[n].map(point => point.map((v, axis) => lineOf[axis](v))),
      part: partOfShape({ name, k, cat }, n),
    })),
    corners = shapes.flatMap(s => s.points),
    box = Object.fromEntries(['p', 'q'].map((axis, a) => [axis, [Math.min(...corners.map(c => c[a])), Math.max(...corners.map(c => c[a]))]])), // prettier-ignore
    sides = Object.fromEntries(Object.entries(DETAIL_SIDES).map(([side, at]) => [side, readSide(shapes, at, box)])),
    cuts = Object.fromEntries(Object.keys(sides).map(side => [side, given[side] ?? sides[side].runs])),
    window = { p: [...box.p], q: [...box.q] };
  for (const [side, [axis, end]] of Object.entries(DETAIL_SIDES))
    if (!cuts[side]) window[axis][end] += end ? AIR_BEYOND : -AIR_BEYOND;
  const inOpenings = openings.map(({ like, ...band }, n) => ({ points: bands[n].map(point => point.map((v, axis) => lineOf[axis](v))), part: shapes[like]?.part ?? partOfShape(band) })), // prettier-ignore
    rects = [...inOpenings, ...shapes].flatMap(({ points, part }) => rectsOf(points, part)),
    joints = {};
  // what goes on beyond a cut is the layer, not the stud that happens to stand there
  for (const [side, [axis, end]] of Object.entries(DETAIL_SIDES)) {
    const studs = cuts[side] ? sides[side].studs : [],
      edge = box[axis][end];
    joints[side] = JOINT + (studs.length ? PAST_STUD : 0);
    if (!studs.length) continue;
    window[axis][end] += end ? PAST_STUD : -PAST_STUD;
    const beyond = [edge, window[axis][end]].sort((a, b) => a - b);
    for (const { from, to, shape } of studs)
      rects.push({ [axis]: beyond, [axis === 'p' ? 'q' : 'p']: [from, to], part: shapes[shape].part });
  }
  const [ps, qs] = ['p', 'q'].map(axis => linesWithin(window, axis, rects)),
    [nP, nQ] = [ps.length - 1, qs.length - 1],
    EMPTY = {},
    { parts, content } = paintCells(ps, qs, [{ p: window.p, q: window.q, part: EMPTY }, ...rects]),
    cells = Array.from(content, index => parts[index]),
    sizeOf = cell => [ps[Math.floor(cell / nQ) + 1] - ps[Math.floor(cell / nQ)], qs[(cell % nQ) + 1] - qs[cell % nQ]],
    // the cells of each side, each with those behind it
    lanes = Object.fromEntries(
      Object.entries(DETAIL_SIDES).map(([side, [axis, end]]) => {
        const [along, across] = axis === 'p' ? [nP, nQ] : [nQ, nP],
          cellAt = (a, n) => (axis === 'p' ? n * nQ + a : a * nQ + n);
        return [side, Array.from({ length: across }, (_, a) => Array.from({ length: along }, (_, n) => cellAt(a, end ? along - 1 - n : n)))]; // prettier-ignore
      }),
    );
  for (const side in cuts) {
    if (!cuts[side]) continue;
    const axis = DETAIL_SIDES[side][0] === 'p' ? 0 : 1;
    for (const lane of lanes[side]) {
      const first = lane.findIndex(cell => cells[cell] !== EMPTY);
      if (first > 0 && sum(lane.slice(0, first).map(cell => sizeOf(cell)[axis])) <= joints[side] + 1e-9)
        lane.slice(0, first).forEach(cell => (cells[cell] = cells[lane[first]]));
    }
  }

  const onSide = open => new Set(Object.keys(cuts).filter(side => cuts[side] !== open).flatMap(side => lanes[side].map(lane => lane[0]))), // prettier-ignore
    [open, cut] = [onSide(true), onSide(false)],
    regions = groupsOf(nP, nQ, cell => (cells[cell] === EMPTY ? 1 : null)).map(group => {
      const bounds = [ps, qs].map((lines, axis) => {
          const at = group.map(cell => (axis ? cell % nQ : Math.floor(cell / nQ)));
          return [lines[Math.min(...at)], lines[Math.max(...at) + 1]];
        }),
        spans = bounds.map(([from, to]) => to - from),
        area = sum(group.map(cell => sizeOf(cell)[0] * sizeOf(cell)[1])),
        isRectangle = area > 0.999 * spans[0] * spans[1],
        thickness = isRectangle ? Math.min(...spans) : area / sum(spans),
        inside = new Set(group),
        rectangles = group.map(cell => {
          const [i, j] = [Math.floor(cell / nQ), cell % nQ];
          return [-ps[i + 1], qs[j], -ps[i], qs[j + 1]].map(v => v * MM);
        }),
        isInside = ({ at: [x, y] }) => rectangles.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d),
        chosen = airs.find(isInside),
        ownK = stillAir.find(isInside)?.k,
        isOwnSpace = isSpaceRegion({ rectangles }, area * MM ** 2, spaces),
        contact = Math.max(...Object.keys(cuts).filter(side => cuts[side]).map(side => sum(lanes[side].filter(([cell]) => inside.has(cell)).map(([cell]) => sizeOf(cell)[DETAIL_SIDES[side][0] === 'p' ? 1 : 0]))), 0), // prettier-ignore
        usual = group.some(cell => open.has(cell)) || (isTooWide({ thickness, area, contact }) && !isOwnSpace && group.some(cell => cut.has(cell))) ? 'outdoors' : 'gap', // prettier-ignore
        middle = rectangles.reduce((a, b) => (Math.min(b[2] - b[0], b[3] - b[1]) > Math.min(a[2] - a[0], a[3] - a[1]) ? b : a)); // prettier-ignore
      return { group, inside, isOpen: group.some(cell => open.has(cell)), isWide: Math.min(...spans) > LEAST_SPACE, spans, ownK, thickness, rectangles, usual, kind: AIR_KINDS.includes(chosen?.kind) ? chosen.kind : usual, at: [(middle[0] + middle[2]) / 2, (middle[1] + middle[3]) / 2] }; // prettier-ignore
    });
  for (const [index, { kind, usual, thickness, group, ownK }] of regions.entries()) {
    const
      part = { room: INDOORS, outdoors: usual === 'gap' ? { ...VENTILATED, region: index } : OUTDOORS }[kind] ?? { ...solid('Closed gap', ownK ?? thickness / stillAirR(thickness), 'Air'), region: index }; // prettier-ignore
    group.forEach(cell => (cells[cell] = part));
  }
  const has = kind => regions.some(r => r.kind === kind),
    problem = !regions.some(r => r.usual === 'outdoors') ? 'full' : !has('room') ? 'room' : !has('outdoors') ? 'joined' : null; // prettier-ignore
  return { ps, qs, cells, sizeOf, lanes, cuts, window, regions, problem };
}
const pairsOf = numbers => Array.from({ length: numbers.length / 2 }, (_, n) => [numbers[2 * n], numbers[2 * n + 1]]);

// How far the room surface of an element runs inwards from a cut. lanes: the air beside it and then the element, outwards. It
// ends where the element ends, a frame or glass is flush with it, or there is a room on its other side too. A floor that ends at a wall is passed, and counts as part
// of the wall (BR 497). Where the wall goes on to the opposite cut, each side has the part up to the middle of the widest floor
function surfaceLength([airLane, ...element], { cells, sizeOf }, axis, reachesCut) {
  const partAt = (lane, n) => cells[lane[n]],
    hasEnded = n => !(partAt(element[0], n).k > 0) || element.map(lane => partAt(lane, n)).find(isAir)?.air === 1;
  let length = 0,
    widest = 0,
    middle = null;
  for (let n = 0; n < airLane.length; n++) {
    if (hasEnded(n)) return length;
    const size = sizeOf(airLane[n])[axis];
    if (partAt(airLane, n).air === 1) {
      length += size;
      continue;
    }
    const next = airLane.findIndex((cell, m) => m > n && isAir(cells[cell]));
    if (next < 0 || partAt(airLane, next).air !== 1 || airLane.some((_, m) => m > n && m <= next && hasEnded(m))) return length; // prettier-ignore
    const across = sum(airLane.slice(n, next).map(cell => sizeOf(cell)[axis]));
    if (across > widest) [widest, middle] = [across, length + across / 2];
    length += across;
    n = next - 1;
  }
  return reachesCut ? (middle ?? length / 2) : length;
}
// The layers of a plain element. outwards: its cells from the room surface to the edge of the drawing. count: how many of them
// belong to the element itself. A skin in front of a ventilated cavity does not count for the heat flow, but keeps the rain off,
// so it is told here with the cavity. Returns [{ name, k, cat, d in mm, ventilated, shapes and regions: numbers of the drawn
// ones and of the air }] from outside to the room
function layersOf(outwards, count, cells, thicknessOf) {
  const isSolid = cell => cells[cell].k > 0,
    end = (from, belongs) => {
      const next = outwards.findIndex((cell, n) => n >= from && !belongs(cell));
      return next < 0 ? outwards.length : next;
    },
    behind = end(count, cell => cells[cell].air === 0),
    front = end(behind, isSolid),
    cavity = sum(outwards.slice(count, behind).map(thicknessOf)),
    hasSkin = front > behind && cavity <= WIDEST_GAP && cells[outwards[front]]?.air === 0,
    layers = [];
  outwards.slice(0, hasSkin ? front : count).forEach((cell, n) => {
    const {
        name = null,
        k = null,
        cat = null,
        shape = null,
        region = null,
      } = n >= count && n < behind ? { region: cells[cell].region } : cells[cell],
      last = layers.at(-1),
      d = thicknessOf(cell) * MM;
    if (last && last.name === name && last.k === k) last.d += d;
    else layers.push({ name, k, cat, d, ventilated: name === null, shapes: [], regions: [] });
    for (const [list, index] of [[layers.at(-1).shapes, shape], [layers.at(-1).regions, region]]) if (index !== null && !list.includes(index)) list.push(index); // prettier-ignore
  });
  return layers.reverse();
}
// What lies below a floor over an open void: the void and what it stands over, as layersOf() gives them, with the void last. Null if
// there is nothing below, or if layersOf() has told it already as a skin in front of a cavity
function layersBelow(outwards, count, cells, thicknessOf) {
  const beyond = outwards.slice(count),
    depth = beyond.findIndex(cell => cells[cell].air !== 0);
  if (depth < 1) return null;
  const end = beyond.findIndex((cell, n) => n >= depth && !(cells[cell].k > 0)),
    solid = beyond.slice(depth, end < 0 ? beyond.length : end),
    d = sum(beyond.slice(0, depth).map(thicknessOf)) * MM;
  if (!solid.length) return null;
  return [...layersOf(solid, solid.length, cells, thicknessOf), { name: null, k: null, cat: null, d, ventilated: true, shapes: [], regions: [] }]; // prettier-ignore
}
// The plain elements that go on beyond the cuts: { list: [{ side, kind, U, depth, length, layers, place }], loose }.
// kind: 'wall', 'roof' with the room below it, or 'floor' with the room above it.
// below: of a floor, see layersBelow(), or null
// place: where it is in the drawing, in mm: { across: 0 if its depth runs along x, else 1, surface: of the room, outwards: 1 or -1
// for the direction of its outer side, along: [from, to] of its length }
// loose: a side where an element reaches the corner of the drawing, so that ψ is not known. Only one that ends in the ground is in the list
function flanksOf(reading, plan) {
  const { cells, sizeOf, lanes, cuts, ps, qs, window } = reading,
    nQ = qs.length - 1,
    list = [];
  let loose = null;
  for (const side in cuts) {
    if (!cuts[side]) continue;
    const [name, end] = DETAIL_SIDES[side],
      [axis, across] = name === 'p' ? [0, 1] : [1, 0],
      opposite = Object.keys(DETAIL_SIDES).find(other => DETAIL_SIDES[other][0] === name && DETAIL_SIDES[other][1] !== end), // prettier-ignore
      row = lanes[side],
      partAt = n => cells[row[n][0]];
    // p runs against x, and q runs with y
    const placeOf = (cell, length, roomFirst) => {
      const lines = across ? qs : ps,
        n = across ? cell % nQ : Math.floor(cell / nQ),
        flipped = across ? 1 : -1,
        edge = window[name][end],
        reach = [edge, edge + (end ? -length : length)].map(v => v * MM * (axis ? 1 : -1));
      return {
        across,
        surface: lines[roomFirst ? n : n + 1] * MM * flipped,
        outwards: roomFirst ? flipped : -flipped,
        along: reach.sort((a, b) => a - b),
      };
    };
    for (let from = 0; from < row.length; from++) {
      if (isAir(partAt(from))) continue;
      let to = from;
      while (to + 1 < row.length && !isAir(partAt(to + 1))) to++;
      const run = Array.from({ length: to - from + 1 }, (_, n) => from + n),
        drawn = [from ? partAt(from - 1) : null, to + 1 < row.length ? partAt(to + 1) : null],
        [before, after] = airsBeside(...drawn, partAt(from), partAt(to)),
        isLeftOut = run.some(n => !(partAt(n).k > 0));
      if (!isLeftOut && drawn.includes(null) && drawn.some(Boolean)) loose ??= side;
      if (!isLeftOut && before && after && before.air !== after.air) {
        // rows run upwards on the left and right, so the room is below the element if it comes first
        const roomFirst = before.air === 1,
          Rsi = plan || across === 0 ? RSI.side : roomFirst ? RSI.up : RSI.down,
          R = Rsi + (roomFirst ? after : before).R + sum(run.map(n => sizeOf(row[n][0])[across] / partAt(n).k)),
          outwards = roomFirst ? row.slice(from - 1) : row.slice(0, to + 2).reverse(),
          length = surfaceLength(outwards, reading, axis, cuts[opposite]),
          thicknessOf = cell => sizeOf(cell)[across],
          surfaces = row.map(([cell]) => cell),
          fromRoom = roomFirst ? surfaces.slice(from) : surfaces.slice(0, to + 1).reverse();
        list.push({
          side,
          kind: plan || across === 0 ? 'wall' : roomFirst ? 'roof' : 'floor',
          U: 1 / R,
          depth: sum(run.map(n => thicknessOf(row[n][0]))),
          length,
          layers: layersOf(fromRoom, run.length, cells, thicknessOf),
          below: plan || across === 0 || roomFirst ? null : layersBelow(fromRoom, run.length, cells, thicknessOf),
          place: placeOf(fromRoom[0], length, roomFirst),
        });
      }
      from = to;
    }
  }
  return { list, loose };
}

// What meets the sides where the building goes on: [{ points: [[x, y], ...] in mm along the cut, parts: the materials between
// them, out: direction in which it goes on }]
function partsAtSides({ cells, lanes, cuts, ps, qs, window }) {
  const nQ = qs.length - 1,
    list = [];
  for (const side in cuts) {
    if (!cuts[side]) continue;
    const [name, end] = DETAIL_SIDES[side],
      pointAt = at => (name === 'p' ? [-window.p[end], at] : [-at, window.q[end]]).map(v => v * MM),
      lines = name === 'p' ? qs : ps;
    let last = null;
    for (const [cell] of lanes[side]) {
      const n = name === 'p' ? cell % nQ : Math.floor(cell / nQ);
      if (isAir(cells[cell])) {
        last = null;
        continue;
      }
      if (!last) list.push((last = { points: [pointAt(lines[n])], parts: [], out: NORMALS[side] }));
      if (last.parts.at(-1) === cells[cell]) last.points.pop();
      else last.parts.push(cells[cell]);
      last.points.push(pointAt(lines[n + 1]));
    }
  }
  return list;
}
// What the page shows before there is a result. All in mm. elements: the plain ones, see flanksOf(). problem: 'full' no air at all, 'room' none is marked as a room,
// 'joined' the room is joined to all other air
function detailLayout(input) {
  const openings = openingsOf(input);
  if (needsNet({ shapes: [...input.shapes, ...openings] })) return slopingLayout(input, openings);
  const reading = readDetail(input, openings),
    { window, cuts, regions, problem } = reading,
    { flanks, inner, spaces } = problem ? NO_ELEMENTS : withSpaces(reading, flanksOf(reading, input.plan).list, input);
  return {
    box: [-window.p[1], -window.p[0], window.q[0], window.q[1]].map(v => v * MM),
    cuts,
    openings: openings.map(({ points }) => points),
    beyond: partsAtSides(reading),
    regions: regions.map(({ at, kind, usual, rectangles }) => ({ at, kind, usual, rectangles })),
    problem,
    elements: [...flanks, ...inner].map(({ side, kind, layers, below, place, between }) => ({ side, kind, layers, below, place, between })), // prettier-ignore
    spaces,
  };
}
const NO_ELEMENTS = { flanks: [], inner: [], spaces: [] };
const DETAIL_PROBLEMS = {
  full: 'There is no air beside these shapes.',
  room: 'No room is marked in this drawing.',
  joined: 'The room is joined to the outdoor air.',
};
// Heat flow and coldest surface of a detail, as junction() returns them. psi is null if a side has no U-value of its own
function detail(input) {
  const openings = openingsOf(input);
  if (needsNet({ shapes: [...input.shapes, ...openings] })) return slopingDetail(input, openings);
  const reading = readDetail(input, openings),
    { ps, qs, cells, cuts, window, regions, problem } = reading;
  if (problem) throw new Error(DETAIL_PROBLEMS[problem]);
  const nQ = qs.length - 1,
    { list, loose } = flanksOf(reading, input.plan),
    { flanks } = withSpaces(reading, list, input),
    range = { p: [...window.p], q: [...window.q] };
  for (const side in cuts) {
    if (!cuts[side]) continue;
    const [axis, end] = DETAIL_SIDES[side],
      own = flanks.filter(f => f.side === side),
      leg = Math.max(LEG, ...own.map(f => 3 * f.depth));
    range[axis][end] += end ? leg : -leg;
    own.forEach(f => (f.length += leg));
  }
  const reach = (lines, axis, n) => (n === 0 ? range[axis][0] : n === lines.length - 1 ? range[axis][1] : lines[n]),
    rects = [];
  for (let i = 0; i < ps.length - 1; i++)
    for (let j = 0, start = 0; j < nQ; j++)
      if (j === nQ - 1 || cells[i * nQ + j + 1] !== cells[i * nQ + j]) {
        rects.push({ p: [reach(ps, 'p', i), reach(ps, 'p', i + 1)], q: [reach(qs, 'q', start), reach(qs, 'q', j + 1)], part: cells[i * nQ + j] }); // prettier-ignore
        start = j + 1;
      }
  const section = { rects, range, view: window, up: input.plan ? 0 : 1, theta: 0 },
    solved = solveUntilSettled(section, flanks);
  return {
    ...resultOf(section, solved, input),
    psi: loose ? null : solved.psi,
    flanks,
    loose,
    gaps: regions.filter(r => r.kind === 'gap').map(r => r.spans.map(v => Math.round(v * MM))),
    steps: [],
  };
}
