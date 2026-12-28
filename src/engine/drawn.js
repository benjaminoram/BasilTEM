// ---------- junctions as drawings ----------
// A junction can leave the app as closed shapes, one for each piece of material, and come back changed. Only the part of
// the section round the junction is drawn, its window. Beyond it the plain elements go on as they were.
// Shapes: { name, k, cat, points: [x0, y0, x1, y1, ...] } in mm, x to the room and y upwards. k is null for what holds no
// material of its own: ventilated air, and a frame that is left out. Later shapes cover earlier ones. All edges are level
// or upright.

const MM = 1000,
  DRAWN_TOLERANCE = 0.2, // mm, lines closer than this are one line
  LEAST_FAULT = 1; // mm, a smaller difference at the edge of the window is let through
const isDrawable = section => !section.theta && !section.squeeze && !section.lean;
const sameLine = (a, b) => Math.abs(a - b) < 1e-7;
const samePart = (a, b) => a === b || (a.name === b.name && a.air === b.air && Math.abs((a.k ?? 0) - (b.k ?? 0)) <= 0.01 * (b.k ?? 0) + 1e-9); // prettier-ignore
const windowOf = ({ view, range }) =>
  Object.fromEntries(['p', 'q'].map(axis => [axis, view[axis].map(v => clamp(v, ...range[axis]))]));
const uniqueLines = values => [...values].sort((a, b) => a - b).filter((v, i, all) => !i || !sameLine(v, all[i - 1]));
// Lines of the window and of everything in it
function linesWithin(window, axis, rects) {
  const [from, to] = window[axis];
  return uniqueLines([from, to, ...rects.flatMap(r => r[axis]).filter(v => v > from && v < to)]);
}
const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // prettier-ignore
// Cells of a grid in groups that touch: [[cell, ...], ...]. key(cell): null for a cell that belongs to none
function groupsOf(nP, nQ, key) {
  const seen = new Uint8Array(nP * nQ),
    groups = [];
  for (let start = 0; start < nP * nQ; start++) {
    const own = key(start);
    if (seen[start] || own == null) continue;
    const group = [start];
    seen[start] = 1;
    for (const cell of group)
      for (const next of cellsBeside(cell, nP, nQ))
        if (!seen[next] && key(next) === own) {
          seen[next] = 1;
          group.push(next);
        }
    groups.push(group);
  }
  return groups;
}
const cellsBeside = (cell, nP, nQ) => {
  const [i, j] = [Math.floor(cell / nQ), cell % nQ];
  return neighbours
    .map(([di, dj]) => [i + di, j + dj])
    .filter(([a, b]) => a >= 0 && a < nP && b >= 0 && b < nQ)
    .map(([a, b]) => a * nQ + b);
};

