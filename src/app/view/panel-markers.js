// ---------- the picture of the Heat tab: the section with free space round it, where the names of the airs stand ----------
// Each name has an arrow that ends in its air. Between the names and the section are the triangles of the sides
const AIR_NAMES = { room: 'Room', outdoors: 'Outdoors', gap: 'Still air' };
const MARKER = {
  side: 30, // px round the section, for the triangles
  sideLength: 88, // px, of a triangle with its word
  row: 38, // px of a row of names above or below that
  rows: 4, // at most
  apart: 6, // px between names
  step: 6, // px between the places that are tried
  inset: 16, // px from the end of a name to its arrow at least
  into: 28, // px that an arrow goes into the air, if that is wide enough
  head: 9, // px, length of the arrow head
  leastMap: 180, // px
  leastGap: 12, // px across, a narrower closed gap has no name. It can be tapped under Build-up all the same
};
const AIR_CELL = 2; // px, for finding the free places in an air

// What a place costs, in px of arrow
const COST = { overShapes: 2, slant: 1.5, overTriangle: 200, crossing: 400 };

// Draws the section with drawMap(box), which has to fit it into the width of that box and the height it is told.
// regions: [{ kind, rectangles or triangles, in mm }]. cuts: of a detail, whose names and sides are buttons, or null
function drawWithMarkers(box, { edges, regions, cuts, height, drawMap }) {
  const stage = document.createElement('div');
  stage.className = 'stage';
  box.replaceChildren(stage);
  const names = regions.map(({ kind }, n) => {
      const name = document.createElement(cuts ? 'button' : 'span');
      Object.assign(name, { className: 'air ' + kind, textContent: AIR_NAMES[kind] });
      if (cuts) {
        Object.assign(name, { type: 'button', title: 'Tap to change what this air is' });
        Object.assign(name.dataset, { action: 'panelAir', value: n });
      }
      stage.append(name);
      return name;
    }),
    sizes = names.map(name => [name.offsetWidth, name.offsetHeight]);
  let plan;
  for (let rows = 1; rows <= MARKER.rows; rows++) {
    plan = planMarkers(regions, sizes, edges, stage.clientWidth, height, rows, !!cuts);
    if (plan.fits) break;
  }
  const { W, H, map, places } = plan,
    holder = document.createElement('div');
  stage.style.height = H + 'px';
  holder.className = 'map';
  holder.style.cssText = `left:${map.x - 1}px;top:${map.y - 1}px;width:${map.w}px`; // its frame is 1 px wide
  stage.prepend(holder);
  drawMap(holder, map.h);
  names.forEach((name, n) => {
    if (!places[n]) return name.remove();
    name.style.left = places[n].x + 'px';
    name.style.top = places[n].y + 'px';
  });
  holder.insertAdjacentHTML('afterend', svg(W, H, 'Which air each name stands for', places.map(place => (place ? arrowTo(place) : '')).join(''), `class="arrows" width="${W}"`)); // prettier-ignore
  if (cuts) nameSides(stage, cuts, map);
}
// The arrow is drawn twice, first wider in the colour of the page, so that it can be seen on any material
function arrowTo({ from, to }) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1,
    [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length],
    { head } = MARKER,
    at = (back, aside) => `${(to[0] - back * ux - aside * uy).toFixed(1)} ${(to[1] - back * uy + aside * ux).toFixed(1)}`,
    line = `M${from.map(v => v.toFixed(1)).join(' ')}L${at(head - 1, 0)}`,
    tip = `M${at(0, 0)}L${at(head, head / 2)}L${at(head, -head / 2)}Z`; // prettier-ignore
  return `<path d="${line}${tip}" fill="none" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round"/><path d="${line}" stroke="var(--ink)" stroke-width="1.75"/><path d="${tip}" fill="var(--ink)"/>`;
}
// A triangle and a word beside every side: filled where the building goes on. On the left and right the word runs upwards
const SIDE_ARROWS = { left: 'M15 5l-8 7 8 7z', right: 'M9 5l8 7-8 7z', top: 'M5 15l7-8 7 8z', bottom: 'M5 9l7 8 7-8z' };
function nameSides(stage, cuts, map) {
  const boxes = triangleBoxes(map);
  for (const [side, path] of Object.entries(SIDE_ARROWS)) {
    const goesOn = !!cuts[side],
      [x, y, w, h] = boxes[side];
    stage.insertAdjacentHTML('beforeend', `<button class="side ${side}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px" data-action="panelCut" data-value="${side}" aria-pressed="${goesOn}" aria-label="${SIDE_NAMES[side]}: the building goes on" title="${goesOn ? 'The building goes on here' : 'Nothing goes on here'}">${symbol(path)}<span>${goesOn ? 'Goes on' : 'Ends'}</span></button>`); // prettier-ignore
  }
}
// [x, y, width, height] in px
function triangleBoxes({ x, y, w, h }) {
  const [thick, long] = [MARKER.side - 2, MARKER.sideLength],
    [middleX, middleY] = [Math.round(x + w / 2 - long / 2), Math.round(y + h / 2 - long / 2)];
  return {
    left: [x - thick - 1, middleY, thick, long],
    right: [x + w + 1, middleY, thick, long],
    top: [middleX, y - thick - 1, long, thick],
    bottom: [middleX, y + h + 1, long, thick],
  };
}

