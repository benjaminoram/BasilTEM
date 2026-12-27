// ---------- chimney stacks through a ceiling or roof ----------
// A masonry stack rises from the heated room, through the insulation, into the cold loft or the open air. Heat flows up the
// brickwork past the insulation, and the surfaces around the stack get colder. Steady conduction in three dimensions, with
// finite volumes, as in ISO 10211. Temperatures run from 0 outside to 1 in the room.
// A stack is { flues, flueSize, wall, conductivity, air, flow, gap, wrap, breastHeight, onPartyWall }, all sizes in m:
//   air   what fills the flues: 'room' (room air rising, flow in m3/h for each flue), 'outside' (outdoor air), 'still' or 'fill'
//   gap   strip without insulation around the stack. wrap: { thickness, height } of insulation around it above the roof layers

const ROOM = -1,
  OPEN_AIR = -2,
  FLUE = -3; // what a cell without material holds
const FLUE_FILM = 0.13, // m2K/W on the flue walls
  FLUE_FILL = 0.045, // W/mK, loose insulation
  WRAP_CONDUCTIVITY = 0.037,
  AIR_CAPACITY = 0.335; // Wh/m3K
const STACK_ABOVE = 1.5, // m of stack above the roof layers. The heat in brickwork is lost well within this height
  BREAST_BELOW = 1.2, // m of stack in the room that matters, unless outdoor air cools all of it
  ROOF_AROUND = 1; // m of ceiling around the stack

// Grid lines at every given position, with cells of the smallest size there and wider ones in between
function gradedLines(positions, smallest, growth = 1.45) {
  const at = [...new Set(positions.map(p => +p.toFixed(6)))].sort((a, b) => a - b),
    lines = [at[0]];
  for (let i = 1; i < at.length; i++) {
    const width = at[i] - at[i - 1],
      sizes = [],
      left = [],
      right = [];
    let size = smallest,
      used = 0;
    while (used + 2 * size < width) {
      left.push(size);
      right.unshift(size);
      used += 2 * size;
      size *= growth;
    }
    if (width - used > size / 2 || !left.length) left.push(width - used);
    sizes.push(...left, ...right);
    const scale = width / sum(sizes);
    let x = at[i - 1];
    for (const s of sizes) lines.push((x += s * scale));
    lines[lines.length - 1] = at[i];
  }
  return lines;
}

