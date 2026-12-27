// ---------- thermal bridges ----------
// Metal parts that cross the insulation. Each one is described by
//   point: { id, kind: 'point', perArea, loss }                         loss chi in W/K (BR 443 clause 4.8.5: U = U0 + n chi)
//   line:  { id, kind: 'line', spacing, shape, conductivity, loss? }    loss psi in W/mK (BR 443 clause 4.8.4: U = U0 + psi / spacing)
//   stack: { id, kind: 'stack', perArea, ...stack }                     a chimney stack through a roof, see chimney.js. Its loss chi in
//                                                                       W/K is worked out in three dimensions
// A line loss that is left out is worked out for the wall in two dimensions.

// Insulation layers that a fixing in the ventilated cavity crosses: { vented, first, last }, or null if there are none.
function crossedInsulation(layers) {
  const vented = layers.findLastIndex(L => L.m.air && L.airChanges > 0);
  let first = -1,
    last = -1;
  for (let i = vented + 1; i < layers.length; i++) {
    const L = layers[i];
    if (L.m.ins && !L.bridged) {
      if (first < 0) first = i;
      last = i;
    } else if (first >= 0 && !L.m.mem) break;
    else if (first < 0 && L.m.ins) break;
  }
  return first < 0 ? null : { vented, first, last };
}
// Wind posts count only where they cross the cavity insulation, so the wall also needs a masonry leaf on each side of it.
function postZone(layers) {
  const zone = crossedInsulation(layers);
  if (!zone) return null;
  const isLeaf = L => L.m.min && !L.m.ins && L.d >= 60;
  let innerLeaf = zone.last + 1;
  while (layers[innerLeaf] && layers[innerLeaf].m.mem) innerLeaf++;
  const found = layers[innerLeaf] && isLeaf(layers[innerLeaf]) && layers.slice(0, zone.first).some(isLeaf);
  return found ? { ...zone, innerLeaf } : null;
}

// Grid lines at every given position, finer cells between them, stretched cells at the far ends if big.
function gridLines(pts, big) {
  const p = [...new Set(pts.map(v => +v.toFixed(6)))].sort((a, b) => a - b),
    o = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      w = p[i] - a,
      end = i === 1 && big ? 1 : i === p.length - 1 && big ? 2 : 0;
    if (end) {
      const n = 12,
        q = 1.35,
        s = (Math.pow(q, n) - 1) / (q - 1),
        g = [];
      let c = 0;
      for (let j = 0; j < n; j++) {
        c += (w / s) * Math.pow(q, j);
        g.push(c);
      }
      (end === 2
        ? g
        : g
            .map(v => w - v)
            .reverse()
            .slice(1)
            .concat(w)
      ).forEach(v => o.push(a + v));
    } else {
      const n = Math.max(4, Math.min(10, Math.ceil(w / 0.01)));
      for (let j = 1; j <= n; j++) o.push(a + (w * j) / n);
    }
  }
  return o;
}

// Solves A x = q for a symmetric matrix stored as its upper half band: A[row][0] is the diagonal. The answer replaces q.
function solveBanded(A, q) {
  const N = q.length,
    w = A[0].length - 1;
  for (let c = 0; c < N; c++)
    for (let m = 1; m <= w && c + m < N; m++) {
      const f = A[c][m] / A[c][0];
      if (!f) continue;
      for (let n = m; n <= w; n++) A[c + m][n - m] -= f * A[c][n];
      q[c + m] -= f * q[c];
    }
  for (let c = N - 1; c >= 0; c--) {
    for (let m = 1; m <= w && c + m < N; m++) q[c] -= A[c][m] * q[c + m];
    q[c] /= A[c][0];
  }
  return q;
}
const bandMatrix = (rows, width) => Array.from({ length: rows }, () => new Float64Array(width + 1));

