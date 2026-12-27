// ---------- weather ----------
// Seeded generator, so that the same inputs always give the same year.
function randomSource(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const monthOf = d => {
  let m = 0;
  while (d >= MON0[m + 1]) m++;
  return m;
};
// Hourly year from monthly station statistics. Monthly means of T, vapour pressure, wind, rain and sun are preserved.
function makeWeather(c, o = {}) {
  const r = randomSource(1234),
    N = 8760,
    W = {
      T: new Float64Array(N),
      p: new Float64Array(N),
      v: new Float64Array(N),
      rain: new Float64Array(N),
      ghi: new Float64Array(N),
      dir: null,
    };
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.283185 * r());
  const dz = (o.altitude == null || isNaN(o.altitude) ? 0 : o.altitude - c.altitude) * -0.0065,
    dT = dz + (o.shift || 0);
  const Tm = c.temperature.map(t => t + dT),
    em = c.vapourPressure.map((e, i) => {
      const rh = e / psat(c.temperature[i]);
      return rh * psat(Tm[i]);
    });
  const mid = MON0.slice(0, 12).map((d, i) => d + DIM[i] / 2);
  const smooth = (a, d) => {
    let i = 0;
    while (i < 12 && mid[i] <= d) i++;
    const i0 = (i + 11) % 12,
      i1 = i % 12,
      x0 = i ? mid[i0] : mid[11] - 365,
      x1 = i < 12 ? mid[i1] : mid[0] + 365;
    return a[i0] + ((a[i1] - a[i0]) * (d - x0)) / (x1 - x0);
  };
  const wet = [],
    an = [];
  let x = 0;
  for (let d = 0; d < 365; d++) {
    const m = monthOf(d);
    const pw = clamp(
      c.wetShare[m] + (d && wet[d - 1] ? 0.18 : -0.12) * (c.wetShare[m] > 0.03 && c.wetShare[m] < 0.8 ? 1 : 0),
      0,
      0.95,
    );
    wet[d] = r() < pw ? 1 : 0;
    x = c.persistence * x + Math.sqrt(1 - c.persistence * c.persistence) * gauss();
    an[d] = clamp(x, -2.6, 2.6) * c.spread[m];
  }
  for (let m = 0; m < 12; m++) {
    const a = MON0[m],
      n = DIM[m],
      days = Array.from({ length: n }, (_, i) => a + i);
    if (c.rain[m] > 0.05 && !days.some(d => wet[d])) wet[a + 14] = 1;
    const mean = f => days.reduce((s, d) => s + f(d), 0) / n;
    const Tb = d => smooth(Tm, d + 0.5) + an[d],
      oT = Tm[m] - mean(Tb);
    const amt = {};
    days.forEach(d => {
      amt[d] = wet[d] ? 0.25 - Math.log(r() + 1e-9) : 0;
    });
    const oa = mean(d => amt[d]) || 1;
    const sun = {};
    days.forEach(d => {
      sun[d] = wet[d] ? 0.45 + 0.4 * r() : 0.8 + 0.5 * r();
    });
    const os = mean(d => sun[d]);
    const vv = {};
    days.forEach(d => {
      vv[d] = clamp(0.55 + 0.9 * r(), 0.3, 2) * (wet[d] ? 1.2 : 1);
    });
    const ov = mean(d => vv[d]);
    const ef = d => Math.exp(0.058 * (Tb(d) + oT - Tm[m])) * (wet[d] ? 1.04 : 0.97),
      oe = mean(ef);
    for (const d of days) {
      const dr = c.dailyRange[m] * (wet[d] ? 0.75 : 1.15),
        Td = Tb(d) + oT,
        pd = (em[m] * ef(d)) / oe;
      const nh = wet[d] ? 3 + Math.floor(r() * 9) : 0,
        h0 = Math.floor(r() * (24 - nh));
      const path = sunPath(c.latitude, d),
        kd = ((c.sun[m] * sun[d]) / os) * 24; // Wh/m2 day
      for (let h = 0; h < 24; h++) {
        const i = d * 24 + h,
          nx = d < 364 && h > 15 ? ((Tb(d + 1) - Tb(d)) * (h - 15)) / 30 : 0,
          pv = d > 0 && h < 9 ? ((Tb(d - 1) - Tb(d)) * (9 - h)) / 30 : 0;
        const di =
          h >= 5 && h <= 15
            ? -Math.cos((Math.PI * (h - 5)) / 10)
            : Math.cos((Math.PI * (h > 15 ? h - 15 : h + 9)) / 14);
        W.T[i] = Td + (dr / 2) * di + nx + pv;
        W.p[i] = pd;
        W.v[i] = ((c.wind[m] * vv[d]) / ov) * (1 + 0.22 * Math.sin(((h - 9) / 24) * 6.283));
        W.rain[i] = h >= h0 && h < h0 + nh ? (c.rain[m] * amt[d]) / oa / nh : 0;
        W.ghi[i] = path.sum > 0 ? (kd * path.shape[h]) / path.sum : 0;
      }
    }
    // hold monthly means after hourly shaping, then limit to saturation
    const i0 = a * 24,
      i1 = i0 + n * 24;
    let s = 0;
    for (let i = i0; i < i1; i++) s += W.T[i];
    s = Tm[m] - s / (n * 24);
    for (let i = i0; i < i1; i++) W.T[i] += s;
    for (let k = 0; k < 6; k++) {
      let q = 0;
      for (let i = i0; i < i1; i++) {
        W.p[i] = Math.min(W.p[i], 0.985 * psat(W.T[i]));
        q += W.p[i];
      }
      q /= n * 24;
      for (let i = i0; i < i1; i++) W.p[i] *= em[m] / q;
    }
    for (let i = i0; i < i1; i++) W.p[i] = Math.min(W.p[i], 0.995 * psat(W.T[i]));
  }
  W.latitude = c.latitude;
  return W;
}
const sunPaths = {}; // already worked out, by latitude and day
// Position of the sun for each hour of day d, and the share of the day's sunshine that falls in that hour.
function sunPath(la, d) {
  const key = la + '_' + d;
  if (sunPaths[key]) return sunPaths[key];
  const f = (la * Math.PI) / 180,
    dec = 0.4093 * Math.sin((2 * Math.PI * (284 + d + 1)) / 365),
    cz = [],
    om = [];
  let sum = 0;
  const ws = Math.acos(clamp(-Math.tan(f) * Math.tan(dec), -1, 1)),
    ca = 0.409 + 0.5016 * Math.sin(ws - 1.0472),
    cb = 0.6609 - 0.4767 * Math.sin(ws - 1.0472),
    sh = []; // Collares-Pereira and Rabl hourly shape
  for (let h = 0; h < 24; h++) {
    const w = ((h + 0.5 - 12) * Math.PI) / 12;
    om[h] = w;
    const z = Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(w);
    cz[h] = Math.max(0, z);
    sh[h] = cz[h] * Math.max(0, ca + cb * Math.cos(w));
    sum += sh[h];
  }
  const I0 = 1367 * (1 + 0.033 * Math.cos((2 * Math.PI * (d + 1)) / 365));
  return (sunPaths[key] = {
    cosZenith: cz,
    shape: sh,
    hourAngle: om,
    sum,
    declination: dec,
    latitude: f,
    extraterrestrial: I0,
  });
}
// Irradiance on a plane. tilt 0 = flat, 90 = wall; az: 0 = south, 90 = west, 180 = north, -90 = east.
function planeSun(W, tilt, az) {
  const N = 8760,
    out = new Float64Array(N),
    b = (tilt * Math.PI) / 180,
    g = (az * Math.PI) / 180;
  for (let i = 0; i < N; i++) {
    const G = W.ghi[i];
    if (G <= 0) continue;
    const d = Math.floor(i / 24),
      h = i % 24,
      path = sunPath(W.latitude, d),
      cz = path.cosZenith[h];
    let Dh, B;
    if (W.dhi) {
      Dh = W.dhi[i];
      B = W.dni[i];
    } else {
      const kt = clamp(G / (path.extraterrestrial * Math.max(cz, 0.05)), 0, 1),
        fd =
          kt <= 0.22
            ? 1 - 0.09 * kt
            : kt <= 0.8
              ? 0.9511 - 0.1604 * kt + 4.388 * kt * kt - 16.638 * kt ** 3 + 12.336 * kt ** 4
              : 0.165;
      Dh = G * fd;
      B = cz > 0.03 ? Math.min((G - Dh) / cz, 1000) : 0;
    }
    const w = path.hourAngle[h],
      sd = Math.sin(path.declination),
      cd = Math.cos(path.declination),
      sf = Math.sin(path.latitude),
      cf = Math.cos(path.latitude);
    const ci =
      sd * sf * Math.cos(b) -
      sd * cf * Math.sin(b) * Math.cos(g) +
      cd * cf * Math.cos(b) * Math.cos(w) +
      cd * sf * Math.sin(b) * Math.cos(g) * Math.cos(w) +
      cd * Math.sin(b) * Math.sin(g) * Math.sin(w);
    out[i] = B * Math.max(0, ci) + (Dh * (1 + Math.cos(b))) / 2 + (0.2 * G * (1 - Math.cos(b))) / 2;
  }
  return out;
}
// Hourly weather file in EnergyPlus format. Leap days are left out.
function parseEPW(txt) {
  const L = txt.split(/\r?\n/),
    loc = (L[0] || '').split(',');
  if (loc[0].toUpperCase() !== 'LOCATION')
    throw Error('This is not an EPW file: the first line should start with LOCATION.');
  const rows = L.slice(8)
    .filter(x => x.split(',').length > 30)
    .map(x => x.split(','))
    .filter(r => !(+r[1] === 2 && +r[2] === 29))
    .slice(0, 8760);
  if (rows.length < 8760) throw Error('The file has ' + rows.length + ' hours. A full year of 8,760 is needed.');
  const f = (k, bad, dflt) =>
    Float64Array.from(rows, r => {
      const v = parseFloat(r[k]);
      return isNaN(v) || v >= bad ? dflt : v;
    });
  const W = {
    T: f(6, 99, 10),
    v: f(21, 999, 3),
    dir: f(20, 999, 0),
    ghi: f(13, 9999, 0),
    dni: f(14, 9999, 0),
    dhi: f(15, 9999, 0),
    rain: f(33, 900, 0),
    latitude: +loc[6],
    name: loc[1] + ', ' + loc[3],
    altitude: +loc[9] || 0,
  };
  const rh = f(8, 999, 70);
  W.p = Float64Array.from(rh, (h, i) => (clamp(h, 1, 100) / 100) * psatWater(W.T[i])).map((p, i) =>
    Math.min(p, 0.995 * psat(W.T[i])),
  );
  return W;
}
// monthly means of an hourly year
const monthlyMeans = a =>
  DIM.map((n, m) => {
    let s = 0;
    for (let i = MON0[m] * 24; i < MON0[m + 1] * 24; i++) s += a[i];
    return s / (n * 24);
  });
