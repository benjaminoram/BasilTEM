// ---------- the ground below a floor or beside a basement wall ----------
// Layers of soil at the outer end of such an element are simulated like any other layer, so that heat and moisture are known on
// both sides of the face where the building meets the ground. The heat that flows round the edge of the building to the open air
// comes from a two-dimensional calculation of the ground, for the yearly means and for the yearly wave of the temperatures. It
// follows the geometry of BS EN ISO 13370 and 10211: a long floor as wide as area / (perimeter / 2), with a wall round it.
// Behind the drawn soil lie a resistance and a virtual temperature, chosen so that the face to the building gets that heat flow.
// design.ground: { humidity 0 to 1 far down in the soil, area m2 and perimeter m of the floor, depth m of the floor below the
// ground outside, or height of the basement wall in it, place }, or null for the simple boundary of a design without soil.
// place: 'cold' for the edge of a floor or the top of a wall, 'deep' for the middle or the foot, null for the mean of the whole

const EDGE_WALL = 0.3, // m, thickness of the outside walls that stand round the floor
  EDGE_STRIP = 0.5, // m, width of the edge of a floor, or height of the top and the foot of a wall
  LEAST_DEPTH_BELOW = 0.05, // m, a floor less deep is level with the ground
  LEAST_REACH = 40, // m of soil beside and below the building, or ten times half the width of the floor
  FINEST_SOIL = 0.03, // m, cells at the edges
  YEARLY = (2 * Math.PI) / (365 * 86400), // 1/s
  LEAST_BEYOND = 0.1, // m2K/W
  // m2/s. Water moves through saturated soil under its own weight, far faster than suction draws it through damp soil
  SATURATED_FLOW = 1e-6;

// How many layers at the outer end are soil
function soilCount(layers) {
  const first = layers.findIndex(L => !L.m.soil);
  return first < 0 ? layers.length : first;
}
const hasSoil = design => design.outside === 'ground' && !!design.ground && soilCount(design.layers) > 0;
// The number of layers that belong to the ground and not to the building
const groundLayers = design => (hasSoil(design) ? soilCount(design.layers) : 0);

// Whether a floor stands over a void above the soil. The foot of the wall beside it then has outdoor air on its other side
const LEAST_VOID = 100; // mm
const isOverVoid = design => design.flow === 'down' && hasSoil(design) && design.layers.some(L => L.m.air && L.d >= LEAST_VOID); // prettier-ignore

// A layer of saturated ground, which gives water as fast as the building takes it
const inWetGround = (design, L, i) => i < groundLayers(design) && design.ground.humidity >= 1 ? { ...L, m: { ...L.m, Dl: () => SATURATED_FLOW } } : { ...L }; // prettier-ignore

// Complex numbers are [real, imaginary]. A wave with the amplitude c is the real part of c · exp(iωt)
const plus = (a, b) => [a[0] + b[0], a[1] + b[1]],
  times = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
  scaled = (a, x) => [a[0] * x, a[1] * x],
  over = (a, b) => scaled(times(a, [b[0], -b[1]]), 1 / (b[0] ** 2 + b[1] ** 2));

