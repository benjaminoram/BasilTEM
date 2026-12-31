// ---------- airspaces and layers that the user calls a floor, roof or wall ----------
// The plain elements of a detail are those that go on beyond a side of the drawing. A floor over a passage does not: it goes on
// between rooms, and only its middle has the outdoor air below it. So the user can point at a shape in it, such as the airspace
// between its joists. The air on its two sides then tells what it is.
//   input.spaces     [{ points }] in mm: outlines of the shapes that were pointed at
//   layout.spaces    for each of them { elements, problem }. elements: the numbers of the elements that it belongs to, those that go on
//                    beyond a side included. problem: null, 'open' if it is an airspace that is not closed all round, or 'air' if no
//                    air was found on both of its sides
// An element found here is like those of flanksOf(), with side: 'middle', and with
//   between          'room' or 'outdoors' if the air on both sides is the same, so that it loses no heat. Else it is missing
// A closed airspace that was pointed at holds still air, however deep it is.
const SPACE_FIT = 1.5, // times its outline that the air in it can fill, more is air that reaches out of it
  LEAST_SPACE_LENGTH = 0.1; // m of an element
function outlineOfSpace({ points }) {
  const corners = pairsOf(points),
    middle = extentOf(corners).map(([from, to]) => (from + to) / 2),
    at = isWithin(corners, middle) ? middle : middleOfWidest(corners, middle[1]);
  return { corners, at, area: Math.abs(sum(edgesOf(corners).map(([a, b]) => crossOf(a, b)))) / 2 };
}
const isInOutline = (points, at) => isWithin(pairsOf(points), at);
// For an outline that bends round its own middle: the middle of its widest piece at that height
function middleOfWidest(corners, y) {
  const crossings = meets(corners, [Math.min(...corners.map(p => p[0])) - 1, y], [1, 0]),
    start = Math.min(...corners.map(p => p[0])) - 1,
    spans = crossings.flatMap((to, n) => (n % 2 ? [[crossings[n - 1], to]] : [])),
    [from, to] = spans.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a), [0, 2]);
  return [start + (from + to) / 2, y];
}
// Whether a region is the inside of a space that was pointed at. area: of the region in mm²
const isSpaceRegion = (region, area, spaces) =>
  spaces.map(outlineOfSpace).some(space => isInRegion(region, space.at) && area <= SPACE_FIT * space.area);

// What lies across a space, as strips side by side: [{ from, to: place along it, start: place of the first part across it, parts, sizes,
// home: number of the part that is the space }], all in m. The parts run upwards or to the right
function stripsOfCells({ ps, qs, cells }, { corners, at }) {
  const extent = extentOf(corners),
    isUpright = extent[1][1] - extent[1][0] > extent[0][1] - extent[0][0],
    nQ = qs.length - 1,
    xs = [...ps].reverse().map(p => -p),
    cellAt = (x, y) => cells[(ps.length - 2 - x) * nQ + y],
    [longs, shorts] = isUpright ? [qs, xs] : [xs, qs],
    [reach, [, middle]] = isUpright ? [extent[1], [0, at[0]]] : [extent[0], at],
    home = shorts.findIndex((_, n) => n + 1 < shorts.length && shorts[n + 1] * MM > middle),
    list = [];
  for (let n = 0; n + 1 < longs.length; n++) {
    const [from, to] = [longs[n], longs[n + 1]],
      center = ((from + to) / 2) * MM;
    if (center < reach[0] || center > reach[1]) continue;
    const parts = shorts.slice(1).map((_, m) => (isUpright ? cellAt(m, n) : cellAt(n, m)));
    list.push({ from, to, start: shorts[0], parts, sizes: parts.map((_, m) => shorts[m + 1] - shorts[m]), home });
  }
  return { list, out: isUpright ? [1, 0] : [0, 1] };
}
function stripsOfNet(edges, { corners, at }) {
  const [a, b] = edgesOf(corners).reduce((p, q) => (farApart(...q) > farApart(...p) ? q : p)),
    way = unitOf(minus(b, a)),
    turned = [-way[1], way[0]],
    out = (Math.abs(turned[1]) > 1e-6 ? turned[1] : turned[0]) < 0 ? turned.map(v => -v) : turned,
    places = corners.map(p => dotOf(p, way)),
    [low, high] = [Math.min(...places), Math.max(...places)],
    stops = [low, ...edges.flatMap(({ points }) => points.map(p => dotOf(p, way))).filter(s => s > low && s < high).sort((p, q) => p - q), high], // prettier-ignore
    list = [];
  for (let n = 0; n + 1 < stops.length; n++) {
    const [from, to] = [stops[n], stops[n + 1]];
    if (to - from < LINE_UP) continue;
    const foot = way.map(v => (v * (from + to)) / 2),
      crossings = edges
        .flatMap(({ points: [p, q], left, right }) => {
          const [s, t] = [crossOf(out, minus(p, foot)), crossOf(out, minus(q, foot))];
          return s > 0 === t > 0 ? [] : { far: dotOf(minus(along(p, minus(q, p), s / (s - t)), foot), out), part: s > 0 ? left : right }; // prettier-ignore
        })
        .sort((p, q) => p.far - q.far),
      inside = crossings.slice(0, -1); // the last one leads out of the drawing
    if (!inside.length) continue;
    list.push({
      from: from / MM,
      to: to / MM,
      start: inside[0].far / MM,
      parts: inside.map(({ part }) => part),
      sizes: inside.map(({ far }, m) => (crossings[m + 1].far - far) / MM),
      home: inside.findLastIndex(({ far }) => far <= dotOf(at, out)),
    });
  }
  return { list, out, way };
}
// The element across a strip, or null: the materials between the air on its two sides
function acrossStrip({ from, to, start, parts, sizes, home }) {
  if (!parts[home] || isAir(parts[home])) return null;
  let [first, last] = [home, home];
  while (first > 0 && !isAir(parts[first - 1])) first--;
  while (last + 1 < parts.length && !isAir(parts[last + 1])) last++;
  const [before, after] = airsBeside(parts[first - 1], parts[last + 1], parts[first], parts[last]),
    run = parts.slice(first, last + 1);
  if (!before || !after || !run.every(part => part.k > 0)) return null;
  return { from, to, start, parts, sizes, first, last, before, after, run };
}
const isSameRun = (a, b) =>
  a.before.air === b.before.air &&
  a.after.air === b.after.air &&
  a.run.length === b.run.length &&
  a.run.every((part, n) => part === b.run[n] && Math.abs(a.sizes[a.first + n] - b.sizes[b.first + n]) * MM < 1);
