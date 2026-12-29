// ---------- the picture of the Heat tab: the section with free space round it, where the names of the airs stand ----------
// Each name has an arrow that ends in its air. Between the names and the section are the triangles of the sides
const AIR_NAMES = { room: 'Room', outdoors: 'Outdoors', gap: 'Still air' };
const MARKER = {
  beyond: 26, // px that the picture goes on past a side where the building does, fading out
  side: 30, // px round the section, for the triangles
  sideLength: 96, // px, of a triangle with its word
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
// regions: [{ kind, rectangles or triangles, in mm }]. cuts: of a detail, whose names and sides are buttons, or null.
// beyond: what meets those sides, see partsAtSides() in the engine
function drawWithMarkers(box, { edges, regions, cuts, beyond = [], height, drawMap }) {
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
    plan = planMarkers(regions, sizes, edges, stage.clientWidth, height, rows, cuts);
    if (plan.fits) break;
  }
  const { W, H, map, places } = plan,
    holder = document.createElement('div');
  stage.style.height = H + 'px';
  holder.className = 'map';
  holder.style.cssText = `left:${map.x - 1}px;top:${map.y - 1}px;width:${map.w}px`; // its frame is 1 px wide
  stage.prepend(holder);
  drawMap(holder, map.h);
  const toStage = ([x, y]) => [map.x + ((x - edges[0]) * map.w) / (edges[1] - edges[0]), map.y + ((edges[3] - y) * map.h) / (edges[3] - edges[2])]; // prettier-ignore
  holder.insertAdjacentHTML('beforebegin', svg(W, H, 'Heated rooms', roomsIn(regions, toStage, map, cuts, beyond), `class="rooms" width="${W}" style="mask-image:${fadesPast(map, cuts)}"`)); // prettier-ignore
  if (beyond.length) drawBeyond(stage, holder, beyond, toStage, map, [W, H]);
  names.forEach((name, n) => {
    if (!places[n]) return name.remove();
    name.style.left = places[n].x + 'px';
    name.style.top = places[n].y + 'px';
  });
  holder.insertAdjacentHTML('afterend', svg(W, H, 'Which air each name stands for', places.map(place => (place ? arrowTo(place) : '')).join(''), `class="arrows" width="${W}"`)); // prettier-ignore
  if (cuts) nameSides(stage, cuts, map);
}
// The air of all rooms, as one shape. It goes on past the sides where the building does, beside the elements there
const roomsIn = (regions, toStage, map, cuts, beyond) => {
  const pieces = regions
      .filter(({ kind }) => kind === 'room')
      .flatMap(({ rectangles, triangles }) => triangles ?? rectangles.map(([a, b, c, d]) => [a, b, c, b, c, d, a, d]))
      .map(corners => pairs(corners).map(toStage)),
    outlines = [...pieces, ...roomsBeyond(pieces, toStage, map, cuts, beyond)].map(points => `M${points.map(p => p.map(v => v.toFixed(2)).join(' ')).join('L')}Z`); // prettier-ignore
  return `<path d="${outlines.join('')}"/>`;
};
function roomsBeyond(pieces, toStage, map, cuts, beyond) {
  const past = roomBeyond(cuts),
    isAt = (a, b) => Math.abs(a - b) < 0.5, // px
    sides = [
      { axis: 0, at: map.x, by: -past.left },
      { axis: 0, at: map.x + map.w, by: past.right },
      { axis: 1, at: map.y, by: -past.top },
      { axis: 1, at: map.y + map.h, by: past.bottom },
    ].filter(({ by }) => by),
    // an element that leans takes the air beside it along
    ends = beyond.flatMap(({ points, out }) => [points[0], points.at(-1)].map(point => ({ point: toStage(point), way: [out[0], -out[1]] }))), // prettier-ignore
    moved = (point, { axis, by }) => {
      const way = ends.find(end => end.point.every((v, i) => isAt(v, point[i])))?.way,
        lean = way && way[axis] * by > 0 ? way[1 - axis] / Math.abs(way[axis]) : 0,
        to = [...point];
      to[axis] += by;
      to[1 - axis] += lean * Math.abs(by);
      return to;
    },
    list = [];
  for (const side of sides)
    for (const piece of pieces)
      piece.forEach((a, n) => {
        const b = piece[(n + 1) % piece.length];
        if ([a, b].every(point => isAt(point[side.axis], side.at))) list.push([a, b, moved(b, side), moved(a, side)]);
      });
  // the corner between two such sides
  for (const { at: x, by: dx } of sides.filter(({ axis }) => axis === 0))
    for (const { at: y, by: dy } of sides.filter(({ axis }) => axis === 1))
      if (pieces.some(piece => piece.some(point => isAt(point[0], x) && isAt(point[1], y)))) list.push([[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy]]); // prettier-ignore
  return list;
}
// The masks that fade a drawing out past those sides, one for each direction
const fadesPast = ({ x, y, w, h }, cuts) => {
  const { left, right, top, bottom } = roomBeyond(cuts),
    fade = (way, from, before, size, after) => `linear-gradient(${way}, #0000 ${from - before}px, #000 ${from}px, #000 ${from + size}px, #0000 ${from + size + after}px)`; // prettier-ignore
  return `${fade('to right', x, left, w, right)}, ${fade('to bottom', y, top, h, bottom)}`;
};
// A short piece of everything that goes on past a side, in the colours that it has there and along its own direction
function drawBeyond(stage, holder, beyond, toStage, map, [W, H]) {
  const own = holder.querySelector('canvas'),
    shown = own?.getContext('2d').getImageData(0, 0, own.width, own.height),
    dark = pageTheme() === 'dark' ? 1 : 0,
    // the colour in the picture, or without a result that of the material
    colourAt = ([x, y], part) => {
      if (!shown) {
        const shade = partShades(part)[dark];
        return shade.length === 7 ? [...rgbOf(shade), 255] : null;
      }
      const at = clamp(Math.floor(((y - map.y) * shown.height) / map.h), 0, shown.height - 1) * shown.width + clamp(Math.floor(((x - map.x) * shown.width) / map.w), 0, shown.width - 1); // prettier-ignore
      return shown.data.subarray(4 * at, 4 * at + 4);
    },
    sharp = 2, // canvas px for each px
    [canvas, piece] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: W * sharp, height: H * sharp })), // prettier-ignore
    drawing = piece.getContext('2d'),
    ink = getComputedStyle(stage).color,
    line = path => {
      drawing.beginPath();
      for (const [x, y] of path) drawing.lineTo(x, y);
    };
  canvas.className = 'beyond';
  canvas.style.cssText = `width:${W}px;height:${H}px`;
  drawing.scale(sharp, sharp);
  for (const { points, parts, out } of beyond) {
    const ends = points.map(toStage),
      [first, last] = [ends[0], ends.at(-1)],
      cut = unitOfPx([last[0] - first[0], last[1] - first[1]]),
      way = [out[0], -out[1]],
      side = Math.sign(way[1] * cut[0] - way[0] * cut[1]) || 1,
      square = Math.abs(way[1] * cut[0] - way[0] * cut[1]) || 1,
      // as deep everywhere, measured at right angles to the cut
      far = way.map(v => (v * MARKER.beyond) / square),
      moved = ([x, y]) => [x + far[0], y + far[1]];
    parts.forEach((part, n) => {
      const [a, b] = [ends[n], ends[n + 1]],
        steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * sharp)),
        at = k => [0, 1].map(i => a[i] + ((b[i] - a[i]) * Math.min(k, steps)) / steps);
      for (let k = 0; k < steps; k++) {
        const [x, y] = at(k + 0.5),
          colour = colourAt([x - way[0] * 1.5, y - way[1] * 1.5], part);
        if (!colour?.[3]) continue;
        // each laps under the next, so that no seam is left
        const [from, to] = [at(k), at(k + (colour[3] < 255 ? 1 : 2))];
        drawing.fillStyle = `rgb(${colour[0]} ${colour[1]} ${colour[2]} / ${colour[3] / 255})`;
        line([from, to, moved(to), moved(from)]);
        drawing.fill();
      }
    });
    drawing.strokeStyle = ink;
    drawing.globalAlpha = 0.6;
    for (const end of ends) {
      line([end, moved(end)]);
      drawing.stroke();
    }
    drawing.globalAlpha = 1;
    // all of it fades together
    const fade = drawing.createLinearGradient(...first, first[0] - cut[1] * side * MARKER.beyond, first[1] + cut[0] * side * MARKER.beyond); // prettier-ignore
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, '#0000');
    drawing.globalCompositeOperation = 'destination-in';
    drawing.fillStyle = fade;
    drawing.fillRect(0, 0, W, H);
    drawing.globalCompositeOperation = 'source-over';
    canvas.getContext('2d').drawImage(piece, 0, 0);
    drawing.clearRect(0, 0, W, H);
  }
  holder.after(canvas);
}
const unitOfPx = ([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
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
  const boxes = triangleBoxes(map, cuts);
  for (const [side, path] of Object.entries(SIDE_ARROWS)) {
    const goesOn = !!cuts[side],
      [x, y, w, h] = boxes[side];
    stage.insertAdjacentHTML('beforeend', `<button class="side ${side}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px" data-action="panelCut" data-value="${side}" data-on="${goesOn}" aria-label="${SIDE_NAMES[side]}: ${goesOn ? 'Continues' : 'Ends'}" title="${goesOn ? 'The building continues here' : 'The building ends here'}">${symbol(path)}<span>${goesOn ? 'Continues' : 'Ends'}</span></button>`); // prettier-ignore
  }
}
// px that the picture goes on past each side
const roomBeyond = cuts => Object.fromEntries(Object.keys(SIDE_ARROWS).map(side => [side, cuts?.[side] ? MARKER.beyond : 0])); // prettier-ignore
// [x, y, width, height] in px
function triangleBoxes({ x, y, w, h }, cuts) {
  const [thick, long] = [MARKER.side - 2, MARKER.sideLength],
    [middleX, middleY] = [Math.round(x + w / 2 - long / 2), Math.round(y + h / 2 - long / 2)],
    past = roomBeyond(cuts);
  return {
    left: [x - past.left - thick - 1, middleY, thick, long],
    right: [x + w + past.right + 1, middleY, thick, long],
    top: [middleX, y - past.top - thick - 1, long, thick],
    bottom: [middleX, y + h + past.bottom + 1, long, thick],
  };
}

// ---------- where the names go ----------
// Returns { fits, W, H, map: { x, y, w, h }, places: [{ x, y, from, to } or null] } in px of the picture
function planMarkers(regions, sizes, [left, right, bottom, top], W, height, rows, cuts) {
  const { side, row, leastMap, step, apart } = MARKER,
    past = roomBeyond(cuts),
    [before, after] = [side + past.left, side + past.right], // beside the section
    [above, below] = [past.top, past.bottom].map(own => side + own + rows * row),
    scale = Math.min(Math.min(W - before - after, PANEL_MAP.width) / (right - left), Math.max(leastMap, height - above - below) / (top - bottom)), // prettier-ignore
    [w, h] = [(right - left) * scale, (top - bottom) * scale].map(Math.round),
    map = { x: Math.round(before + (W - before - after - w) / 2), y: above, w, h },
    H = h + above + below,
    airs = findAirs(regions, map, ([x, y]) => [(x - left) * scale, (top - y) * scale]),
    triangles = cuts ? Object.values(triangleBoxes(map, cuts)) : [],
    places = regions.map(() => null);
  // every place for a name of this size: in the rows above and below, and beside the section if there is room
  const spotsFor = ([a, b]) => {
    const spots = [];
    for (let x = 0; x <= W - a; x += step)
      for (let n = 0; n < rows; n++) spots.push([x, (rows - n) * row - b], [x, H - (rows - n) * row]);
    for (let y = 0; y <= H - b; y += step) {
      if (map.x - before >= a) spots.push([map.x - before - a, y]);
      if (map.x + w + after + a <= W) spots.push([map.x + w + after, y]);
    }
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