// Lines through the given points, close together at each of them. Towards the last one they only grow apart
function linesInSoil(points, finest) {
  const GROWTH = 1.3,
    lines = [points[0]];
  for (let n = 1; n < points.length; n++) {
    const from = points[n - 1],
      isLast = n === points.length - 1,
      length = (points[n] - from) / (isLast ? 1 : 2),
      widths = [];
    for (let next = Math.min(finest, length / 2), total = 0; total < length * 0.999; next *= GROWTH) {
      widths.push(next);
      total += next;
    }
    const fit = length / sum(widths),
      all = isLast ? widths : [...widths, ...[...widths].reverse()];
    let at = from;
    for (const width of all) lines.push((at += width * fit));
    lines[lines.length - 1] = points[n];
  }
  return lines;
}
// Two-dimensional heat flow in the soil round half of a long building. half: of its width, depth: of its floor below the ground,
// wall: thickness, all in m. floorR, wallR and openR: from the room to the soil, and from the soil to the open air, m2K/W.
// k and storage (J/m3K): of the soil. omega: of the wave in 1/s, 0 for steady flow.
// Returns, for the whole floor and wall and their cold and deep strips, { room, open }: heat flow out of the room in W/m2 for one
// degree of the room and none in the open air, and the other way round. Both are complex
function soilSection({ half, depth, wall, floorR, wallR, openR, k, storage, omega, finest = FINEST_SOIL }) {
  const reach = Math.max(LEAST_REACH, 10 * half),
    edge = Math.min(EDGE_STRIP, half / 2),
    strip = Math.min(EDGE_STRIP, depth / 2),
    xs = linesInSoil([0, half - edge, half, half + wall, half + wall + reach], finest),
    ys = linesInSoil(depth ? [0, strip, depth, depth + reach] : [0, reach], finest), // downwards
    [columns, rows] = [xs.length - 1, ys.length - 1],
    n = columns * rows,
    span = rows + 1, // of the band: each cell is linked with the next one down and the next one outwards
    [re, im] = [new Float64Array(n * span), new Float64Array(n * span)],
    rhs = ['room', 'open'].map(() => [new Float64Array(n), new Float64Array(n)]),
    width = i => xs[i + 1] - xs[i],
    height = j => ys[j + 1] - ys[j],
    isSoil = (i, j) => ys[j] >= depth || xs[i] >= half + wall,
    faces = []; // { cell, G, area, parts }
  const surface = (cell, G, area, parts) => {
    re[cell * span] += G;
    if (parts) faces.push({ cell, G, area, parts });
    rhs[parts ? 0 : 1][0][cell] += G;
  };
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const cell = i * rows + j,
        [w, h] = [width(i), height(j)];
      if (!isSoil(i, j)) {
        re[cell * span] = 1;
        continue;
      }
      im[cell * span] = omega * storage * w * h;
      const link = (next, step, G) => {
        re[cell * span] += G;
        re[next * span] += G;
        re[cell * span + step] -= G;
      };
      if (j + 1 < rows) link(cell + 1, 1, (k * w * 2) / (h + height(j + 1)));
      if (i + 1 < columns && isSoil(i + 1, j)) link(cell + rows, rows, (k * h * 2) / (w + width(i + 1)));
      if (ys[j] === depth && xs[i] < half)
        surface(cell, w / (floorR + h / 2 / k), w, ['floor', ...(xs[i] >= half - edge ? ['floorCold'] : []), ...(xs[i] < half / 2 ? ['floorDeep'] : [])]); // prettier-ignore
      if (j === 0 && xs[i] >= half + wall) surface(cell, w / (openR + h / 2 / k), w, null);
      if (ys[j] < depth && xs[i] === half + wall)
        surface(cell, h / (wallR + w / 2 / k), h, ['wall', ys[j] < strip ? 'wallCold' : '', ys[j + 1] > depth - strip + 1e-9 ? 'wallDeep' : '']); // prettier-ignore
    }
  // elimination within the band. The matrix is symmetric, so its upper half will do
  for (let i = 0; i < n; i++) {
    const at = i * span,
      size = re[at] ** 2 + im[at] ** 2,
      [p, q] = [re[at] / size, -im[at] / size];
    for (let a = 1; a < span && i + a < n; a++) {
      const [x, y] = [re[at + a], im[at + a]];
      if (x === 0 && y === 0) continue;
      const [u, v] = [x * p - y * q, x * q + y * p],
        row = (i + a) * span - a;
      for (let b = a; b < span; b++) {
        re[row + b] -= u * re[at + b] - v * im[at + b];
        im[row + b] -= u * im[at + b] + v * re[at + b];
      }
      for (const [r, m] of rhs) {
        r[i + a] -= u * r[i] - v * m[i];
        m[i + a] -= u * m[i] + v * r[i];
      }
    }
  }
  for (const [r, m] of rhs)
    for (let i = n - 1; i >= 0; i--) {
      const at = i * span;
      let [x, y] = [r[i], m[i]];
      for (let a = 1; a < span && i + a < n; a++) {
        x -= re[at + a] * r[i + a] - im[at + a] * m[i + a];
        y -= re[at + a] * m[i + a] + im[at + a] * r[i + a];
      }
      [r[i], m[i]] = over([x, y], [re[at], im[at]]);
    }
  const flows = {};
  for (const part of ['floor', 'floorCold', 'floorDeep', 'wall', 'wallCold', 'wallDeep']) {
    const own = faces.filter(({ parts }) => parts.includes(part)),
      area = sum(own.map(face => face.area)),
      mean = value =>
        scaled(
          [0, 1].map(c => sum(own.map(face => value(face)[c]))),
          1 / area,
        );
    if (!area) continue;
    flows[part] = {
      room: mean(({ cell, G }) => [G * (1 - rhs[0][0][cell]), -G * rhs[0][1][cell]]),
      open: mean(({ cell, G }) => [-G * rhs[1][0][cell], -G * rhs[1][1][cell]]),
    };
  }
  return flows;
}