// Prepares steady conduction in a block of cells. contentOf(i, j, k) gives the conductivity of a cell, or ROOM, OPEN_AIR or
// FLUE. films: for these three, the surface resistance { side, level } on upright and on level faces. No heat flows through
// the sides of the block. The returned solve(airOf) takes the air temperature by content and height.
function conductionBlock(xs, ys, zs, contentOf, films) {
  const size = [xs, ys, zs].map(a => a.length - 1),
    [nx, ny, nz] = size,
    N = nx * ny * nz,
    step = [ny * nz, nz, 1],
    widths = [xs, ys, zs].map(a => a.slice(1).map((v, i) => v - a[i])),
    content = new Float64Array(N),
    diagonal = new Float64Array(N),
    links = step.map(() => new Float64Array(N)), // to the next cell in x, y and z
    faces = [], // between material and air: { cell, content, k, area, conductance, R }
    T = new Float64Array(N).fill(0.5);
  for (let i = 0, c = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++, c++) content[c] = contentOf(i, j, k);
  for (let i = 0, c = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++, c++) {
        const index = [i, j, k],
          d = [widths[0][i], widths[1][j], widths[2][k]];
        for (let axis = 0; axis < 3; axis++) {
          if (index[axis] + 1 >= size[axis]) continue;
          const next = c + step[axis],
            half = [d[axis] / 2, widths[axis][index[axis] + 1] / 2],
            area = (d[0] * d[1] * d[2]) / d[axis];
          if (content[c] > 0 && content[next] > 0) {
            const g = area / (half[0] / content[c] + half[1] / content[next]);
            links[axis][c] = g;
            diagonal[c] += g;
            diagonal[next] += g;
          } else if (content[c] > 0 || content[next] > 0) {
            const [cell, air, reach] = content[c] > 0 ? [c, next, half[0]] : [next, c, half[1]],
              R = films[content[air]][axis === 2 ? 'level' : 'side'],
              conductance = area / (reach / content[cell] + R);
            diagonal[cell] += conductance;
            faces.push({ cell, content: content[air], k: axis === 2 ? null : k, area, conductance, R });
          }
        }
      }
  for (let c = 0; c < N; c++) if (!diagonal[c]) diagonal[c] = 1; // air, or cut off
  const [linkX, linkY, linkZ] = links,
    [sx, sy] = step;
  // incomplete Cholesky factor: only its diagonal differs from the matrix
  const factor = new Float64Array(N);
  for (let c = 0; c < N; c++) {
    let d = diagonal[c];
    if (c >= 1) d -= linkZ[c - 1] ** 2 * factor[c - 1];
    if (c >= sy) d -= linkY[c - sy] ** 2 * factor[c - sy];
    if (c >= sx) d -= linkX[c - sx] ** 2 * factor[c - sx];
    factor[c] = 1 / d;
  }
  function multiply(p, out) {
    for (let c = 0; c < N; c++) {
      let s = diagonal[c] * p[c];
      if (c >= 1) s -= linkZ[c - 1] * p[c - 1];
      if (c + 1 < N) s -= linkZ[c] * p[c + 1];
      if (c >= sy) s -= linkY[c - sy] * p[c - sy];
      if (c + sy < N) s -= linkY[c] * p[c + sy];
      if (c >= sx) s -= linkX[c - sx] * p[c - sx];
      if (c + sx < N) s -= linkX[c] * p[c + sx];
      out[c] = s;
    }
  }
  function precondition(r, z) {
    for (let c = 0; c < N; c++) {
      let s = r[c];
      if (c >= 1) s += linkZ[c - 1] * z[c - 1];
      if (c >= sy) s += linkY[c - sy] * z[c - sy];
      if (c >= sx) s += linkX[c - sx] * z[c - sx];
      z[c] = s * factor[c];
    }
    for (let c = N - 1; c >= 0; c--) {
      let s = 0;
      if (c + 1 < N) s += linkZ[c] * z[c + 1];
      if (c + sy < N) s += linkY[c] * z[c + sy];
      if (c + sx < N) s += linkX[c] * z[c + sx];
      z[c] += s * factor[c];
    }
  }
  const dot = (a, b) => {
    let s = 0;
    for (let c = 0; c < N; c++) s += a[c] * b[c];
    return s;
  };
  // Conjugate gradients, from the last solution
  function solve(airOf) {
    const r = new Float64Array(N),
      z = new Float64Array(N),
      q = new Float64Array(N);
    for (const f of faces) {
      f.air = airOf(f.content, f.k);
      r[f.cell] += f.conductance * f.air;
    }
    const goal = 1e-6 * Math.sqrt(dot(r, r));
    multiply(T, q);
    for (let c = 0; c < N; c++) r[c] -= content[c] > 0 ? q[c] : r[c];
    for (let c = 0; c < N; c++) if (!(content[c] > 0)) T[c] = 0;
    precondition(r, z);
    const p = z.slice();
    let rz = dot(r, z);
    for (let n = 0; n < 1000 && Math.sqrt(dot(r, r)) > goal; n++) {
      multiply(p, q);
      const a = rz / dot(p, q);
      for (let c = 0; c < N; c++) {
        T[c] += a * p[c];
        r[c] -= a * q[c];
      }
      precondition(r, z);
      const next = dot(r, z),
        b = next / rz;
      rz = next;
      for (let c = 0; c < N; c++) p[c] = z[c] + b * p[c];
    }
    for (const f of faces) {
      f.flow = f.conductance * (f.air - T[f.cell]); // from the air into the material
      f.surface = f.air - (f.flow / f.area) * f.R;
    }
    return { T, content, faces, flowFrom: air => sum(faces.filter(f => f.content === air).map(f => f.flow)) };
  }
  return solve;
}

