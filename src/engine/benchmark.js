// ---------- EN 15026 Annex B benchmark: 20 m slab at 20 C and 50 % meets 30 C and 95 % ----------
const BENCH = {
  w: {
    7: [
      [0.01, 52.4],
      [0.02, 43.4],
      [0.03, 42.9],
      [0.04, 42.9],
      [0.05, 42.9],
      [0.06, 42.9],
      [0.08, 42.9],
      [0.1, 42.9],
    ],
    30: [
      [0.01, 83.1],
      [0.02, 53.3],
      [0.03, 45.7],
      [0.04, 43.6],
      [0.05, 43],
      [0.06, 42.9],
      [0.08, 42.9],
      [0.1, 42.9],
    ],
    365: [
      [0.01, 119.7],
      [0.02, 106.6],
      [0.03, 90.8],
      [0.04, 75.7],
      [0.05, 64.9],
      [0.06, 57.8],
      [0.08, 50],
      [0.1, 46.3],
    ],
  },
  T: {
    7: [
      [0.5, 26.64],
      [1, 23.84],
      [1.5, 21.91],
      [2, 20.82],
      [2.5, 20.3],
      [3, 20.09],
      [4, 20.01],
      [5, 20],
    ],
    30: [
      [0.5, 28.35],
      [1, 26.75],
      [1.5, 25.29],
      [2, 24.01],
      [2.5, 22.93],
      [3, 22.07],
      [4, 20.92],
      [5, 20.35],
    ],
    365: [
      [0.5, 29.54],
      [1, 29.06],
      [1.5, 28.58],
      [2, 28.11],
      [2.5, 27.64],
      [3, 27.19],
      [4, 26.3],
      [5, 25.47],
    ],
  },
};
function benchmark() {
  // the standard gives the slab's own material functions instead of table values
  const w = f =>
      146 / Math.pow(1 + Math.pow(-8e-8 * 462 * 293.15 * 1000 * Math.log(clamp(f, 1e-6, 0.9999999)), 1.6), 0.375),
    s = x => 0.125e8 * Math.pow(Math.pow(146 / x, 1 / 0.375) - 1, 0.625),
    K = x => {
      const y = x - 73;
      return Math.exp(
        -39.2619 + 0.0704 * y - 1.742e-4 * y * y - 2.7953e-6 * y ** 3 - 1.1566e-7 * y ** 4 + 2.5969e-9 * y ** 5,
      );
    };
  const m = {
    rho: 2145.88,
    c: 850,
    k: 1.5,
    mu: 200,
    wf: 146,
    w80: 50,
    por: 0.146001,
    iso: w,
    Dl: x => {
      x = Math.min(x, 145.99);
      return Math.max(1e-30, (-(s(x + 0.001) - s(x - 0.001)) / 0.002) * K(x));
    },
    lam: x => 1.5 + 0.0158 * x,
    del: f => {
      const q = 1 - w(f) / 146;
      return ((((0.01801528 / 8.314 / 293.15) * 26.1e-6) / 200) * q) / (0.503 * q * q + 0.497);
    },
  };
  const cells = [],
    faces = [];
  let x = 0,
    dx = 0.001;
  while (x < 20) {
    cells.push({ dx, x: x + dx / 2, layer: 0 });
    faces.push(null);
    x += dx;
    dx *= 1.04;
  }
  faces.push([]);
  const X = transient({
    layers: [{ m, d: 20000 }],
    T0: 20,
    f0: 0.5,
    mesh: { cells, faces, spans: [[0, x, 0, cells.length - 1]] },
  });
  const B = {
      Te: 30,
      pe: 0.95 * psat(30),
      he: 1e6,
      be: 1,
      Ti: 20,
      pi: 0.5 * psat(20),
      hi: 8,
      bi: 2e-8,
      rain: 0,
      wet: 0,
      sol: 0,
      leak: 0,
    },
    out = [];
  const at = (x, fn) => {
    let i = 0;
    while (cells[i + 1].x < x) i++;
    const a = cells[i].x,
      b = cells[i + 1].x;
    return fn(i) + ((fn(i + 1) - fn(i)) * (x - a)) / (b - a);
  };
  // permitted band as published: +-2.5 % on moisture content, +-1 % on temperature
  for (let d = 1; d <= 365; d++) {
    for (let h = 0; h < 24; h++) X.step(B, 3600);
    if (BENCH.w[d]) {
      for (const [x, r] of BENCH.w[d]) {
        const v = at(x, X.water);
        out.push({ quantity: 'w', day: d, depth: x, reference: r, value: v, ok: Math.abs(v - r) <= 0.0251 * r });
      }
      for (const [x, r] of BENCH.T[d]) {
        const v = at(x, i => X.T[i]);
        out.push({ quantity: 'T', day: d, depth: x, reference: r, value: v, ok: Math.abs(v - r) <= 0.0101 * r });
      }
    }
  }
  return out;
}