const knownGround = new Map(), // sections already worked out
  MOST_KNOWN = 60;
// Heat flow from the room through a floor or basement wall with a resistance R of its own (m2K/W) into the ground:
// { U, local, room, open }. U: of the whole, local: at the place of the design, W/m2K. room and open: for a yearly wave, see above.
// The walls and the floor of a basement are taken to be insulated alike
function groundTransfer({ flow, layers, ground }, R) {
  const { k, rho, c } = layers[0].m, // of the soil
    isWall = flow === 'side',
    section = {
      ...{ half: ground.area / ground.perimeter, wall: EDGE_WALL, k, storage: rho * c, openR: 0.04 },
      depth: ground.depth < LEAST_DEPTH_BELOW ? 0 : ground.depth,
      floorR: RSI.down + R,
      wallR: RSI.side + R,
    },
    key = JSON.stringify(section);
  if (!knownGround.has(key)) {
    if (knownGround.size >= MOST_KNOWN) knownGround.clear();
    knownGround.set(
      key,
      [0, YEARLY].map(omega => soilSection({ ...section, omega })),
    );
  }
  const [steadily, yearly] = knownGround.get(key),
    whole = isWall ? 'wall' : 'floor',
    part = whole + ({ cold: 'Cold', deep: 'Deep' }[ground.place] ?? '');
  return { U: steadily[whole].room[0], local: steadily[part].room[0], ...yearly[part] };
}
// Mean and yearly wave of twelve monthly means: { mean, wave }, the wave with the start of the year as time 0
function yearlyWave(months) {
  const part = f => sum(months.map((t, m) => t * f((2 * Math.PI * (m + 0.5)) / 12))) / 6;
  return { mean: sum(months) / 12, wave: [part(Math.cos), -part(Math.sin)] };
}
// A wave of temperature and outward heat flow { T, q } on one side of a layer of soil, d m thick, on its other side
function throughSoil({ T, q }, d, { k, rho, c }) {
  const root = Math.sqrt((YEARLY * rho * c) / k / 2),
    [x, kg] = [root * d, [k * root, k * root]],
    cosh = [Math.cosh(x) * Math.cos(x), Math.sinh(x) * Math.sin(x)],
    sinh = [Math.sinh(x) * Math.cos(x), Math.cosh(x) * Math.sin(x)];
  return {
    T: plus(times(T, cosh), scaled(over(times(q, sinh), kg), -1)),
    q: plus(times(q, cosh), scaled(times(times(T, sinh), kg), -1)),
  };
}
// What lies beyond the drawn soil: { beyond: its resistance, temperature(hour) behind that, face(hour): temperature where the
// building meets the soil }. R: of the construction, T: hourly outdoor temperature, Ti: twelve monthly means of the room
function groundBeyond(design, R, T, Ti) {
  const { local, room: fromRoom, open: fromOpen } = groundTransfer(design, R),
    inside = RSI[design.flow] + R,
    soils = design.layers.slice(0, groundLayers(design)),
    soilR = sum(soils.map(L => L.d / 1000 / L.m.k)),
    beyond = Math.max(LEAST_BEYOND, 1 / local - inside - soilR),
    [room, air] = [yearlyWave(Ti), yearlyWave(monthlyMeans(T))],
    flow = local * (room.mean - air.mean),
    q = plus(times(fromRoom, room.wave), times(fromOpen, air.wave)),
    atFace = { T: plus(room.wave, scaled(q, -inside)), q },
    behind = soils.reduceRight((side, L) => throughSoil(side, L.d / 1000, L.m), atFace);
  const through =
    (mean, [a, b]) =>
    hour => {
      const angle = (2 * Math.PI * hour) / HOURS;
      return mean + a * Math.cos(angle) - b * Math.sin(angle);
    };
  return {
    beyond,
    temperature: through(room.mean - flow * (inside + soilR + beyond), plus(behind.T, scaled(behind.q, -beyond))),
    face: through(room.mean - flow * inside, atFace.T),
  };
}