const stackLength = s => s.flues * (s.flueSize + s.wall) + s.wall,
  stackDepth = s => s.flueSize + 2 * s.wall;
// The quarter of the stack and ceiling to one side of both centre lines, or the half beside a party wall, where the wall is
// the plane of symmetry: x along the row of flues, y across it, z upwards from the ceiling.
function stackGeometry(layers, stack, finest) {
  const { flues, flueSize, wall, gap, wrap, onPartyWall } = stack,
    length = stackLength(stack),
    depth = stackDepth(stack),
    halfLength = length / 2,
    reachY = onPartyWall ? depth : depth / 2, // of the stack
    flueX = [], // [from, to] of each flue on this side of the middle
    flueY = onPartyWall ? [wall, wall + flueSize] : [0, flueSize / 2],
    below = stack.air === 'outside' ? stack.breastHeight : BREAST_BELOW;
  for (let n = 0; n < flues; n++) {
    const from = wall + n * (flueSize + wall) - halfLength;
    if (from + flueSize > 1e-9) flueX.push([Math.max(0, from), from + flueSize]);
  }
  const levels = [0]; // upper side of each layer, from the ceiling
  for (const L of layers) levels.push(levels[levels.length - 1] + L.d / 1000);
  const top = levels[levels.length - 1],
    rings = [0, gap, wrap.thickness].filter((d, i) => !i || d > 0);
  return {
    halfLength,
    reachY,
    flueX,
    flueY,
    levels,
    top,
    parts: onPartyWall ? 2 : 4,
    xs: gradedLines([0, ...flueX.flat(), ...rings.map(d => halfLength + d), halfLength + ROOF_AROUND], finest),
    ys: gradedLines([0, ...flueY, ...rings.map(d => reachY + d), reachY + ROOF_AROUND], finest),
    zs: gradedLines(
      [-below, ...levels, ...(wrap.thickness > 0 ? [top + wrap.height] : []), top + STACK_ABOVE + wrap.height],
      finest,
    ),
  };
}
// What each cell holds, as conductionBlock() asks. layers: from the ceiling upwards
function stackContent(layers, stack, geometry) {
  const { halfLength, reachY, flueX, flueY, levels, top, xs, ys, zs } = geometry,
    { air, flueSize, gap, wrap, conductivity } = stack,
    middle = (a, i) => (a[i] + a[i + 1]) / 2,
    inFlue = { still: flueSize / airLayerR(flueSize, 'side'), fill: FLUE_FILL }[air] ?? FLUE,
    // the strip is open to the loft where nothing but insulation lies above it
    isOpen = layers.map((L, i) => layers.slice(i).every(above => above.m.ins)),
    gapFill = gap > 0 ? gap / airLayerR(gap, 'side') : 0;
  return (i, j, k) => {
    const x = middle(xs, i),
      y = middle(ys, j),
      z = middle(zs, k);
    if (x < halfLength && y < reachY)
      return y > flueY[0] && y < flueY[1] && flueX.some(([from, to]) => x > from && x < to) ? inFlue : conductivity;
    const distance = Math.max(x - halfLength, y - reachY);
    if (z < 0) return ROOM;
    if (z > top) return distance < wrap.thickness && z < top + wrap.height ? WRAP_CONDUCTIVITY : OPEN_AIR;
    let l = 0;
    while (l < layers.length - 1 && z > levels[l + 1]) l++;
    if (layers[l].m.ins && distance < gap) return isOpen[l] ? OPEN_AIR : gapFill;
    return layers[l].m.k;
  };
}
// Room air cools as it rises in the flue. Its temperature and that of the brickwork are worked out in turn.
function solveStack(solve, stack, geometry) {
  const levels = geometry.zs.length - 1,
    flueAir = new Float64Array(levels).fill(stack.air === 'room' ? 1 : 0),
    airOf = (content, k) => (content === FLUE ? flueAir[k] : content === ROOM ? 1 : 0);
  let solved = solve(airOf);
  if (stack.air !== 'room') return solved;
  const capacity = (AIR_CAPACITY * stack.flow * stack.flues) / geometry.parts; // W/K
  for (let round = 0; round < 25; round++) {
    const conductance = new Float64Array(levels),
      wall = new Float64Array(levels); // sum of conductance times wall temperature
    for (const f of solved.faces)
      if (f.content === FLUE) {
        conductance[f.k] += f.conductance;
        wall[f.k] += f.conductance * solved.T[f.cell];
      }
    let air = 1,
      change = 0;
    for (let k = 0; k < levels; k++) {
      air = (capacity * air + wall[k]) / (capacity + conductance[k]);
      change = Math.max(change, Math.abs(air - flueAir[k]));
      flueAir[k] = air;
    }
    if (change < 5e-4) break;
    solved = solve(airOf);
  }
  return { ...solved, flueAir };
}
// Temperatures in an upright section across the row of flues, through the middle of a flue. solid: 1 for material, 0 for air
function stackSection({ T, content, flueAir }, { xs, ys, zs, flueX }) {
  const x = (flueX[0][0] + flueX[0][1]) / 2,
    i = xs.findIndex((from, n) => x >= from && x < xs[n + 1]),
    [ny, nz] = [ys.length - 1, zs.length - 1],
    cells = [],
    solid = [];
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++) {
      const c = (i * ny + j) * nz + k,
        air = { [ROOM]: 1, [OPEN_AIR]: 0, [FLUE]: flueAir?.[k] ?? 0 }[content[c]];
      cells.push(+(air ?? T[c]).toFixed(4));
      solid.push(content[c] > 0 ? 1 : 0);
    }
  return { ys, zs, cells, solid };
}