// Steady heat flow through a plan section, 0 outside (first y) and 1 inside (last y), no flow through the sides.
// K(i, j) is the conductivity of a cell. Returns the flow per metre and the lowest temperature factor on the inside.
function solveSection(xs, ys, K, Rse, Rsi) {
  const nx = xs.length - 1,
    ny = ys.length - 1,
    N = nx * ny,
    w = ny;
  const kk = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => K(i, j))),
    dx = i => xs[i + 1] - xs[i],
    dy = j => ys[j + 1] - ys[j],
    A = bandMatrix(N, w),
    q = new Float64Array(N);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const c = i * ny + j;
      if (j < ny - 1) {
        const g = dx(i) / (dy(j) / 2 / kk[i][j] + dy(j + 1) / 2 / kk[i][j + 1]);
        A[c][0] += g;
        A[c + 1][0] += g;
        A[c][1] -= g;
      }
      if (i < nx - 1) {
        const g = dy(j) / (dx(i) / 2 / kk[i][j] + dx(i + 1) / 2 / kk[i + 1][j]);
        A[c][0] += g;
        A[c + ny][0] += g;
        A[c][w] -= g;
      }
      if (j === 0) A[c][0] += dx(i) / (dy(0) / 2 / kk[i][0] + Rse);
      if (j === ny - 1) {
        const g = dx(i) / (dy(j) / 2 / kk[i][j] + Rsi);
        A[c][0] += g;
        q[c] += g;
      }
    }
  solveBanded(A, q);
  let flow = 0,
    fmin = 1;
  for (let i = 0; i < nx; i++) {
    const g = 1 / (dy(ny - 1) / 2 / kk[i][ny - 1] + Rsi),
      h = g * (1 - q[i * ny + ny - 1]);
    flow += h * dx(i);
    fmin = Math.min(fmin, 1 - h * Rsi);
  }
  return { flow, fmin };
}
const postResults = {}; // already worked out, by geometry
// Two-dimensional steady conduction through a plan section of the wall with the post in it. Finite volumes on a grid whose
// lines follow every steel face. shape: angle (one leg in the inner leaf, flange in the cavity) or channel (cavity only).
function postSection(layers, zone, shape, conductivity, Rse, Rsi) {
  const inside = layers.slice(zone.vented + 1),
    L = inside.filter(x => !x.m.mem),
    key = JSON.stringify([L.map(x => [x.d, x.m.k]), shape, conductivity, Rse, Rsi, zone]);
  if (postResults[key]) return postResults[key];
  const angle = shape === 'angle',
    steel = angle ? 0.006 : 0.004, // thickness
    flange = 0.06,
    halfWidth = 0.6,
    depth = [0]; // of each layer boundary
  L.forEach(x => depth.push(depth[depth.length - 1] + x.d / 1000));
  const solidBefore = layer => layers.slice(zone.vented + 1, layer).filter(x => !x.m.mem).length,
    insFrom = depth[solidBefore(zone.first)],
    insTo = depth[solidBefore(zone.innerLeaf)],
    outerNeighbour = layers.slice(0, zone.first).findLast(x => !x.m.mem),
    fullFill = zone.vented < 0 && !outerNeighbour?.m.air,
    from = insFrom + (fullFill ? Math.min(0.01, (insTo - insFrom) / 3) : 0),
    to = angle ? depth[solidBefore(zone.innerLeaf) + 1] - 0.01 : insTo;
  const x0 = -steel / 2,
    x1 = steel / 2,
    x2 = flange - steel / 2;
  const parts = [
    [x0, x1, from, to],
    [x0, x2, from, from + steel],
  ];
  if (!angle) parts.push([x0, x2, insTo - steel, insTo]);
  const xs = gridLines([-halfWidth, x0, x1, x2, halfWidth], true),
    ys = gridLines([...depth, from, from + steel, to, ...(angle ? [] : [insTo - steel])]);
  const K = (i, j) => {
    const x = (xs[i] + xs[i + 1]) / 2,
      y = (ys[j] + ys[j + 1]) / 2;
    if (parts.some(s => x > s[0] && x < s[1] && y > s[2] && y < s[3])) return conductivity;
    let l = 0;
    while (l < L.length - 1 && y > depth[l + 1]) l++;
    return L[l].m.k;
  };
  const { flow, fmin } = solveSection(xs, ys, K, Rse, Rsi);
  const U = 1 / (Rse + Rsi + L.reduce((s, x) => s + x.d / 1000 / x.m.k, 0));
  return (postResults[key] = { psi: flow - U * 2 * halfWidth, fmin });
}