// ---------- where the names go ----------
// Returns { fits, W, H, map: { x, y, w, h }, places: [{ x, y, from, to } or null] } in px of the picture
function planMarkers(regions, sizes, [left, right, bottom, top], W, height, rows, hasSides) {
  const { side, row, leastMap, step, apart } = MARKER,
    band = side + rows * row,
    scale = Math.min(Math.min(W - 2 * side, PANEL_MAP.width) / (right - left), Math.max(leastMap, height - 2 * band) / (top - bottom)), // prettier-ignore
    [w, h] = [(right - left) * scale, (top - bottom) * scale].map(Math.round),
    map = { x: Math.round((W - w) / 2), y: band, w, h },
    H = h + 2 * band,
    airs = findAirs(regions, map, ([x, y]) => [(x - left) * scale, (top - y) * scale]),
    triangles = hasSides ? Object.values(triangleBoxes(map)) : [],
    places = regions.map(() => null);
  // every place for a name of this size: in the rows above and below, and beside the section if there is room
  const spotsFor = ([a, b]) => {
    const spots = [];
    for (let x = 0; x <= W - a; x += step)
      for (let n = 0; n < rows; n++) spots.push([x, band - side - n * row - b], [x, H - band + side + n * row]);
    if (map.x - side >= a)
      for (let y = 0; y <= H - b; y += step) spots.push([map.x - side - a, y], [map.x + w + side, y]);
    return spots;
  };
  const best = n => {
    const others = places.filter((place, m) => place && m !== n),
      [a, b] = sizes[n];
    let found = null,
      least = Infinity;
    for (const [x, y] of spotsFor(sizes[n])) {
      const own = [x, y, a, b];
      if (others.some(o => boxesMeet(own, o.box, apart))) continue;
      const beside = others.filter(o => lineMeets(o.from, o.to, own)).length * COST.crossing;
      if (beside >= least) continue;
      for (const to of airs[n].targets) {
        const from = startOf(own, to),
          [dx, dy] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])],
          length = Math.hypot(dx, dy);
        let cost = beside + length + COST.slant * Math.min(dx, dy);
        if (cost >= least) continue;
        cost += COST.overTriangle * triangles.filter(t => lineMeets(from, to, t)).length;
        cost += COST.crossing * others.filter(o => lineMeets(from, to, o.box) || linesCross(from, to, o.from, o.to)).length; // prettier-ignore
        if (cost >= least) continue;
        cost += COST.overShapes * airs.lengthOutside(n, from, to);
        if (cost < least) [least, found] = [cost, { x, y, from, to, box: own }];
      }
    }
    return found;
  };
  // the narrowest first, as an arrow finds the fewest ways there
  const named = regions
    .flatMap((_, n) => (airs[n].targets.length ? n : []))
    .sort((a, b) => airs[a].most - airs[b].most);
  // one after the other, and then each again with the others where they are now
  for (let round = 0; round < 4; round++) {
    const before = JSON.stringify(places);
    for (const n of named) places[n] = best(n);
    if (JSON.stringify(places) === before) break;
  }
  return { fits: named.every(n => places[n]), W, H, map, places };
}
// Where the arrow leaves a name: straight above or below its end if it can
function startOf([x, y, w, h], [toX, toY]) {
  if (toY > y + h || toY < y) return [clamp(toX, x + MARKER.inset, x + w - MARKER.inset), toY < y ? y : y + h];
  return [toX < x ? x : x + w, y + h / 2];
}
const boxesMeet = ([a, b, c, d], [e, f, g, h], apart) =>
  a < e + g + apart && e < a + c + apart && b < f + h + apart && f < b + d + apart;