const stackResults = new Map(), // already worked out, by geometry
  STACKS_KEPT = 40;
// Effect of one stack on the roof: loss chi in W/K, on top of the plain roof with the stack's own area counted as roof, and
// the lowest temperature factor on the ceiling and the chimney breast, with 0.25 m2K/W on the room side.
// layers: outside to room, without membranes
function stackEffect(layers, stack, Rse, Rsi, finest = 0.018) {
  const key = JSON.stringify([layers.map(L => [L.d, L.m.k, !!L.m.ins]), stack, Rse, Rsi, finest]);
  if (stackResults.has(key)) return stackResults.get(key);
  const upwards = [...layers].reverse(),
    geometry = stackGeometry(upwards, stack, finest),
    { xs, ys, zs, parts } = geometry,
    contentOf = stackContent(upwards, stack, geometry),
    outside = { side: Rse, level: Rse },
    flue = { side: FLUE_FILM, level: FLUE_FILM },
    solveWith = room =>
      solveStack(
        conductionBlock(xs, ys, zs, contentOf, { [ROOM]: room, [OPEN_AIR]: outside, [FLUE]: flue }),
        stack,
        geometry,
      );
  const heat = solveWith({ side: RSI.side, level: Rsi }),
    plainU = 1 / (Rse + Rsi + sum(layers.map(L => L.d / 1000 / L.m.k))),
    area = xs[xs.length - 1] * ys[ys.length - 1],
    loss = (heat.flowFrom(ROOM) - plainU * area) * parts;
  const cold = solveWith({ side: 0.25, level: 0.25 });
  const effect = {
    loss,
    factor: Math.min(...cold.faces.filter(f => f.content === ROOM).map(f => f.surface)),
    airLoss: stack.air === 'room' ? AIR_CAPACITY * stack.flow * stack.flues : null, // W/K, room air leaving by the flues
    section: { ...stackSection(cold, geometry), levels: geometry.levels, reach: geometry.reachY, flue: geometry.flueY },
  };
  if (stackResults.size >= STACKS_KEPT) stackResults.delete(stackResults.keys().next().value);
  stackResults.set(key, effect);
  return effect;
}