// Drop of the temperature factor on the room surface right behind one bracket. Axisymmetric steady conduction through the
// layers inside the bracket foot, scaled so that the extra heat flow from the room equals its loss. Returns null for
// insulated frames: the studs spread the heat in a way that this simple shape cannot show.
function bracketDrop(layers, zone, loss, perArea, Rout) {
  const inside = layers.slice(zone.last + 1);
  if (inside.some(L => L.m.ins)) return null;
  const foot = 0.05, // radius, m
    rings = 26,
    outerRadius = Math.max(1 / Math.sqrt(Math.PI * Math.max(perArea, 0.2)), 0.15),
    r = [0, foot / 3, (foot * 2) / 3, foot];
  for (let j = 1; j <= rings - 3; j++) r.push(foot * Math.pow(outerRadius / foot, j / (rings - 3)));
  const slices = [];
  inside.forEach(L => {
    if (L.m.mem) return;
    const d = L.d / 1000,
      count = Math.max(1, Math.min(6, Math.ceil(d / 0.02)));
    for (let i = 0; i < count; i++) slices.push({ d: d / count, k: L.m.k });
  });
  const depth = slices.length;
  if (!depth) return 0;
  const N = rings * depth,
    A = bandMatrix(N, depth),
    q = new Float64Array(N),
    hi = 1 / 0.25,
    he = 1 / Rout,
    lastSlice = slices[depth - 1],
    ringArea = i => Math.PI * (r[i + 1] ** 2 - r[i] ** 2),
    logRatio = (x, y) => Math.log(y / Math.max(x, 1e-4));
  const link = (a, b, g) => {
    A[a][0] += g;
    A[b][0] += g;
    A[a][b - a] -= g;
  };
  for (let i = 0; i < rings; i++) {
    const area = ringArea(i);
    for (let j = 0; j < depth; j++) {
      const c = i * depth + j,
        { d, k } = slices[j];
      if (j < depth - 1) link(c, c + 1, area / (d / 2 / k + slices[j + 1].d / 2 / slices[j + 1].k));
      if (i < rings - 1) {
        const mid = (r[i] + r[i + 1]) / 2,
          next = (r[i + 1] + r[i + 2]) / 2;
        link(c, c + depth, (2 * Math.PI * d) / (logRatio(mid, r[i + 1]) / k + logRatio(r[i + 1], next) / k));
      }
      if (j === 0) {
        A[c][0] += area / (d / 2 / k + 1 / he);
        if (r[i + 1] <= foot + 1e-9) q[c] = area / (Math.PI * foot * foot);
      }
      if (j === depth - 1) A[c][0] += area / (d / 2 / k + 1 / hi);
    }
  }
  solveBanded(A, q);
  let flow = 0,
    top = 0;
  for (let i = 0; i < rings; i++) {
    const surface = q[i * depth + depth - 1] / hi / (lastSlice.d / 2 / lastSlice.k + 1 / hi);
    if (i === 0) top = surface;
    flow += ringArea(i) * hi * surface;
  }
  return (top * loss) / flow;
}

// For each kind of bridge: where it crosses the insulation, and its effect on the plain wall (Rse, Rsi, plain factor).
// The effect is { loss, added, factor }: W/K or W/mK for one bridge, W/m2K added to the U-value, and the temperature
// factor of the room surface behind it (null if it cannot be estimated).
const BRIDGE_KINDS = {
  point: {
    zone: crossedInsulation,
    counts: b => b.perArea > 0 && b.loss > 0,
    effect(b, layers, zone, plain) {
      let Rout = plain.Rse;
      for (let i = zone.vented + 1; i <= zone.last; i++)
        if (!layers[i].m.mem) Rout += layers[i].d / 1000 / layers[i].m.k;
      const drop = bracketDrop(layers, zone, b.loss, b.perArea, Rout);
      return {
        loss: b.loss,
        added: b.perArea * b.loss,
        factor: drop == null ? null : Math.max(0, plain.factor - drop),
      };
    },
  },
  stack: {
    zone: layers => ({ vented: layers.findLastIndex(L => L.m.air && L.airChanges > 0) }),
    counts: b => b.flues > 0,
    effect(b, layers, zone, plain) {
      const solid = layers.slice(zone.vented + 1).filter(L => !L.m.mem),
        effect = stackEffect(solid, b, plain.Rse, plain.Rsi);
      return { ...effect, added: b.perArea * effect.loss };
    },
  },
  line: {
    zone: postZone,
    counts: b => b.spacing > 0,
    effect(b, layers, zone, plain) {
      const heat = postSection(layers, zone, b.shape, b.conductivity, plain.Rse, plain.Rsi),
        cold = postSection(layers, zone, b.shape, b.conductivity, plain.Rse, 0.25),
        loss = b.loss ?? heat.psi;
      return {
        loss,
        added: loss / b.spacing,
        factor: plain.factor - (plain.factor - cold.fmin) * Math.max(0, loss / heat.psi),
      };
    },
  },
};
const bridgeZone = (kind, layers) => BRIDGE_KINDS[kind].zone(layers);
function bridgeEffects(bridges, layers, plain) {
  return bridges.flatMap(b => {
    const kind = BRIDGE_KINDS[b.kind],
      zone = kind.counts(b) ? kind.zone(layers) : null;
    return zone ? [{ id: b.id, ...kind.effect(b, layers, zone, plain) }] : [];
  });
}
