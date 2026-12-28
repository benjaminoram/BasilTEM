// ---------- steady heat flow through a plane section of any shape ----------
// Finite elements with four corners each, on a grid of rows and columns whose nodes can lie anywhere, so that sloping
// layers follow their true lines. Temperatures run from 0 outdoors to 1 in the room, as in ISO 10211.
//   ps, qs         grid lines
//   place(p, q)    where a node lies, [x, y] in m
//   parts          what the cells can hold: { k } a material, { air: 0 or 1 } air of that temperature,
//                  { } nothing, which no heat enters
//   content[c]     index of the part in cell c = i * (qs.length - 1) + j

// The three edges that a cell shares with later cells and the outer border are walked by this: corner numbers of the cell
// on each side. Corners: 0 (i, j), 1 (i + 1, j), 2 (i + 1, j + 1), 3 (i, j + 1)
const CELL_SIDES = [
  { di: -1, dj: 0, corners: [3, 0] },
  { di: 1, dj: 0, corners: [1, 2] },
  { di: 0, dj: -1, corners: [0, 1] },
  { di: 0, dj: 1, corners: [2, 3] },
];
const GAUSS = [-1, 1].map(s => s / Math.sqrt(3));

// Conductance between the corners of a cell with conductivity 1
function cellMatrix(corners) {
  const K = Array.from({ length: 4 }, () => [0, 0, 0, 0]),
    signs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; // prettier-ignore
  for (const r of GAUSS)
    for (const s of GAUSS) {
      const dr = signs.map(([a, b]) => (a * (1 + b * s)) / 4),
        ds = signs.map(([a, b]) => (b * (1 + a * r)) / 4),
        along = (d, axis) => sum(corners.map((c, n) => d[n] * c[axis])),
        [xr, yr, xs, ys] = [along(dr, 0), along(dr, 1), along(ds, 0), along(ds, 1)],
        det = xr * ys - xs * yr,
        gx = signs.map((_, n) => (dr[n] * ys - ds[n] * yr) / det),
        gy = signs.map((_, n) => (ds[n] * xr - dr[n] * xs) / det);
      for (let a = 0; a < 4; a++)
        for (let b = 0; b < 4; b++) K[a][b] += (gx[a] * gx[b] + gy[a] * gy[b]) * Math.abs(det);
    }
  return K;
}

// Symmetric matrix that keeps each row from its first entry to the diagonal
class Skyline {
  constructor(first) {
    this.first = first;
    this.start = new Float64Array(first.length + 1); // of each row, so that entry (r, c) is at start[r] + c - first[r]
    first.forEach((c, r) => (this.start[r + 1] = this.start[r] + r - c + 1));
    this.values = new Float64Array(this.start[first.length]);
  }
  add(r, c, value) {
    if (c <= r) this.values[this.start[r] + c - this.first[r]] += value;
  }
  // Solves A x = q by Cholesky's method. The answer replaces q
  solve(q) {
    const { first, start, values: v } = this,
      n = first.length;
    for (let r = 0; r < n; r++) {
      const fr = first[r],
        atR = start[r] - fr;
      for (let c = fr; c <= r; c++) {
        const from = Math.max(fr, first[c]),
          atC = start[c] - first[c];
        let s = v[atR + c];
        for (let k = from; k < c; k++) s -= v[atR + k] * v[atC + k];
        v[atR + c] = c === r ? Math.sqrt(s) : s / v[atC + c];
      }
      let s = q[r];
      for (let k = fr; k < r; k++) s -= v[atR + k] * q[k];
      q[r] = s / v[atR + r];
    }
    for (let r = n - 1; r >= 0; r--) {
      const atR = start[r] - first[r];
      q[r] /= v[atR + r];
      for (let k = first[r]; k < r; k++) q[k] -= v[atR + k] * q[r];
    }
    return q;
  }
}