// Of all that lies across a space the longest element that parts a room from the outdoor air, or else the longest one
function elementOfSpace({ list, out, way }, plan) {
  const groups = [];
  for (const strip of list.map(acrossStrip).filter(Boolean)) {
    const same = groups.find(([other]) => isSameRun(other, strip));
    if (same) same.push(strip);
    else groups.push([strip]);
  }
  const lengthOf = group => sum(group.map(({ from, to }) => to - from)),
    found = groups.filter(group => lengthOf(group) >= LEAST_SPACE_LENGTH).sort((a, b) => lengthOf(b) - lengthOf(a)),
    parting = found.find(([{ before, after }]) => before.air !== after.air),
    group = parting ?? found[0];
  if (!group) return null;
  const [{ start, parts, sizes, first, last, before, after, run }] = group,
    // the pieces that follow each other, the longest row of them
    rows = group.reduce((all, { from, to }) => {
      if (all.length && from - all.at(-1)[1] < 1e-6) all.at(-1)[1] = to;
      else all.push([from, to]);
      return all;
    }, []),
    reach = rows.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)),
    isUpright = plan || Math.abs(out[1]) <= HEAT_UP,
    roomFirst = parting ? before.air === 1 : isUpright, // an inner floor belongs to the room above it
    kind = isUpright ? 'wall' : roomFirst ? 'roof' : 'floor',
    Rsi = { wall: RSI.side, roof: RSI.up, floor: RSI.down }[kind],
    all = parts.map((_, n) => n),
    fromRoom = roomFirst ? all.slice(first) : all.slice(0, last + 1).reverse(),
    surface = start + sum(sizes.slice(0, roomFirst ? first : last + 1)),
    outwards = roomFirst ? 1 : -1,
    outside = out.map(v => v * outwards),
    axis = out[0] ? 0 : 1;
  return {
    side: 'middle',
    kind,
    ...(way ? { tilt: plan ? 90 : Math.round((Math.acos(Math.min(1, Math.abs(out[1]))) * 180) / Math.PI) } : {}),
    ...(parting ? {} : { between: before.air === 1 ? 'room' : 'outdoors' }),
    U: 1 / (Rsi + (roomFirst ? after : before).R + sum(run.map((part, n) => sizes[first + n] / part.k))),
    depth: sum(sizes.slice(first, last + 1)),
    length: lengthOf(group),
    layers: layersOf(fromRoom, run.length, parts, n => sizes[n]),
    below: kind === 'floor' && parting ? layersBelow(fromRoom, run.length, parts, n => sizes[n]) : null,
    place: way
      ? { path: reach.map(s => [0, 1].map(i => (way[i] * s + out[i] * surface) * MM)), out: outside }
      : { across: axis, surface: surface * MM, outwards, along: reach.map(s => s * MM) },
  };
}
// Adds the elements of the spaces to those that go on beyond the sides: { flanks, inner, spaces }. inner: those that lose no heat.
// The numbers in spaces count the flanks first and then the inner ones
function withSpaces(reading, flanks, { spaces = [], plan }) {
  const edges = reading.net && spaces.length ? borders(reading) : null,
    added = [],
    owns = ({ layers }, part) => layers.some(l => l.shapes.includes(part.shape) || l.regions.includes(part.region)),
    found = spaces.map(space => {
      const outline = outlineOfSpace(space),
        region = reading.regions.find(own => isInRegion(own, outline.at)),
        strips = edges ? stripsOfNet(edges, outline) : stripsOfCells(reading, outline),
        home = strips.list.map(({ parts, home }) => parts[home]).find(part => part && !isAir(part) && (region ? part.region != null : part.shape != null)); // prettier-ignore
      if (region && region.kind !== 'gap') return { problem: 'open' };
      if (!home) return { problem: 'air' };
      if (![...flanks, ...added].some(element => owns(element, home))) {
        const element = elementOfSpace(strips, plan);
        if (!element) return { problem: 'air' };
        added.push(element);
      }
      return { home, problem: null };
    }),
    inner = added.filter(({ between }) => between),
    all = [...flanks, ...added.filter(({ between }) => !between), ...inner];
  return {
    flanks: all.filter(({ between }) => !between),
    inner,
    spaces: found.map(({ home, problem }) => ({ problem, elements: home ? all.flatMap((element, n) => (owns(element, home) ? [n] : [])) : [] })), // prettier-ignore
  };
}