// Outline of a group of cells, without its holes: what fills them is a smaller shape, which comes later and covers it
function outlineOf(group, ps, qs) {
  const nQ = qs.length - 1,
    inside = new Set(group),
    has = (i, j) => i >= 0 && j >= 0 && i < ps.length - 1 && j < nQ && inside.has(i * nQ + j),
    from = new Map(), // edges by their first corner, with the group on the left
    add = (a, b) => from.set(a.join(), [...(from.get(a.join()) ?? []), b]);
  for (const cell of group) {
    const [i, j] = [Math.floor(cell / nQ), cell % nQ];
    if (!has(i, j - 1)) add([i, j], [i + 1, j]);
    if (!has(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
    if (!has(i, j + 1)) add([i + 1, j + 1], [i, j + 1]);
    if (!has(i - 1, j)) add([i, j + 1], [i, j]);
  }
  const loops = [];
  while (from.size) {
    const start = from.keys().next().value.split(',').map(Number),
      loop = [start];
    let at = start,
      heading = null;
    do {
      const ways = from.get(at.join()),
        // where two corners of the group touch, the way to the left keeps to the same cell
        turn = b => (heading ? heading[0] * (b[1] - at[1]) - heading[1] * (b[0] - at[0]) : 0),
        next = ways.reduce((best, b) => (turn(b) > turn(best) ? b : best));
      if (ways.length > 1)
        from.set(at.join(), ways.filter(b => b !== next)); // prettier-ignore
      else from.delete(at.join());
      heading = [next[0] - at[0], next[1] - at[1]];
      at = next;
      loop.push(at);
    } while (at.join() !== start.join());
    loop.pop();
    loops.push(loop.map(([i, j]) => [ps[i], qs[j]]));
  }
  const area = loop => sum(loop.map(([x, y], n) => { const [u, v] = loop[(n + 1) % loop.length]; return x * v - u * y; })) / 2, // prettier-ignore
    outer = loops.reduce((a, b) => (area(b) > area(a) ? b : a)),
    isCorner = (point, n) => {
      const [before, after] = [outer.at(n - 1), outer[(n + 1) % outer.length]];
      return !(sameLine(before[0], after[0]) || sameLine(before[1], after[1]));
    };
  return { points: outer.filter(isCorner), area: area(outer) };
}

const flipOf = section => (section.up < 0 ? -1 : 1);
const roundMm = v => Math.round(v * MM * 100) / 100 + 0;
// The window of a section as shapes: { window: [left, bottom, right, top], air: [{ air, at }], shapes }, all in mm.
// null if it has sloping layers
function shapesOf(section) {
  if (!isDrawable(section)) return null;
  const window = windowOf(section),
    [ps, qs] = ['p', 'q'].map(axis => linesWithin(window, axis, section.rects)),
    [nP, nQ] = [ps.length - 1, qs.length - 1],
    { parts, content } = paintCells(ps, qs, section.rects),
    partAt = cell => parts[content[cell]],
    keyOf = part => (part.name ? [part.name, part.k, part.air].join('|') : null),
    flip = flipOf(section),
    toMm = points => points.flatMap(([p, q]) => [roundMm(-p), roundMm(flip * q)]),
    shapes = groupsOf(nP, nQ, cell => keyOf(partAt(cell)))
      .map(group => ({ part: partAt(group[0]), ...outlineOf(group, ps, qs) }))
      .sort((a, b) => b.area - a.area)
      .map(({ part, points }) => ({ name: part.name, k: part.k ?? null, cat: part.cat, points: toMm(points) })),
    size = cell => (ps[Math.floor(cell / nQ) + 1] - ps[Math.floor(cell / nQ)]) * (qs[(cell % nQ) + 1] - qs[cell % nQ]),
    air = [1, 0].flatMap(kind => {
      const cells = groupsOf(nP, nQ, cell => (partAt(cell).air === kind && !partAt(cell).name ? 1 : null)).flat();
      if (!cells.length) return [];
      const cell = cells.reduce((a, b) => (size(b) > size(a) ? b : a)),
        [i, j] = [Math.floor(cell / nQ), cell % nQ];
      return [{ air: kind, at: toMm([[(ps[i] + ps[i + 1]) / 2, (qs[j] + qs[j + 1]) / 2]]) }];
    }),
    [a, b] = [toMm([[window.p[0], window.q[0]]]), toMm([[window.p[1], window.q[1]]])];
  return { window: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], air, shapes }; // prettier-ignore
}

// Rectangles that together cover a shape with level and upright edges, by whether a line across it goes in or out
function rectsOf(points, part) {
  const edges = points
      .map(([p, q], n) => [p, q, ...points[(n + 1) % points.length]])
      .filter(([p, , u]) => sameLine(p, u)),
    qs = uniqueLines(points.map(([, q]) => q)),
    rects = [];
  for (let j = 0; j + 1 < qs.length; j++) {
    const middle = (qs[j] + qs[j + 1]) / 2,
      crossed = edges.filter(([, q, , v]) => q < middle !== v < middle).map(([p]) => p).sort((a, b) => a - b); // prettier-ignore
    for (let n = 0; n + 1 < crossed.length; n += 2)
      if (!sameLine(crossed[n], crossed[n + 1]))
        rects.push({ p: [crossed[n], crossed[n + 1]], q: [qs[j], qs[j + 1]], part });
  }
  return rects;
}
// Thermal resistance of still air by its thickness in m, BS EN ISO 6946
const stillAirR = d => (d < 0.005 ? d / 0.045 : d < 0.01 ? 0.11 + (d - 0.005) * 8 : d < 0.015 ? 0.15 + (d - 0.01) * 4 : 0.17 + Math.min(d - 0.015, 0.01)); // prettier-ignore

const OPEN_GAP = 'The drawing has a gap that joins the room to the outdoor air. Close it in basilcad and import the drawing again.'; // prettier-ignore
// The section with drawn shapes in its window. Throws a message for the user if they do not fit
function drawnSection(section, shapes) {
  if (!isDrawable(section)) throw new Error('This junction now has sloping layers, which a drawing cannot hold yet. Remove the drawing or change the build-ups back.'); // prettier-ignore
  const window = windowOf(section),
    flip = flipOf(section),
    known = ['p', 'q'].map(axis => linesWithin(window, axis, section.rects)),
    settle = (v, axis) => known[axis].find(line => Math.abs(line - v) * MM < DRAWN_TOLERANCE) ?? v,
    special = new Map(section.rects.filter(r => r.part.name && !(r.part.k > 0)).map(r => [r.part.name, r.part])),
    partOf = ({ name, k, cat }) => {
      if (!(k > 0)) {
        if (!special.has(name)) throw new Error(`“${name}” in the drawing is no longer part of this junction. Remove the drawing or change the build-ups back.`); // prettier-ignore
        return special.get(name);
      }
      return section.rects.find(r => samePart(r.part, { name, k }))?.part ?? solid(name, k, cat);
    },
    drawn = shapes.flatMap(shape => {
      const points = [];
      for (let n = 0; n < shape.points.length; n += 2)
        points.push([settle(-shape.points[n] / MM, 0), settle((flip * shape.points[n + 1]) / MM, 1)]);
      return rectsOf(points, partOf(shape));
    }),
    [ps, qs] = ['p', 'q'].map(axis => linesWithin(window, axis, [...section.rects, ...drawn])),
    [nP, nQ] = [ps.length - 1, qs.length - 1],
    cellsOf = rects => {
      const { parts, content } = paintCells(ps, qs, rects);
      return Array.from(content, index => parts[index]);
    },
    before = cellsOf(section.rects),
    EMPTY = {},
    after = cellsOf([{ p: window.p, q: window.q, part: EMPTY }, ...drawn]),
    sizeOf = cell => [ps[Math.floor(cell / nQ) + 1] - ps[Math.floor(cell / nQ)], qs[(cell % nQ) + 1] - qs[cell % nQ]],
    isOpen = part => !part.name; // air, or the opening beyond a frame

  // ventilated layers of the wall and of the roof can have one name and different surface resistances
  after.forEach((part, cell) => {
    if (!(part.k > 0) && part.name && part.name === before[cell].name) after[cell] = before[cell];
  });
  // The sides of the window: { axis, end, open, cells: [[cell, the next one inwards, ...], ...] }. open: the section ends there
  const sides = [0, 1].flatMap(axis =>
      [0, 1].map(end => {
        const name = 'pq'[axis],
          [along, across] = axis ? [nQ, nP] : [nP, nQ],
          cellAt = (a, n) => (axis ? a * nQ + n : n * nQ + a),
          cells = Array.from({ length: across }, (_, a) =>
            Array.from({ length: along }, (_, n) => cellAt(a, end ? along - 1 - n : n)),
          );
        return { axis, end, open: sameLine(window[name][end], section.range[name][end]), cells };
      }),
    ),
    edges = sides.filter(side => !side.open); // where the plain elements go on
  // a layer that was moved or cut so that it stops short of the edge goes on to it
  for (const { cells } of sides)
    for (const lane of cells) {
      const part = before[lane[0]],
        first = lane.findIndex(cell => after[cell] !== EMPTY);
      if (first > 0 && !isOpen(part) && samePart(after[lane[first]], part))
        lane.slice(0, first).forEach(cell => (after[cell] = part));
    }
  // the glass follows a frame that was moved: it holds the air on its two sides apart and has no loss here
  for (const { axis, cells } of sides)
    if (axis)
      for (const lane of cells)
        lane.forEach((cell, n) => {
          if (n && after[cell] === EMPTY && after[lane[n - 1]].cat === 'Pane') after[cell] = after[lane[n - 1]];
        });
  // Beside the glass nothing gives off heat, so that only the frame counts. That begins where the drawn frame ends
  const isBlank = part => isOpen(part) && part.air == null,
    blank = before.find(isBlank),
    lastRow = parts => parts.reduce((last, part, cell) => (part.frame ? Math.max(last, cell % nQ) : last), -1),
    [frameEnd, drawnEnd] = [before, after].map(lastRow);
  if (blank && drawnEnd >= 0) {
    const pane = before.flatMap((part, cell) => (part.cat === 'Pane' ? [Math.floor(cell / nQ)] : [])),
      airOf = i => section.rects.find(r => r.part.air === (i <= Math.max(...pane) ? 1 : 0)).part;
    before.forEach((part, cell) => {
      const [i, j] = [Math.floor(cell / nQ), cell % nQ];
      if (isBlank(part) && j <= drawnEnd) before[cell] = airOf(i);
      else if (j > drawnEnd && j <= frameEnd) before[cell] = blank;
    });
  }
  // air where there was air, and from there into the room that the drawing makes
  const empty = after.map(part => part === EMPTY),
    queue = [];
  empty.forEach((is, cell) => {
    if (!is || !isOpen(before[cell])) return;
    after[cell] = before[cell];
    if (before[cell].air != null) queue.push(cell);
  });
  for (const cell of queue)
    for (const next of cellsBeside(cell, nP, nQ))
      if (after[next] === EMPTY) {
        after[next] = after[cell];
        queue.push(next);
      }
  for (const cell of queue)
    for (const next of cellsBeside(cell, nP, nQ))
      if (
        empty[next] &&
        after[cell].air === 1 &&
        after[next].air === 0 &&
        !(isOpen(before[cell]) && isOpen(before[next]))
      )
        throw new Error(OPEN_GAP);
  // what nothing reaches is a closed gap, with still air in it
  const gaps = groupsOf(nP, nQ, cell => (after[cell] === EMPTY ? 1 : null)).map(group => {
    const spans = [ps, qs].map((lines, axis) => {
        const at = group.map(cell => (axis ? cell % nQ : Math.floor(cell / nQ)));
        return lines[Math.max(...at) + 1] - lines[Math.min(...at)];
      }),
      thickness = Math.min(...spans),
      part = solid('Closed gap', thickness / stillAirR(thickness), 'Air');
    group.forEach(cell => (after[cell] = part));
    return spans.map(v => Math.round(v * MM));
  });

  // beyond the window the plain elements go on as they were, so a layer in another place there makes a step, which ψ includes
  const steps = edges.flatMap(({ axis, end, cells }) => {
    const across = cells.map(([cell]) => cell);
    if (across.some(cell => [after, before].every(all => all[cell].air != null && isOpen(all[cell])) && after[cell].air !== before[cell].air)) throw new Error(OPEN_GAP); // prettier-ignore
    if (!across.some(cell => !samePart(after[cell], before[cell]) && sizeOf(cell)[1 - axis] * MM > LEAST_FAULT))
      return [];
    return [axis ? ((end ? flip > 0 : flip < 0) ? 'top' : 'bottom') : end ? 'left' : 'right'];
  });
  // the loss of the frame is taken off by its U-value, over the height that shows
  const height = sum(qs.slice(1).map((q, j) => (after.some((part, cell) => part.frame && cell % nQ === j) ? q - qs[j] : 0))), // prettier-ignore
    flanks = section.flanks.map(f => (f.of === 'frame' ? { ...f, length: height, external: height } : f));

  const rects = [...section.rects];
  for (let i = 0; i < nP; i++)
    for (let j = 0, start = 0; j < nQ; j++)
      if (j === nQ - 1 || after[i * nQ + j + 1] !== after[i * nQ + j]) {
        rects.push({ p: [ps[i], ps[i + 1]], q: [qs[start], qs[j + 1]], part: after[i * nQ + j] });
        start = j + 1;
      }
  return { ...section, rects, gaps, steps, flanks };
}
// Throws a message for the user if the drawing of a junction does not fit
const checkJunctionDrawing = input => void sectionOf(input);
// The section of a junction that a drawing starts from, see shapesOf
const junctionShapes = input => shapesOf(sectionOf({ ...input, drawing: null }).section);