const turnOf = ([ax, ay], [bx, by], [x, y]) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
const linesCross = (a, b, c, d) => turnOf(a, b, c) !== turnOf(a, b, d) && turnOf(c, d, a) !== turnOf(c, d, b);
const lineMeets = (a, b, [x, y, w, h]) =>
  linesCross(a, b, [x, y], [x + w, y + h]) || linesCross(a, b, [x + w, y], [x, y + h]);

// For each region the places an arrow may end, well inside it, and how much of an arrow lies over other things
function findAirs(regions, map, toMap) {
  const [columns, rows] = [map.w, map.h].map(v => Math.ceil(v / AIR_CELL)),
    owner = new Int16Array(columns * rows).fill(-1),
    middle = (i, j) => [map.x + (i + 0.5) * AIR_CELL, map.y + (j + 0.5) * AIR_CELL];
  regions.forEach(({ rectangles, triangles }, n) => {
    for (const shape of rectangles ?? triangles) {
      const corners = pairs(shape).map(toMap),
        [from, to] = [Math.min, Math.max].map(end => [0, 1].map(axis => end(...corners.map(c => c[axis])) / AIR_CELL)),
        isIn = rectangles ? () => true : point => new Set(corners.map((c, k) => turnOf(c, corners[(k + 1) % 3], point)).filter(Boolean)).size < 2; // prettier-ignore
      for (let j = Math.max(0, Math.ceil(from[1] - 0.5)); j < rows && j + 0.5 <= to[1]; j++)
        for (let i = Math.max(0, Math.ceil(from[0] - 0.5)); i < columns && i + 0.5 <= to[0]; i++)
          if (isIn([(i + 0.5) * AIR_CELL, (j + 0.5) * AIR_CELL])) owner[j * columns + i] = n;
    }
  });
  // cells to the nearest thing that is not this air
  const free = new Int16Array(owner.length),
    ownerAt = (i, j) => (i < 0 || j < 0 || i >= columns || j >= rows ? -1 : owner[j * columns + i]),
    pass = (i, j, ways) => {
      const own = ownerAt(i, j);
      if (own < 0) return;
      const least = Math.min(...ways.map(([a, b]) => (ownerAt(i + a, j + b) === own ? free[(j + b) * columns + i + a] : 0))) + 1; // prettier-ignore
      free[j * columns + i] = free[j * columns + i] ? Math.min(free[j * columns + i], least) : least;
    };
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) pass(i, j, [[-1, 0], [0, -1], [-1, -1], [1, -1]]); // prettier-ignore
  for (let j = rows; j--; ) for (let i = columns; i--; ) pass(i, j, [[1, 0], [0, 1], [1, 1], [-1, 1]]); // prettier-ignore
  const airs = regions.map(({ usual }, n) => {
    let most = 0;
    owner.forEach((own, cell) => own === n && (most = Math.max(most, free[cell])));
    if (!most || (usual === 'gap' && 2 * most * AIR_CELL < MARKER.leastGap)) return { targets: [] };
    // on the line that is so far inside, which runs all round the air
    const depth = Math.min(most, Math.round(MARKER.into / AIR_CELL)),
      ring = [];
    owner.forEach((own, cell) => own === n && free[cell] === depth && ring.push(cell));
    const every = Math.ceil(ring.length / 30);
    return { most, targets: ring.filter((_, k) => k % every === 0).map(cell => middle(cell % columns, Math.floor(cell / columns))) }; // prettier-ignore
  });
  airs.lengthOutside = (n, from, to) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]),
      steps = Math.ceil(length / 6);
    let outside = 0;
    for (let k = 1; k < steps; k++) {
      const [i, j] = [0, 1].map(axis => Math.floor((from[axis] + ((to[axis] - from[axis]) * k) / steps - [map.x, map.y][axis]) / AIR_CELL)); // prettier-ignore
      if (i >= 0 && j >= 0 && i < columns && j < rows && owner[j * columns + i] !== n) outside++;
    }
    return (outside * length) / Math.max(1, steps);
  };
  return airs;
}
// The room and the outdoor air of a junction, from its solved section
function airsOfSection(map) {
  const { xy, content, parts, triangles } = map,
    shapesOf = air =>
      Array.from(content).flatMap((part, cell) => {
        if (parts[part].air !== air || parts[part].name) return [];
        const corners = [...cornersOfCell(map, cell)].map(n => [xy[2 * n] * 1000, xy[2 * n + 1] * 1000]);
        return [triangles ? corners.flat() : [...corners[0], ...corners[2]]];
      });
  return [['room', 1], ['outdoors', 0]].map(([kind, air]) => ({ kind, [triangles ? 'triangles' : 'rectangles']: shapesOf(air) })); // prettier-ignore
}
