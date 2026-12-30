// ---------- materials ----------
// Sorption curve of wood and plant fibre: humidity, water content as a share of w80
const WOODISO = [
  [0, 0],
  [0.1, 0.17],
  [0.3, 0.4],
  [0.5, 0.58],
  [0.65, 0.75],
  [0.8, 1],
  [0.9, 1.28],
  [0.95, 1.5],
  [0.98, 1.75],
  [0.99, 1.95],
];
const MOIST_GROUND = 0.99; // humidity of the air in ordinary ground
// Functions of relative humidity f or water content x for one material:
// w stored water, dw its slope, Dl liquid diffusivity, del vapour permeability, lam conductivity. C is the heat capacity.
function moistureFunctions(m) {
  const wf = Math.max(m.wf, m.w80 * 1.6),
    rr = m.w80 / wf,
    b = (0.8 * (1 - rr)) / (0.8 - rr),
    wm = Math.max(m.por * 1000, wf * 1.05),
    S = (wm - wf) / 0.01;
  let w, dw;
  if (m.iso) {
    w = m.iso;
    dw = f => (w(Math.min(f + 1e-5, 0.999999)) - w(f - 1e-5)) / (Math.min(f + 1e-5, 0.999999) - f + 1e-5);
  } else if (m.h) {
    const X = WOODISO.map(a => a[0]).concat(1),
      Y = WOODISO.map(a => a[1] * m.w80).concat(wf),
      n = X.length;
    const k = f => {
      let i = 1;
      while (i < n - 1 && f > X[i]) i++;
      return i;
    };
    w = f =>
      f >= 1
        ? wf + (f - 1) * S
        : f <= 0
          ? 0
          : (i => Y[i - 1] + ((Y[i] - Y[i - 1]) * (f - X[i - 1])) / (X[i] - X[i - 1]))(k(f));
    dw = f => (f >= 1 ? S : (i => (Y[i] - Y[i - 1]) / (X[i] - X[i - 1]))(k(f)));
  } else {
    w = f => (f >= 1 ? wf + (f - 1) * S : f <= 0 ? 0 : (wf * (b - 1) * f) / (b - f));
    dw = f => (f >= 1 ? S : (wf * (b - 1) * b) / (b - Math.max(f, 0)) ** 2);
  }
  const Ds = m.A > 0 ? 3.8 * (m.A / wf) ** 2 : 0,
    lk = Math.log(1000);
  const Dl =
    m.Dl ||
    (Ds
      ? (x, rain) => {
          const s = x / wf;
          return (rain ? Ds : Ds * 0.1) * Math.exp(lk * (Math.min(s, 1) - 1)) * (x < m.w80 ? x / m.w80 : 1);
        }
      : null);
  const im = 1 / m.mu,
    iw = 1 / (m.muw || m.mu);
  const del = m.del || (f => D0 * (im + (iw - im) * clamp((f - 0.3) / 0.5, 0, 1)));
  const lam =
    m.lam ||
    (m.air
      ? () => m.k
      : m.ins
        ? x => m.k + (0.9 * Math.max(0, Math.min(x, wf) - m.w80)) / 1000
        : x => m.k * (1 + ((m.mk || 0) * Math.max(0, Math.min(x, wf) - m.w80)) / m.rho));
  // the heat capacity of soil (BS EN ISO 13370) is that of moist ground, and the balance adds the water itself
  const C = m.rho * m.c - (m.soil ? CW * w(MOIST_GROUND) : 0);
  return { w, dw, Dl, del, lam, C, wf, m };
}
// sd value of a membrane at humidity f. sd is a number or a list of [humidity, sd] pairs
const membraneSd = (sd, f) => {
  if (typeof sd === 'number') return sd;
  if (f <= sd[0][0]) return sd[0][1];
  for (let i = 1; i < sd.length; i++)
    if (f <= sd[i][0]) {
      const a = sd[i - 1],
        b = sd[i];
      return Math.exp(Math.log(a[1]) + (Math.log(b[1] / a[1]) * (f - a[0])) / (b[0] - a[0]));
    }
  return sd[sd.length - 1][1];
};
// Air layer thermal resistance, ISO 6946 Table 8
function airLayerR(d, flow, refl) {
  const mm = d * 1000,
    T =
      flow === 'up'
        ? [
            [0, 0],
            [5, 0.11],
            [7, 0.13],
            [10, 0.15],
            [15, 0.16],
            [300, 0.16],
          ]
        : flow === 'down'
          ? [
              [0, 0],
              [5, 0.11],
              [7, 0.13],
              [10, 0.15],
              [15, 0.17],
              [25, 0.19],
              [50, 0.21],
              [100, 0.22],
              [300, 0.23],
            ]
          : [
              [0, 0],
              [5, 0.11],
              [7, 0.13],
              [10, 0.15],
              [15, 0.17],
              [25, 0.18],
              [300, 0.18],
            ];
  let i = 1;
  while (i < T.length - 1 && mm > T[i][0]) i++;
  const a = T[i - 1],
    b = T[i],
    R = a[1] + (b[1] - a[1]) * Math.min(1, (mm - a[0]) / (b[0] - a[0]));
  return refl ? R * (flow === 'up' ? 1.9 : flow === 'down' ? 4 : 2.6) * (mm < 10 ? 0.75 : 1) : R;
}
// Component air leakage coefficient, m3/(m2 h Pa), from airtightness q50 (Zirkelbach et al. 2009; Kuenzel et al. 2012)
const leakageCoefficient = q => {
  const X = [
    [0, 0],
    [1, 0.0015],
    [3, 0.004],
    [5, 0.007],
    [10, 0.014],
    [15, 0.021],
  ];
  for (let i = 1; i < X.length; i++)
    if (q <= X[i][0]) return X[i - 1][1] + ((X[i][1] - X[i - 1][1]) * (q - X[i - 1][0])) / (X[i][0] - X[i - 1][0]);
  return 0.0014 * q;
};
// Internal surface resistance by heat flow direction, m2K/W (ISO 6946)
const RSI = { side: 0.13, up: 0.1, down: 0.17 };