// Solves a section. filmOf(air, solid, [nx, ny]) gives the surface resistance between two parts, where n points into the
// air. Returns the temperature of each node (NaN in air), and the surfaces: { air, solid, nodes, length, R, flow }
// where flow in W per metre and kelvin runs from the air into the material.
function solvePlane({ ps, qs, place, parts, content }, filmOf) {
  const [nP, nQ] = [ps.length - 1, qs.length - 1],
    nodeAt = (i, j) => i * (nQ + 1) + j,
    xy = ps.flatMap(p => qs.map(q => place(p, q))),
    partAt = (i, j) => (i < 0 || j < 0 || i >= nP || j >= nQ ? null : parts[content[i * nQ + j]]),
    cornersOf = (i, j) => [nodeAt(i, j), nodeAt(i + 1, j), nodeAt(i + 1, j + 1), nodeAt(i, j + 1)],
    cells = [];
  for (let i = 0; i < nP; i++)
    for (let j = 0; j < nQ; j++) {
      const part = partAt(i, j);
      if (part.k > 0) cells.push({ i, j, part, corners: cornersOf(i, j) });
    }
  // unknowns are numbered along the shorter side of the grid
  const across = nP < nQ,
    row = new Int32Array(xy.length).fill(-1),
    used = new Uint8Array(xy.length);
  for (const { corners } of cells) for (const n of corners) used[n] = 1;
  let count = 0;
  for (let a = 0; a <= (across ? nQ : nP); a++)
    for (let b = 0; b <= (across ? nP : nQ); b++) {
      const n = across ? nodeAt(b, a) : nodeAt(a, b);
      if (used[n]) row[n] = count++;
    }
  const first = Array.from({ length: count }, (_, r) => r);
  for (const { corners } of cells) {
    const least = Math.min(...corners.map(n => row[n]));
    for (const n of corners) first[row[n]] = Math.min(first[row[n]], least);
  }
  const A = new Skyline(first),
    q = new Float64Array(count),
    surfaces = [];
  for (const { i, j, part, corners } of cells) {
    const K = cellMatrix(corners.map(n => xy[n]));
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) A.add(row[corners[a]], row[corners[b]], K[a][b] * part.k);
    const middle = [0, 1].map(axis => sum(corners.map(n => xy[n][axis])) / 4);
    for (const { di, dj, corners: ends } of CELL_SIDES) {
      const air = partAt(i + di, j + dj);
      if (air?.air == null) continue;
      const nodes = ends.map(e => corners[e]),
        [a, b] = nodes.map(n => xy[n]),
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 1e-9) continue;
      const normal = [(b[1] - a[1]) / length, (a[0] - b[0]) / length],
        outwards = normal[0] * (a[0] - middle[0]) + normal[1] * (a[1] - middle[1]) > 0 ? 1 : -1,
        R = filmOf(air, part, normal.map(n => n * outwards)), // prettier-ignore
        g = length / R / 2;
      for (const n of nodes) {
        A.add(row[n], row[n], g);
        q[row[n]] += g * air.air;
      }
      surfaces.push({ air, solid: part, nodes, length, R });
    }
  }
  A.solve(q);
  const T = Float64Array.from(row, r => (r < 0 ? NaN : q[r]));
  for (const s of surfaces) s.flow = (s.length / s.R) * (s.air.air - (T[s.nodes[0]] + T[s.nodes[1]]) / 2);
  return { T, xy, surfaces, unknowns: count };
}
// What each cell holds: the last of the rectangles { p: [from, to], q: [from, to], part } that covers its middle
function paintCells(ps, qs, rects) {
  const [nP, nQ] = [ps.length - 1, qs.length - 1],
    parts = [...new Set(rects.map(r => r.part))],
    content = new Uint16Array(nP * nQ);
  for (const { p, q, part } of rects) {
    const index = parts.indexOf(part);
    for (let i = 0; i < nP; i++) {
      const middle = (ps[i] + ps[i + 1]) / 2;
      if (middle < p[0] || middle > p[1]) continue;
      for (let j = 0; j < nQ; j++) {
        const m = (qs[j] + qs[j + 1]) / 2;
        if (m > q[0] && m < q[1]) content[i * nQ + j] = index;
      }
    }
  }
  return { parts, content };
}