// ---------- indoor climate ----------
// Vapour pressure above outdoors at 0 C for humidity classes 1 to 5, Pa (EN ISO 13788)
const CLASS_EXCESS = [0, 270, 540, 810, 1080, 1360];
// EN 15026 model: 20 C below 10 C outside, rising to 25 C at 20 C; humidity from lo at -10 C to lo + 30 at 20 C.
// lo: 25 low, 30 medium, 35 medium + 5 % design, 40 high moisture load. t = outdoor temperature (daily or monthly mean), pe = outdoor vapour pressure. Returns [T inside, vapour pressure inside]
function indoor(I, t, pe) {
  let Ti = I.T,
    p;
  if (I.mode === 'en') {
    Ti = clamp(20 + (t - 10) * 0.5, 20, 25);
    const lo = I.lo,
      rh = clamp(lo + t + 10, lo, lo + 30);
    return [Ti, (rh / 100) * psat(Ti)];
  }
  if (I.float) Ti = Math.max(Ti, Math.min(t + (I.gain || 1), 27));
  if (I.mode === 'const') return [Ti, (I.rh / 100) * psat(Ti)];
  if (I.mode === 'class') p = pe + CLASS_EXCESS[I.cls] * clamp((20 - t) / 20, 0, 1);
  else {
    const n = I.ach + (t > 15 ? Math.min((t - 15) * 0.25, 1.5) : 0);
    p = pe + (I.G / 24 / (n * I.V)) * RV * (Ti + 273.15);
  } // kg/day, air changes, m3
  return [Ti, Math.min(p, 0.95 * psat(Ti))];
}
