// ===== Hygrothermal engine: no DOM access, so the same text runs in the page and in a Web Worker =====
const HX = (() => {
const RV = 461.5, HV = 2.5e6, HF = 3.34e5, CW = 4187, RHOA = 1.2, CPA = 1006, D0 = 2.0e-10;
const psat = t => t >= 0 ? 610.5 * Math.exp(17.269 * t / (237.3 + t)) : 610.5 * Math.exp(21.875 * t / (265.5 + t)); // ISO 13788 Annex E
const tdew = p => { const x = Math.log(p / 610.5); return p >= 610.5 ? 237.3 * x / (17.269 - x) : 265.5 * x / (21.875 - x); };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MON0 = DIM.reduce((a, d) => (a.push(a[a.length - 1] + d), a), [0]);

// ---------- weather ----------
// Seeded generator, so that the same inputs always give the same year.
function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const monthOf = d => { let m = 0; while (d >= MON0[m + 1]) m++; return m; };
// Hourly year from monthly station statistics. Monthly means of T, vapour pressure, wind, rain and sun are preserved.
function makeWeather(c, o = {}) {
  const r = rng(1234), N = 8760, W = { T: new Float64Array(N), p: new Float64Array(N), v: new Float64Array(N), rain: new Float64Array(N), ghi: new Float64Array(N), dir: null };
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.283185 * r());
  const dz = (o.alt == null || isNaN(o.alt) ? 0 : o.alt - c.el) * -0.0065, dT = dz + (o.shift || 0);
  const Tm = c.T.map(t => t + dT), em = c.e.map((e, i) => { const rh = e / psat(c.T[i]); return rh * psat(Tm[i]); });
  const mid = MON0.slice(0, 12).map((d, i) => d + DIM[i] / 2);
  const smooth = (a, d) => { let i = 0; while (i < 12 && mid[i] <= d) i++; const i0 = (i + 11) % 12, i1 = i % 12, x0 = i ? mid[i0] : mid[11] - 365, x1 = i < 12 ? mid[i1] : mid[0] + 365; return a[i0] + (a[i1] - a[i0]) * (d - x0) / (x1 - x0); };
  const wet = [], an = []; let x = 0;
  for (let d = 0; d < 365; d++) { const m = monthOf(d); const pw = clamp(c.wd[m] + (d && wet[d - 1] ? .18 : -.12) * (c.wd[m] > .03 && c.wd[m] < .8 ? 1 : 0), 0, .95); wet[d] = r() < pw ? 1 : 0; x = c.ac * x + Math.sqrt(1 - c.ac * c.ac) * gauss(); an[d] = clamp(x, -2.6, 2.6) * c.sd[m]; }
  for (let m = 0; m < 12; m++) {
    const a = MON0[m], n = DIM[m], days = Array.from({ length: n }, (_, i) => a + i);
    if (c.pr[m] > .05 && !days.some(d => wet[d])) wet[a + 14] = 1;
    const mean = f => days.reduce((s, d) => s + f(d), 0) / n;
    const Tb = d => smooth(Tm, d + .5) + an[d], oT = Tm[m] - mean(Tb);
    const amt = {}; days.forEach(d => { amt[d] = wet[d] ? .25 - Math.log(r() + 1e-9) : 0; }); const oa = mean(d => amt[d]) || 1;
    const sun = {}; days.forEach(d => { sun[d] = wet[d] ? .45 + .4 * r() : .8 + .5 * r(); }); const os = mean(d => sun[d]);
    const vv = {}; days.forEach(d => { vv[d] = clamp(.55 + .9 * r(), .3, 2) * (wet[d] ? 1.2 : 1); }); const ov = mean(d => vv[d]);
    const ef = d => Math.exp(.058 * (Tb(d) + oT - Tm[m])) * (wet[d] ? 1.04 : .97), oe = mean(ef);
    for (const d of days) {
      const dr = c.dr[m] * (wet[d] ? .75 : 1.15), Td = Tb(d) + oT, pd = em[m] * ef(d) / oe;
      const nh = wet[d] ? 3 + Math.floor(r() * 9) : 0, h0 = Math.floor(r() * (24 - nh));
      const S = dayGeo(c.la, d), kd = c.so[m] * sun[d] / os * 24;   // Wh/m2 day
      for (let h = 0; h < 24; h++) {
        const i = d * 24 + h, nx = d < 364 && h > 15 ? (Tb(d + 1) - Tb(d)) * (h - 15) / 30 : 0, pv = d > 0 && h < 9 ? (Tb(d - 1) - Tb(d)) * (9 - h) / 30 : 0;
        const ph = h < 5 ? (h + 14) / 14 * .5 + 0 : 0;
        const di = h >= 5 && h <= 15 ? -Math.cos(Math.PI * (h - 5) / 10) : Math.cos(Math.PI * ((h > 15 ? h - 15 : h + 9)) / 14);
        W.T[i] = Td + dr / 2 * di + nx + pv + ph * 0;
        W.p[i] = pd;
        W.v[i] = c.w[m] * vv[d] / ov * (1 + .22 * Math.sin((h - 9) / 24 * 6.283));
        W.rain[i] = h >= h0 && h < h0 + nh ? c.pr[m] * amt[d] / oa / nh : 0;
        W.ghi[i] = S.H > 0 ? kd * S.sh[h] / S.sum : 0;
      }
    }
    // hold monthly means after hourly shaping, then limit to saturation
    const i0 = a * 24, i1 = i0 + n * 24; let s = 0; for (let i = i0; i < i1; i++) s += W.T[i]; s = Tm[m] - s / (n * 24); for (let i = i0; i < i1; i++) W.T[i] += s;
    for (let k = 0; k < 6; k++) { let q = 0; for (let i = i0; i < i1; i++) { W.p[i] = Math.min(W.p[i], .985 * psat(W.T[i])); q += W.p[i]; } q /= n * 24; for (let i = i0; i < i1; i++) W.p[i] *= em[m] / q; }
    for (let i = i0; i < i1; i++) W.p[i] = Math.min(W.p[i], .995 * psat(W.T[i]));
  }
  W.la = c.la; return W;
}
const geoCache = {};
function dayGeo(la, d) {
  const key = la + '_' + d; if (geoCache[key]) return geoCache[key];
  const f = la * Math.PI / 180, dec = .4093 * Math.sin(2 * Math.PI * (284 + d + 1) / 365), cz = [], om = []; let sum = 0;
  const ws = Math.acos(clamp(-Math.tan(f) * Math.tan(dec), -1, 1)), ca = .409 + .5016 * Math.sin(ws - 1.0472), cb = .6609 - .4767 * Math.sin(ws - 1.0472), sh = []; // Collares-Pereira and Rabl hourly shape
  for (let h = 0; h < 24; h++) { const w = (h + .5 - 12) * Math.PI / 12; om[h] = w; const z = Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(w); cz[h] = Math.max(0, z); sh[h] = cz[h] * Math.max(0, ca + cb * Math.cos(w)); sum += sh[h]; }
  const I0 = 1367 * (1 + .033 * Math.cos(2 * Math.PI * (d + 1) / 365));
  return geoCache[key] = { cz, sh, om, sum: sum || 1, H: sum, dec, f, I0 };
}
// Irradiance on a plane. tilt 0 = flat, 90 = wall; az: 0 = south, 90 = west, 180 = north, -90 = east.
function planeSun(W, tilt, az) {
  const N = 8760, out = new Float64Array(N), b = tilt * Math.PI / 180, g = az * Math.PI / 180;
  for (let i = 0; i < N; i++) {
    const G = W.ghi[i]; if (G <= 0) continue; const d = Math.floor(i / 24), h = i % 24, S = dayGeo(W.la, d), cz = S.cz[h];
    let Dh, B;
    if (W.dhi) { Dh = W.dhi[i]; B = W.dni[i]; }
    else { const kt = clamp(G / (S.I0 * Math.max(cz, .05)), 0, 1), fd = kt <= .22 ? 1 - .09 * kt : kt <= .8 ? .9511 - .1604 * kt + 4.388 * kt * kt - 16.638 * kt ** 3 + 12.336 * kt ** 4 : .165; Dh = G * fd; B = cz > .03 ? Math.min((G - Dh) / cz, 1000) : 0; }
    const w = S.om[h], sd = Math.sin(S.dec), cd = Math.cos(S.dec), sf = Math.sin(S.f), cf = Math.cos(S.f);
    const ci = sd * sf * Math.cos(b) - sd * cf * Math.sin(b) * Math.cos(g) + cd * cf * Math.cos(b) * Math.cos(w) + cd * sf * Math.sin(b) * Math.cos(g) * Math.cos(w) + cd * Math.sin(b) * Math.sin(g) * Math.sin(w);
    out[i] = B * Math.max(0, ci) + Dh * (1 + Math.cos(b)) / 2 + .2 * G * (1 - Math.cos(b)) / 2;
  }
  return out;
}
function parseEPW(txt) {
  const L = txt.split(/\r?\n/), loc = (L[0] || '').split(','); if (loc[0].toUpperCase() !== 'LOCATION') throw Error('This is not an EPW file: the first line should start with LOCATION.');
  const rows = L.slice(8).filter(x => x.split(',').length > 30).map(x => x.split(',')).filter(r => !(+r[1] === 2 && +r[2] === 29)).slice(0, 8760);
  if (rows.length < 8760) throw Error('The file has ' + rows.length + ' hours. A full year of 8,760 is needed.');
  const f = (k, bad, dflt) => Float64Array.from(rows, r => { const v = parseFloat(r[k]); return isNaN(v) || v >= bad ? dflt : v; });
  const W = { T: f(6, 99, 10), v: f(21, 999, 3), dir: f(20, 999, 0), ghi: f(13, 9999, 0), dni: f(14, 9999, 0), dhi: f(15, 9999, 0), rain: f(33, 900, 0), la: +loc[6], epw: true, name: loc[1] + ', ' + loc[3], el: +loc[9] || 0 };
  const rh = f(8, 999, 70); W.p = Float64Array.from(rh, (h, i) => clamp(h, 1, 100) / 100 * (W.T[i] < 0 ? 610.5 * Math.exp(17.269 * W.T[i] / (237.3 + W.T[i])) : psat(W.T[i]))).map((p, i) => Math.min(p, .995 * psat(W.T[i])));
  return W;
}
const monthly = (W, a) => DIM.map((n, m) => { let s = 0; for (let i = MON0[m] * 24; i < MON0[m + 1] * 24; i++) s += a[i]; return s / (n * 24); });

// ---------- indoor climate ----------
const CLASSP = [0, 270, 540, 810, 1080, 1360];
// EN 15026 model: 20 C below 10 C outside, rising to 25 C at 20 C; humidity from lo at -10 C to lo + 30 at 20 C.
// lo: 25 low, 30 medium, 35 medium + 5 % design, 40 high moisture load. t = outdoor temperature (daily or monthly mean), pe = outdoor vapour pressure. Returns [T inside, vapour pressure inside]
function indoor(I, t, pe) {
  let Ti = I.T, p;
  if (I.mode === 'en') { Ti = clamp(20 + (t - 10) * .5, 20, 25); const lo = I.lo, rh = clamp(lo + t + 10, lo, lo + 30); return [Ti, rh / 100 * psat(Ti)]; }
  if (I.float) Ti = Math.max(Ti, Math.min(t + (I.gain || 1), 27));
  if (I.mode === 'const') return [Ti, I.rh / 100 * psat(Ti)];
  if (I.mode === 'class') p = pe + CLASSP[I.cls] * clamp((20 - t) / 20, 0, 1);
  else { const n = I.ach + (t > 15 ? Math.min((t - 15) * .25, 1.5) : 0); p = pe + I.G / 24 / (n * I.V) * RV * (Ti + 273.15); } // kg/day, air changes, m3
  return [Ti, Math.min(p, .95 * psat(Ti))];
}

// ---------- materials ----------
const WOODISO = [[0, 0], [.1, .17], [.3, .4], [.5, .58], [.65, .75], [.8, 1], [.9, 1.28], [.95, 1.5], [.98, 1.75], [.99, 1.95]];
function prep(m) {
  const wf = Math.max(m.wf, m.w80 * 1.6), rr = m.w80 / wf, b = .8 * (1 - rr) / (.8 - rr), wm = Math.max(m.por * 1000, wf * 1.05), S = (wm - wf) / .01;
  let w, dw;
  if (m.iso) { w = m.iso; dw = f => (w(Math.min(f + 1e-5, .999999)) - w(f - 1e-5)) / (Math.min(f + 1e-5, .999999) - f + 1e-5); }
  else if (m.h) {
    const X = WOODISO.map(a => a[0]).concat(1), Y = WOODISO.map(a => a[1] * m.w80).concat(wf), n = X.length;
    const k = f => { let i = 1; while (i < n - 1 && f > X[i]) i++; return i; };
    w = f => f >= 1 ? wf + (f - 1) * S : f <= 0 ? 0 : (i => Y[i - 1] + (Y[i] - Y[i - 1]) * (f - X[i - 1]) / (X[i] - X[i - 1]))(k(f));
    dw = f => f >= 1 ? S : (i => (Y[i] - Y[i - 1]) / (X[i] - X[i - 1]))(k(f));
  } else { w = f => f >= 1 ? wf + (f - 1) * S : f <= 0 ? 0 : wf * (b - 1) * f / (b - f); dw = f => f >= 1 ? S : wf * (b - 1) * b / (b - Math.max(f, 0)) ** 2; }
  const Ds = m.A > 0 ? 3.8 * (m.A / wf) ** 2 : 0, lk = Math.log(1000);
  const Dl = m.Dl || (Ds ? (x, rain) => { const s = x / wf; return (rain ? Ds : Ds * .1) * Math.exp(lk * (Math.min(s, 1) - 1)) * (x < m.w80 ? x / m.w80 : 1); } : null);
  const im = 1 / m.mu, iw = 1 / (m.muw || m.mu);
  const del = m.del || (f => D0 * (im + (iw - im) * clamp((f - .3) / .5, 0, 1)));
  const lam = m.lam || (m.air ? () => m.k : m.ins ? x => m.k + .9 * Math.max(0, Math.min(x, wf) - m.w80) / 1000 : x => m.k * (1 + (m.mk || 0) * Math.max(0, Math.min(x, wf) - m.w80) / m.rho));
  return { w, dw, Dl, del, lam, C: m.rho * m.c, wf, wm, m };
}
const memSd = (sd, f) => { if (typeof sd === 'number') return sd; if (f <= sd[0][0]) return sd[0][1]; for (let i = 1; i < sd.length; i++) if (f <= sd[i][0]) { const a = sd[i - 1], b = sd[i]; return Math.exp(Math.log(a[1]) + Math.log(b[1] / a[1]) * (f - a[0]) / (b[0] - a[0])); } return sd[sd.length - 1][1]; };
// Air layer thermal resistance, ISO 6946 Table 8
function airR(d, flow, refl) { const mm = d * 1000, T = flow === 'up' ? [[0, 0], [5, .11], [7, .13], [10, .15], [15, .16], [300, .16]] : flow === 'down' ? [[0, 0], [5, .11], [7, .13], [10, .15], [15, .17], [25, .19], [50, .21], [100, .22], [300, .23]] : [[0, 0], [5, .11], [7, .13], [10, .15], [15, .17], [25, .18], [300, .18]]; let i = 1; while (i < T.length - 1 && mm > T[i][0]) i++; const a = T[i - 1], b = T[i], R = a[1] + (b[1] - a[1]) * Math.min(1, (mm - a[0]) / (b[0] - a[0])); return refl ? R * (flow === 'up' ? 1.9 : flow === 'down' ? 4 : 2.6) * (mm < 10 ? .75 : 1) : R; }
// Component air leakage coefficient, m3/(m2 h Pa), from airtightness q50 (Zirkelbach et al. 2009; Kuenzel et al. 2012)
const kcl = q => { const X = [[0, 0], [1, .0015], [3, .004], [5, .007], [10, .014], [15, .021]]; for (let i = 1; i < X.length; i++) if (q <= X[i][0]) return X[i - 1][1] + (X[i][1] - X[i - 1][1]) * (q - X[i - 1][0]) / (X[i][0] - X[i - 1][0]); return .0014 * q; };
const RSI = { side: .13, up: .10, down: .17 };

// ---------- mould ----------
// VTT model with the 2010 sensitivity classes. 0 very sensitive, 1 sensitive, 2 medium resistant, 3 resistant
const VTT = [{ k: [1, 2], A: 1, B: 7, C: 2, rh: 80, dec: 1 }, { k: [.578, .386], A: .3, B: 6, C: 1, rh: 80, dec: .5 }, { k: [.072, .097], A: 0, B: 5, C: 1.5, rh: 85, dec: .25 }, { k: [.033, .014], A: 0, B: 3, C: 1, rh: 85, dec: .1 }];
const rhCrit = (t, v) => t > 20 ? v.rh : Math.max(v.rh, -.00267 * t ** 3 + .160 * t * t - 3.13 * t + 100);
function mouldStep(s, T, RH, v) { // s = {M, dry}, one hour
  const c = rhCrit(T, v);
  if (T > 0 && T < 50 && RH >= c) {
    const x = (c - RH) / (c - 100.0001), mx = Math.max(0, v.A + v.B * x - v.C * x * x), k2 = Math.max(1 - Math.exp(2.3 * (s.M - mx)), 0);
    s.M += v.k[s.M < 1 ? 0 : 1] * k2 / (24 * 7 * Math.exp(-.68 * Math.log(T) - 13.9 * Math.log(RH) + 66.02)); s.dry = 0;
  } else { s.dry++; s.M = Math.max(0, s.M - v.dec * (s.dry <= 6 ? .00133 : s.dry <= 24 ? 0 : .000667)); }
  return s.M;
}

// ---------- grid ----------
function grid(layers, ref = 1) {
  const cells = [], faces = []; let mem = 0, memOf = [], x = 0; const span = [];
  layers.forEach((L, li) => {
    if (L.m.mem) { memOf.push(li); span.push([x, x, -1, -1]); return; }
    const d = L.d / 1000, i0 = cells.length; let dx;
    if (L.m.air || d < .0025) dx = [d];
    else { const s0 = Math.min(d / 4, d > .03 ? .0025 : .0015) / ref, cap = Math.max(d / 7 / ref, s0), h = []; let s = s0, t = 0; while (t + s < d / 2) { h.push(s); t += s; s = Math.min(s * (1 + .7 / ref), cap); } const f = d / 2 / t; dx = [...h.map(a => a * f), ...h.map(a => a * f).reverse()]; }
    dx.forEach((a, k) => { faces.push(k === 0 ? memOf : null); if (k === 0) memOf = []; cells.push({ dx: a, x: x + a / 2, L: li }); x += a; });
    span.push([x - d, x, i0, cells.length - 1]);
  });
  faces.push(memOf); return { cells, faces, span, len: x };
}

// Pore water freezes when its chemical potential equals that of ice, so at t < 0 only w(phi_ice) stays liquid
const phiIce = t => Math.exp(.00972 * t);
// ---------- transient solver (EN 15026: coupled heat and moisture in one dimension) ----------
// job: layers [{m, d, vent}], bc(i) boundary values per hour, opts
function transient(job, onProgress) {
  const { layers } = job, G = job.G || grid(layers, job.ref), n = G.cells.length, P = layers.map(L => L.m.mem ? null : prep(L.m)), pm = G.cells.map(c => P[c.L]);
  const F = () => new Float64Array(n), T = F().fill(job.T0 ?? 20), f = F(), To = F(), fo = F(), wo = F(), Tk = F(), fk = F(), ps = F(), dp = F(), w = F(), dw = F(), lam = F(), del = F(), Dl = F(), a = F(), b = F(), c = F(), r = F(), gvL = new Float64Array(n + 1), glL = new Float64Array(n + 1), gtL = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) f[i] = (layers[G.cells[i].L].f0 ?? job.f0 ?? .8);
  const dx = Float64Array.from(G.cells, c => c.dx), lid = G.cells.map(c => c.L), noCap = i => !pm[i].Dl;
  const solve = x => { for (let i = 1; i < n; i++) { const m = a[i] / b[i - 1]; b[i] -= m * c[i - 1]; r[i] -= m * r[i - 1]; } x[n - 1] = r[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) x[i] = (r[i] - c[i] * x[i + 1]) / b[i]; };
  const memG = (faceI, fl, fr) => { const M = G.faces[faceI]; if (!M || !M.length) return 0; let s = 0; for (const k of M) s += memSd(layers[k].m.sd, clamp((fl + fr) / 2, 0, 1)); return s / D0; };
  const S = job.src || {}; // {leakCell, ventCells, rainCell}
    function step(B, dt, depth) {
    To.set(T); fo.set(f); for (let i = 0; i < n; i++) wo[i] = pm[i].w(fo[i]);
    let wetIn = 0, ok = false, rainFix = -1; const K1 = [0, 0];
    for (let it = 0; it < 14; it++) {
      Tk.set(T); fk.set(f);
      for (let i = 0; i < n; i++) { const p = pm[i], q = fk[i]; ps[i] = psat(Tk[i]); dp[i] = ps[i] * (Tk[i] >= 0 ? 4097.9 / (237.3 + Tk[i]) ** 2 : 5807.8 / (265.5 + Tk[i]) ** 2); w[i] = p.w(q); dw[i] = Math.max(p.dw(q), 1e-6); lam[i] = p.lam(w[i]); del[i] = p.del(q); const wu = Tk[i] < 0 ? Math.min(w[i], p.w(phiIce(Tk[i]))) : w[i]; Dl[i] = p.Dl ? Math.max(p.Dl(Math.min(wu, p.wf), B.rain > 0), 1e-30) : 0; }
      for (let i = 1; i < n; i++) {
        gtL[i] = 1 / (dx[i - 1] / 2 / lam[i - 1] + dx[i] / 2 / lam[i]);
        gvL[i] = 1 / (dx[i - 1] / 2 / del[i - 1] + dx[i] / 2 / del[i] + memG(i, fk[i - 1], fk[i]));
        const M = G.faces[i];
        if (!Dl[i - 1] || !Dl[i] || (M && M.length)) glL[i] = 0;
        else if (lid[i - 1] === lid[i]) { const l = Math.log(Dl[i] / Dl[i - 1]), D = Math.abs(l) < 1e-6 ? Dl[i] : (Dl[i] - Dl[i - 1]) / l, df = fk[i] - fk[i - 1]; glL[i] = D * (Math.abs(df) < 1e-7 ? (dw[i] + dw[i - 1]) / 2 : Math.max(0, (w[i] - w[i - 1]) / df)) * 2 / (dx[i] + dx[i - 1]); }
        else glL[i] = 1 / (dx[i - 1] / 2 / (Dl[i - 1] * dw[i - 1]) + dx[i] / 2 / (Dl[i] * dw[i]));
      }
      const he = 1 / (1 / B.he + dx[0] / 2 / lam[0]), hi = 1 / (1 / B.hi + dx[n - 1] / 2 / lam[n - 1]);
      const ge = 1 / (1 / B.be + dx[0] / 2 / (del[0] + Dl[0] * dw[0] / ps[0]) + (B.sde || 0) / D0 + memG(0, B.pe / psat(B.Te), fk[0])), gi = 1 / (1 / B.bi + dx[n - 1] / 2 / (del[n - 1] + Dl[n - 1] * dw[n - 1] / ps[n - 1]) + (B.sdi || 0) / D0 + memG(n, fk[n - 1], B.pi / psat(B.Ti)));
      K1[0] = ge; K1[1] = gi;
      // heat
      for (let i = 0; i < n; i++) {
        const C = (pm[i].C + CW * w[i]) * dx[i] / dt; let d = C, q = C * To[i];
        if (!pm[i].m.air && (Tk[i] < 0 || To[i] < 0)) { const p = pm[i], ic = t => t < 0 ? Math.max(0, w[i] - p.w(phiIce(t))) : 0, dt0 = Tk[i] - To[i], tt = Math.abs(dt0) > .002 ? To[i] : Tk[i] + .01, Ci = HF * Math.max(0, (ic(tt) - ic(Tk[i])) / (Tk[i] - tt)) * dx[i] / dt; d += Ci; q += Ci * To[i]; }
        let lat = 0; if (i > 0) lat += gvL[i] * (fk[i - 1] * ps[i - 1] - fk[i] * ps[i]); if (i < n - 1) lat += gvL[i + 1] * (fk[i + 1] * ps[i + 1] - fk[i] * ps[i]);
        a[i] = i ? -gtL[i] : 0; c[i] = i < n - 1 ? -gtL[i + 1] : 0; d -= a[i] + c[i];
        // latent heat, linearised in temperature so that thin wet layers stay stable
        const ga = i ? gvL[i] : ge, gc = i < n - 1 ? gvL[i + 1] : gi, hd = HV * fk[i] * dp[i] * (ga + gc); d += hd; q += hd * Tk[i];
        if (i) { const h = HV * ga * fk[i - 1] * dp[i - 1]; a[i] -= h; q -= h * Tk[i - 1]; }
        if (i < n - 1) { const h = HV * gc * fk[i + 1] * dp[i + 1]; c[i] -= h; q -= h * Tk[i + 1]; }
        if (i === 0) { lat += ge * (B.pe - fk[0] * ps[0]); d += he; q += he * B.Te + he / B.he * B.sol; }
        if (i === n - 1) { lat += gi * (B.pi - fk[i] * ps[i]); d += hi; q += hi * B.Ti; }
        if (S.vent) for (const v of S.vent) if (v.i === i) { const g = v.q / 3600 * RHOA * CPA; d += g; q += g * B.Tv; }
        if (S.leak === i && B.leak > 0) lat += B.leak / 3600 * Math.max(0, B.pi / (RV * (B.Ti + 273.15)) - ps[i] / (RV * (Tk[i] + 273.15)));
        b[i] = d; r[i] = q + HV * lat;
      }
      solve(T);
      // moisture
      for (let i = 0; i < n; i++) {
        const psn = psat(T[i]), C = dw[i] * dx[i] / dt; ps[i] = psn; b[i] = C; r[i] = C * fk[i] - (w[i] - wo[i]) * dx[i] / dt;
      }
      for (let i = 0; i < n; i++) {
        a[i] = i ? -(gvL[i] * ps[i - 1] + glL[i]) : 0; c[i] = i < n - 1 ? -(gvL[i + 1] * ps[i + 1] + glL[i + 1]) : 0;
        if (i) b[i] += gvL[i] * ps[i] + glL[i]; if (i < n - 1) b[i] += gvL[i + 1] * ps[i] + glL[i + 1];
        if (i === 0) { b[0] += ge * ps[0]; r[0] += ge * B.pe; }
        if (i === n - 1) { b[i] += gi * ps[i]; r[i] += gi * B.pi; }
        if (S.vent) for (const v of S.vent) if (v.i === i) { const g = v.q / 3600 / (RV * (T[i] + 273.15)); b[i] += g * ps[i]; r[i] += g * B.pv; }
        if (S.loft === i && B.leak > 0) { b[i] += B.leak / 3600 * ps[i] / (RV * (T[i] + 273.15)); r[i] += B.leak / 3600 * B.pi / (RV * (B.Ti + 273.15)); }
        if (S.leak === i && B.leak > 0) r[i] += B.leak / 3600 * Math.max(0, B.pi / (RV * (B.Ti + 273.15)) - ps[i] / (RV * (T[i] + 273.15)));
        if (S.wet === i && B.wet > 0) r[i] += wetIn = B.wet * clamp((1 - fk[i]) * 50, 0, 1); // no more than free saturation, the rest drains
      }
      if (B.rain > 0) { const K = .02, lim = K * (.9995 - fk[0]); if (it < 4 || rainFix < 0) rainFix = lim > B.rain ? 1 : 0; else if (rainFix && fk[0] > 1) rainFix = 0; if (rainFix) r[0] += B.rain; else { b[0] += K; r[0] += K * .9995; } }
      solve(f);
      let e = 0; for (let i = 0; i < n; i++) { if (f[i] < .001) f[i] = .001; const lim = 1.05; if (f[i] > lim) f[i] = lim; e = Math.max(e, Math.abs(f[i] - fk[i]) * 10, Math.abs(T[i] - Tk[i])); if (!(f[i] === f[i])) { e = 1e9; break; } }
      if (e < .004) { ok = true; break; }
      if (it > 5) for (let i = 0; i < n; i++) { f[i] = .5 * (f[i] + fk[i]); T[i] = .5 * (T[i] + Tk[i]); }
      if (it === 13 && e < .05) ok = true;
    }
    if (!ok && depth < 4) { T.set(To); f.set(fo); const T1 = To.slice(), f1 = fo.slice(); step(B, dt / 2, depth + 1); step(B, dt / 2, depth + 1); return; }
    if (!ok) fails++;
    { let g = K1[0] * (B.pe - f[0] * ps[0]) + K1[1] * (B.pi - f[n - 1] * ps[n - 1]) + wetIn + (B.rain > 0 ? rainFix ? B.rain : .02 * (.9995 - f[0]) : 0);
      if (S.vent) for (const v of S.vent) g += v.q / 3600 * (B.pv - f[v.i] * ps[v.i]) / (RV * (T[v.i] + 273.15));
      if (S.loft >= 0 && B.leak > 0) g += B.leak / 3600 * (B.pi / (RV * (B.Ti + 273.15)) - f[S.loft] * ps[S.loft] / (RV * (T[S.loft] + 273.15)));
      if (S.leak >= 0 && B.leak > 0) g += B.leak / 3600 * Math.max(0, B.pi / (RV * (B.Ti + 273.15)) - ps[S.leak] / (RV * (T[S.leak] + 273.15)));
      bal.in += g * dt; bal.abs += Math.abs(g) * dt; }
  }
  let fails = 0; const bal = { in: 0, abs: 0 };
  return { G, P, pm, T, f, dx, n, step, w: i => pm[i].w(f[i]), fails: () => fails, bal };
}

// ---------- full assessment of a design ----------
// des: {layers (outside to inside) with resolved materials, el, ...conditions}. See runJob in the page code for assembly.
function setupLayers(des) {
  const flow = des.flow, out = []; let vent = -1;
  des.layers.forEach((L, i) => { if (L.m.air && L.vent > 0) vent = i; });
  des.layers.forEach((L, i) => {
    if (L.m.air) { const d = L.d / 1000, R = L.vent > 0 ? Math.min(airR(d, flow, L.m.refl), .18) : airR(d, flow, L.m.refl); out.push({ ...L, m: { ...L.m, k: d / R, mu: Math.min(1, .01 / d), rho: 1.2, c: 1006, w80: .4, wf: 2, por: .999, A: 0 } }); }
    else out.push({ ...L });
  });
  return { layers: out, vent };
}
// Cladding brackets that pass through the outer insulation (BR 443 clause 4.8.5: U = U0 + n chi).
function bracketZone(layers) { // first and last insulation layer the bracket crosses, or null
  let v = -1; layers.forEach((L, i) => { if (L.m.air && L.vent > 0) v = i; }); let a = -1, b = -1;
  for (let i = v + 1; i < layers.length; i++) { const L = layers[i]; if (L.m.ins && !L.br) { if (a < 0) a = i; b = i; } else if (a >= 0 && !L.m.mem) break; else if (a < 0 && L.m.ins) break; }
  return a < 0 ? null : { a, b, v };
}
// Drop of the temperature factor on the room surface right behind one bracket. Axisymmetric steady conduction through the
// layers inside the bracket foot, scaled so that the extra heat flow from the room equals chi. Returns null for insulated
// frames: the studs spread the heat in a way that this simple shape cannot show.
function bracketDrop(layers, z, chi, n, Rout) {
  if (layers.slice(z.b + 1).some(L => L.m.ins)) return null;
  const pad = .05, nr = 26, Rm = Math.max(1 / Math.sqrt(Math.PI * Math.max(n, .2)), .15), r = [0, pad / 3, pad * 2 / 3, pad]; for (let j = 1; j <= nr - 3; j++) r.push(pad * Math.pow(Rm / pad, j / (nr - 3)));
  const zs = []; layers.slice(z.b + 1).forEach(L => { if (L.m.mem) return; const d = L.d / 1000, c = Math.max(1, Math.min(6, Math.ceil(d / .02))); for (let i = 0; i < c; i++) zs.push({ d: d / c, k: L.m.k }); });
  const nz = zs.length; if (!nz) return 0; const N = nr * nz, w = nz, A = Array.from({ length: N }, () => new Float64Array(2 * w + 1)), q = new Float64Array(N), hi = 1 / .25, he = 1 / Rout, id = (i, j) => i * nz + j, K = (i, j) => zs[j].k;
  const link = (a, b, g) => { A[a][w] += g; A[b][w] += g; A[a][w + b - a] -= g; A[b][w + a - b] -= g; };
  for (let i = 0; i < nr; i++) { const area = Math.PI * (r[i + 1] ** 2 - r[i] ** 2); for (let j = 0; j < nz; j++) {
    const c = id(i, j); if (j < nz - 1) link(c, id(i, j + 1), area / (zs[j].d / 2 / K(i, j) + zs[j + 1].d / 2 / K(i, j + 1)));
    if (i < nr - 1) { const m = (r[i] + r[i + 1]) / 2, p = (r[i + 1] + r[i + 2]) / 2, lg = (x, y) => Math.log(y / Math.max(x, 1e-4)); link(c, id(i + 1, j), 2 * Math.PI * zs[j].d / (lg(m, r[i + 1]) / K(i, j) + lg(r[i + 1], p) / K(i + 1, j))); }
    if (j === 0) { A[c][w] += area / (zs[0].d / 2 / K(i, 0) + 1 / he); if (r[i + 1] <= pad + 1e-9) q[c] = area / (Math.PI * pad * pad); }
    if (j === nz - 1) A[c][w] += area / (zs[j].d / 2 / K(i, j) + 1 / hi); } }
  for (let c = 0; c < N; c++) for (let k = 1; k <= w && c + k < N; k++) { const f = A[c + k][w - k] / A[c][w]; if (!f) continue; for (let m = 0; m <= w; m++) A[c + k][w - k + m] -= f * A[c][w + m]; q[c + k] -= f * q[c]; }
  for (let c = N - 1; c >= 0; c--) { for (let k = 1; k <= w && c + k < N; k++) q[c] -= A[c][w + k] * q[c + k]; q[c] /= A[c][w]; }
  let flow = 0, top = 0; for (let i = 0; i < nr; i++) { const t = q[id(i, nz - 1)], ts = t / hi / (zs[nz - 1].d / 2 / K(i, nz - 1) + 1 / hi); if (i === 0) top = ts; flow += Math.PI * (r[i + 1] ** 2 - r[i] ** 2) * hi * ts; }
  return top * chi / flow;
}
// Wind posts in cavity walls (BR 443 clause 4.8.4: U = U0 + psi L / A, and L / A = 1 / spacing). They count only where they
// cross the cavity insulation, so the wall needs a masonry outer leaf, insulation in the cavity and a masonry inner leaf.
function postZone(layers) {
  const z = bracketZone(layers); if (!z) return null; const leaf = L => L.m.min && !L.m.ins && L.d >= 60;
  let i = z.b + 1; while (layers[i] && layers[i].m.mem) i++; return layers[i] && leaf(layers[i]) && layers.slice(0, z.a).some(leaf) ? { ...z, leaf: i } : null;
}
function mesh2(pts, big) { // grid lines at every given position, finer cells between them, stretched cells at the far ends if big
  const p = [...new Set(pts.map(v => +v.toFixed(6)))].sort((a, b) => a - b), o = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], w = p[i] - a, end = i === 1 && big ? 1 : i === p.length - 1 && big ? 2 : 0; if (end) { const n = 12, q = 1.35, s = (Math.pow(q, n) - 1) / (q - 1), g = []; let c = 0; for (let j = 0; j < n; j++) { c += w / s * Math.pow(q, j); g.push(c); } (end === 2 ? g : g.map(v => w - v).reverse().slice(1).concat(w)).forEach(v => o.push(a + v)); } else { const n = Math.max(4, Math.min(10, Math.ceil(w / .01))); for (let j = 1; j <= n; j++) o.push(a + w * j / n); } } return o;
}
function solve2(xs, ys, K, Rse, Rsi) { // steady field with 0 outside (first y) and 1 inside (last y), no flow through the sides
  const nx = xs.length - 1, ny = ys.length - 1, N = nx * ny, w = ny;
  const kk = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => K(i, j))), dx = i => xs[i + 1] - xs[i], dy = j => ys[j + 1] - ys[j], A = Array.from({ length: N }, () => new Float64Array(w + 1)), q = new Float64Array(N); // upper half band, symmetric
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const c = i * ny + j;
    if (j < ny - 1) { const g = dx(i) / (dy(j) / 2 / kk[i][j] + dy(j + 1) / 2 / kk[i][j + 1]); A[c][0] += g; A[c + 1][0] += g; A[c][1] -= g; }
    if (i < nx - 1) { const g = dy(j) / (dx(i) / 2 / kk[i][j] + dx(i + 1) / 2 / kk[i + 1][j]); A[c][0] += g; A[c + ny][0] += g; A[c][w] -= g; }
    if (j === 0) A[c][0] += dx(i) / (dy(0) / 2 / kk[i][0] + Rse); if (j === ny - 1) { const g = dx(i) / (dy(j) / 2 / kk[i][j] + Rsi); A[c][0] += g; q[c] += g; } }
  for (let c = 0; c < N; c++) for (let m = 1; m <= w && c + m < N; m++) { const f = A[c][m] / A[c][0]; if (!f) continue; for (let n = m; n <= w; n++) A[c + m][n - m] -= f * A[c][n]; q[c + m] -= f * q[c]; }
  for (let c = N - 1; c >= 0; c--) { for (let m = 1; m <= w && c + m < N; m++) q[c] -= A[c][m] * q[c + m]; q[c] /= A[c][0]; }
  let flow = 0, fmin = 1; for (let i = 0; i < nx; i++) { const g = 1 / (dy(ny - 1) / 2 / kk[i][ny - 1] + Rsi), h = g * (1 - q[i * ny + ny - 1]); flow += h * dx(i); fmin = Math.min(fmin, 1 - h * Rsi); }
  return { flow, fmin, T: q, nx, ny };
}
const steel2 = {}; // results already worked out, by geometry
// Two-dimensional steady conduction through a plan section of the wall with the post in it. Finite volumes on a grid whose
// lines follow every steel face. shape: angle (one leg in the inner leaf, flange in the cavity) or channel (cavity only).
function postCalc(layers, z, shape, k, Rse, Rsi) {
  const L = layers.slice(z.v + 1).filter(x => !x.m.mem), key = JSON.stringify([L.map(x => [x.d, x.m.k]), shape, k, Rse, Rsi, z]); if (steel2[key]) return steel2[key];
  const t = shape === 'angle' ? .006 : .004, fl = .06, X = .6, zl = [0]; L.forEach(x => zl.push(zl[zl.length - 1] + x.d / 1000));
  const at = l => layers.slice(z.v + 1, l).filter(x => !x.m.mem).length, za = zl[at(z.a)], zb = zl[at(z.leaf)], full = z.v < 0 && !layers.slice(0, z.a).reverse().find(x => !x.m.mem)?.m.air, zo = za + (full ? Math.min(.01, (zb - za) / 3) : 0), ze = shape === 'angle' ? zl[at(z.leaf) + 1] - .01 : zb;
  const steel = [[-t / 2, t / 2, zo, ze], [-t / 2, fl - t / 2, zo, zo + t]]; if (shape !== 'angle') steel.push([-t / 2, fl - t / 2, zb - t, zb]);
  const xs = mesh2([-X, -t / 2, t / 2, fl - t / 2, X], true), ys = mesh2([...zl, zo, zo + t, ze, ...(shape === 'angle' ? [] : [zb - t])]);
  const K = (i, j) => { const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; if (steel.some(s => x > s[0] && x < s[1] && y > s[2] && y < s[3])) return k; let l = 0; while (l < L.length - 1 && y > zl[l + 1]) l++; return L[l].m.k; };
  const { flow, fmin } = solve2(xs, ys, K, Rse, Rsi);
  const U = 1 / (Rse + Rsi + L.reduce((s, x) => s + x.d / 1000 / x.m.k, 0)); return steel2[key] = { psi: flow - U * 2 * X, fmin };
}
function steady(des) { // resistances and U-value, ISO 6946
  const { layers, vent } = setupLayers(des), Rsi = RSI[des.flow] , Rse = vent >= 0 ? Rsi : des.ext === 'ground' ? 0 : des.ext === 'void' ? Rsi : .04;
  const L = layers.slice(vent + 1).map(l => ({ l, R: l.m.mem ? 0 : l.d / 1000 / l.m.k, sd: l.m.mem ? memSd(l.m.sd, .45) : l.m.air ? .01 : l.d / 1000 * l.m.mu }));
  const R = L.reduce((s, x) => s + x.R, 0), Uid = 1 / (R + Rsi + Rse), fr = clamp(des.frame || 0, 0, .5);
  // timber or steel bridging through the main insulation, upper and lower limit method for one bridged layer
  let U = Uid; const k = L.reduce((b, x, i) => x.l.m.ins && x.l.br && (b < 0 || x.R > L[b].R) ? i : b, -1);
  if (fr > 0 && k >= 0) { const d = L[k].l.d / 1000, Rt = d / .13, Ra = R - L[k].R + Rsi + Rse, up = 1 / (fr / (Ra + Rt) + (1 - fr) / (Ra + L[k].R)), lo = Ra + 1 / (fr / Rt + (1 - fr) / L[k].R); U = 2 / (up + lo); }
  const fsi = 1 - .25 / (R + .25 + Rse), out = { L, R, Uid, U, U0: U, dU: 0, Rsi, Rse, vent, fsi, fbr: null }, z = des.bk && des.bk.n > 0 && des.bk.chi > 0 ? bracketZone(layers) : null;
  if (z) { out.dU = des.bk.n * des.bk.chi; out.U = U + out.dU; let Ro = Rse; for (let i = z.v + 1; i <= z.b; i++) if (!layers[i].m.mem) Ro += layers[i].d / 1000 / layers[i].m.k; const drop = bracketDrop(layers, z, des.bk.chi, des.bk.n, Ro); if (drop != null) out.fbr = Math.max(0, fsi - drop); }
  out.dUp = 0; out.fwp = null; const w = des.wp && des.wp.s > 0 ? postZone(layers) : null;
  if (w) { const p = des.wp, c = postCalc(layers, w, p.shape || 'angle', p.k || 17, Rse, Rsi), h = postCalc(layers, w, p.shape || 'angle', p.k || 17, Rse, .25); out.psi = p.psi ?? c.psi; out.dUp = out.psi / p.s; out.U += out.dUp; out.fwp = fsi - (fsi - h.fmin) * Math.max(0, out.psi / c.psi); }
  return out;
}
function glaser(des, clim) { // ISO 13788 monthly method. clim: {T[12], p[12], Ti[12], pi[12]}
  const st = steady(des), nodes = []; // from outside: cumulative R and sd
  let R = st.Rse, z = 0; nodes.push({ R, z, at: -1 });
  st.L.forEach((x, i) => { const k = x.l.m.mem || x.l.m.air ? 1 : Math.max(1, Math.min(6, Math.ceil(x.R / .25))); for (let j = 0; j < k; j++) { R += x.R / k; z += x.sd / k; nodes.push({ R, z: Math.max(z, nodes[nodes.length - 1].z + 1e-9), at: j === k - 1 ? i : -2 - i }); } });
  const N = nodes.length, RT = R + st.Rsi, Ma = new Float64Array(N), hist = []; let start = 0;
  const month = (m, acc) => {
    const Te = clim.T[m], Ti = clim.Ti[m], pe = Math.min(clim.p[m], psat(Te)), pi = clim.pi[m], t = nodes.map(q => Te + (Ti - Te) * q.R / RT), ps = t.map(psat), p = ps.slice(); p[0] = Math.min(pe, ps[0]); p[N - 1] = Math.min(pi, ps[N - 1]);
    const fix = [0]; for (let i = 1; i < N - 1; i++) if (acc[i] > 1e-9) fix.push(i); fix.push(N - 1);
    const on = new Set(fix); // greatest convex minorant of saturation between fixed points
    for (let q = 0; q < fix.length - 1; q++) { const h = [fix[q]]; for (let i = fix[q] + 1; i <= fix[q + 1]; i++) { while (h.length > 1) { const A = h[h.length - 2], B = h[h.length - 1]; if ((p[B] - p[A]) * (nodes[i].z - nodes[A].z) >= (p[i] - p[A]) * (nodes[B].z - nodes[A].z)) h.pop(); else break; } h.push(i); } h.forEach(i => on.add(i)); }
    const O = [...on].sort((x, y) => x - y), g = new Float64Array(N), sec = DIM[m] * 86400;
    for (let k = 1; k < O.length - 1; k++) { const i = O[k], a = O[k - 1], b = O[k + 1]; g[i] = D0 * ((p[b] - p[i]) / (nodes[b].z - nodes[i].z) - (p[i] - p[a]) / (nodes[i].z - nodes[a].z)) * sec; }
    for (let k = 1; k < O.length; k++) for (let i = O[k - 1] + 1; i < O[k]; i++) p[i] = p[O[k - 1]] + (p[O[k]] - p[O[k - 1]]) * (nodes[i].z - nodes[O[k - 1]].z) / (nodes[O[k]].z - nodes[O[k - 1]].z);
    return { t, ps, p, g };
  };
  const dryness = m => month(m, Ma).g.reduce((s, x) => s + Math.max(0, x), 0);
  for (let m = 0; m < 12; m++) if (dryness(m) > 1e-9 && dryness((m + 11) % 12) <= 1e-9) { start = m; break; }
  for (let k = 0; k < 12; k++) { const m = (start + k) % 12, q = month(m, Ma); for (let i = 0; i < N; i++) Ma[i] = Math.max(0, Ma[i] + q.g[i]); hist[k] = { m, tot: Ma.reduce((s, x) => s + x, 0), at: Array.from(Ma), ...q }; }
  const peak = Math.max(...hist.map(h => h.tot)), left = hist[11].tot, pk = hist.reduce((a, h) => h.tot > a.tot ? h : a, hist[0]), pi = pk.at.reduce((b, v, i) => v > pk.at[b] ? i : b, 0);
  let fmin = 0, fm = 0; clim.T.forEach((Te, m) => { const ts = tdew(clim.pi[m] / .8), d = clim.Ti[m] - Te; if (d > 2) { const q = (ts - Te) / d; if (q > fmin) { fmin = q; fm = m; } } });
  return { ...st, nodes, hist, peak, left, node: peak > 1e-6 ? nodes[pi] : null, fmin, fm };
}
function assess(des, onProgress) {
  const W = des.W || makeWeather(des.clim, { alt: des.alt, shift: des.shift }), N = 8760, sun = des.ext ? new Float64Array(N) : planeSun(W, des.tilt, des.az);
  const { layers, vent } = setupLayers(des), G0 = grid(layers, des.ref), sub = des.sub || 1, nY = des.years === 'auto' ? 10 : des.years, start = (des.start ?? 9), h0 = MON0[start] * 24;
  // running daily mean of outdoor air
  const Td = new Float64Array(N), pd = new Float64Array(N); { let s = 0, q = 0; for (let i = -24; i < N; i++) { const j = (i + N) % N; s += W.T[j]; q += W.p[j]; if (i >= 0) { const k = (i - 24 + N) % N; s -= W.T[k]; q -= W.p[k]; Td[i] = s / 24; pd[i] = q / 24; } } }
  const Tann = W.T.reduce((a, b) => a + b, 0) / N, Tmo = monthly(W, W.T), amp = (Math.max(...Tmo) - Math.min(...Tmo)) / 2, mx = Tmo.indexOf(Math.max(...Tmo));
  const ground = i => Tann + .35 * amp * Math.cos(2 * Math.PI * (i / 730 - mx - .5 - 1.3) / 12) + 1.5;
  // sources: ventilated cavities, air leakage into the cold side of insulation, rain leakage behind cladding
  const src = { vent: [], leak: -1, wet: -1 }; layers.forEach((L, i) => { if (L.m.air && L.vent > 0) src.vent.push({ i: G0.span[i][2], q: L.vent * L.d / 1000 }); });
  let ins = -1; layers.forEach((L, i) => { if (i > vent && L.m.ins && (ins < 0 || L.d / L.m.k > layers[ins].d / layers[ins].m.k)) ins = i; }); const av = des.loft ? layers.findIndex(L => L.m.air && L.vent > 0) : vent; // outer limit of the assessed zone
  if (des.loft && vent >= 0) src.loft = G0.span[vent][2]; else if (ins >= 0 && des.q50 > 0) src.leak = G0.span[ins][2];
  if (vent >= 0 && des.wetPct > 0) for (let i = vent + 1; i < layers.length; i++) if (!layers[i].m.mem) { src.wet = G0.span[i][2]; break; }
  if (vent < 0 && des.wetPct > 0 && ins > 0) src.wet = G0.span[ins][2];
  const job = { layers, f0: des.f0 ?? .8, T0: 20, src, ref: des.ref }, X = transient(job), { n, dx, T, f } = X, cells = X.G.cells;
  // assessment points: each interface inside the ventilated cavity, plus room surface and a cold junction
  const pts = []; const solid = layers.map((L, i) => ({ L, i })).filter(q => !q.L.m.mem);
  const vs = solid.findIndex(q => q.i === av);
  if (vs >= 0) pts.push({ k: 'if', a: G0.span[solid[vs].i][3], b: G0.span[solid[vs + 1]?.i ?? solid[vs].i][2], l: solid[vs].i, r: solid[vs + 1]?.i, ext: 1 });
  for (let j = Math.max(vs + 1, 0); j < solid.length - 1; j++) pts.push({ k: 'if', a: G0.span[solid[j].i][3], b: G0.span[solid[j + 1].i][2], l: solid[j].i, r: solid[j + 1].i });
  pts.push({ k: 'si', l: solid[solid.length - 1].i }); if (des.fTB > 0) pts.push({ k: 'tb', l: solid[solid.length - 1].i });
  const cls = i => i == null ? 3 : layers[i].m.sens ?? 2;
  pts.forEach(p => {
    const A = layers[p.l].m, B = p.r != null ? layers[p.r].m : null;
    p.cls = p.k === 'if' ? (p.ext ? cls(p.r) : A.air ? cls(p.r) : B.air ? cls(p.l) : Math.min(cls(p.l), cls(p.r))) : Math.min(cls(p.l), des.finCls ?? 3);
    if (p.k === 'if' && p.r != null) for (let i = p.l + 1; i < p.r; i++) p.cls = Math.min(p.cls, layers[i].m.sens ?? 3);
    // information only: bonded mineral contact, or the back of the outermost skin where nothing organic is present
    p.info = p.k === 'if' && !!(A.min && B && B.min || p.l === 0 && A.sens >= 2 && B.sens >= 2 && p.cls >= 2 || B && (A.tight && B.ins && B.mu >= 30 || B.tight && A.ins && A.mu >= 30)); // metal bonded to foam has no air space
    const foam = m => m.ins && m.mu >= 30 || m.tight; p.side = p.k !== 'if' ? '' : p.ext ? 'b' : foam(A) && !foam(B) ? 'b' : foam(B) && !foam(A) ? 'a' : ''; p.s = { M: 0, dry: 0 }; p.M = []; p.T = []; p.RH = []; p.max = 0; p.maxLast = 0; p.hot = 0;
  });
  const days = nY * 365, wl = layers.map(() => []), tot = [], film = [], indo = { T: [], RH: [] }, out = { T: [], RH: [] }, ft = { n: 0, st: 0 }; let fluxQ = 0, wdHeat = 0;
  const woodL = layers.map((L, i) => L.m.wood && i > vent ? i : -1).filter(i => i >= 0), wood = woodL.map(i => ({ i, mc: [], decay: 0, max: 0 }));
  const acc = pts.map(() => [0, 0]), wAcc = wood.map(() => ({ worst: 0, T: 0, cell: 0 })); let aTi = 0, aRi = 0, aTe = 0, aRe = 0;
  const cT = new Float64Array(n), cF = new Float64Array(n), wall = des.tilt > 60;
  const B = {}, rainF = des.rainF || 0, cosA = i => { if (!W.dir) return 1; const d = (W.dir[i] - (180 + des.az)) * Math.PI / 180; return Math.max(0, Math.cos(d)); };
  let driv = 0, m0 = 0; for (let c = 0; c < n; c++) m0 += X.w(c) * dx[c];
  let yr = 0;
  for (let y = 0, hr = 0; y < nY; y++) {
    // last-year figures start afresh each year
    fluxQ = 0; ft.n = 0; film.length = 0; pts.forEach(p => { p.maxLast = 0; }); wood.forEach(q => { q.max = 0; q.decay = 0; }); yr = y + 1;
    for (let k = 0; k < N; k++, hr++) {
    const i = (h0 + k) % N, Te = W.T[i], pe = W.p[i]; const [Ti, pi] = indoor(des.indoor, Td[i], pd[i]);
    const v = Math.max(W.v[i] * .6, .5); B.Ti = Ti; B.pi = pi; B.hi = 1 / RSI[des.flow]; B.bi = 2.5e-8; B.sdi = des.sdi || 0; B.sde = 0; B.rain = 0; B.wet = 0; B.sol = 0; B.Tv = Te; B.pv = pe;
    if (des.ext === 'ground') { B.Te = ground(i); B.pe = .99 * psat(B.Te); B.he = 50; B.be = 1e-7; }
    else if (des.ext === 'void') { B.Te = Td[i] + .2 * (Ti - Td[i]); B.pe = Math.min(pd[i] + 60, .97 * psat(B.Te)); B.he = 6; B.be = 2e-8; }
    else {
      const hc = 4 + 4 * v; B.Te = Te; B.pe = pe; B.he = hc + 5; B.be = 7e-9 * hc; B.sde = des.sde || 0;
      const cloud = W.rain[i] > 0 ? .1 : .6; B.sol = des.alpha * sun[i] - .9 * 5 * (wall ? .5 : 1) * 11 * cloud;
      const rr = W.rain[i]; if (rr > 0) { const g = wall ? .2 * rr * W.v[i] * (W.dir ? cosA(i) * des.rainRaw : rainF) : rr; if (wall) driv += g; const water = Te > -.5 ? 1 : 0; B.rain = (wall ? .7 : 1) * g / 3600 * water * (des.coat ?? 1); B.wet = des.wetPct / 100 * g / 3600 * water; }
    }
    const dP = 1.3 * 9.81 * (des.stack || 5) / 2 * (Ti - Td[i]) / (Ti + 273.15); B.leak = dP > 0 ? kcl(des.q50) * dP : 0;
    for (let z = 0; z < sub; z++) X.step(B, 3600 / sub, 0);
    // room surface
    const e = n - 1, q = (B.Ti - T[e]) / (1 / B.hi + dx[e] / 2 / X.pm[e].lam(X.w(e))), Ts = B.Ti - q / B.hi, g = (pi - f[e] * psat(T[e])) / (1 / B.bi + B.sdi / D0 + dx[e] / 2 / X.pm[e].del(f[e])), phs = clamp((pi - g / B.bi) / psat(Ts), 0, 1);
    fluxQ += q;
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j]; let t, h;
      if (p.k === 'if') { // face temperature between the two half cells, then humidity on each side of the face
        const ra = dx[p.a] / X.pm[p.a].lam(X.w(p.a)), rb = dx[p.b] / X.pm[p.b].lam(X.w(p.b)); t = T[p.b] + (T[p.a] - T[p.b]) * rb / (ra + rb); const pf = psat(t), ha = f[p.a] * psat(T[p.a]) / pf, hb = f[p.b] * psat(T[p.b]) / pf; h = p.side === 'a' ? ha : p.side === 'b' ? hb : Math.max(ha, hb); } else if (p.k === 'si') { t = Ts; h = phs; } else { t = Td[i] + des.fTB * (Ti - Td[i]); if (des.ext === 'ground') t = Math.max(t, B.Te + des.fTB * (Ti - B.Te)); h = pi / psat(t); }
      h = clamp(h, 0, 1); mouldStep(p.s, t, h * 100, VTT[p.cls]); acc[j][0] += t; acc[j][1] += h; if (p.s.M > p.max) p.max = p.s.M; if (p.s.M > p.maxLast) p.maxLast = p.s.M;
    }
    // freeze and thaw in the outer porous layer, 5 mm in
    if (!des.ext && layers[0].m.min && layers[0].d >= 6 && layers[0].m.cat !== 'Roofing and cladding') { let c5 = 0; while (cells[c5 + 1] && cells[c5].x < .005 && cells[c5 + 1].L === 0) c5++; const S = X.w(c5) / X.pm[c5].wf; if (T[c5] < -1 && S > .85 && !ft.st) { ft.st = 1; ft.n++; } else if (T[c5] > .5) ft.st = 0; }
    for (let c = 0; c < n; c++) { cT[c] += T[c]; cF[c] += f[c]; }
    aTi += Ti; aRi += pi / psat(Ti); aTe += B.Te; aRe += B.pe / psat(B.Te);
    if (hr % 24 === 23) {
      const day = (hr - 23) / 24; let total = 0; layers.forEach((L, l) => { const s = X.G.span[l]; if (s[2] < 0) { wl[l].push(0); return; } let m = 0, d = 0; for (let c = s[2]; c <= s[3]; c++) { m += X.w(c) * dx[c]; d += dx[c]; } wl[l].push(m / d); if (l > vent) total += m; }); tot.push(total);
      pts.forEach((p, j) => { p.T.push(acc[j][0] / 24); p.RH.push(acc[j][1] / 24 * 100); p.M.push(p.s.M); acc[j][0] = acc[j][1] = 0; });
      wood.forEach(q => { const s = X.G.span[q.i]; let bad = 0; // worst 10 mm strip
        let c1 = s[2]; if (q.i === 0) while (cells[c1].x < .01 && c1 < s[3]) c1++; // outer 10 mm of exposed timber is a weathering zone
        for (let c0 = c1; c0 <= s[3]; c0++) { let d = 0, m = 0, h = 0, t = 0, c = c0; while (c <= s[3] && d < .01) { d += dx[c]; m += X.w(c) * dx[c]; h += cF[c] / 24 * dx[c]; t += cT[c] / 24 * dx[c]; c++; } if (d < .0099 && c0 !== c1) break; const u = m / d / layers[q.i].m.rho * 100; bad = Math.max(bad, u); { const lim = 95 - .3 * clamp(t / d, 0, 30); if (t / d > 0 && h / d * 100 > lim) { q._d = 1; } } }
        q.mc.push(bad); q.max = Math.max(q.max, bad); if (q._d) { q.decay++; q._d = 0; } });
      if (day % 5 === 0) film.push({ day: day % 365, T: Array.from(cT, x => +(x / 24).toFixed(2)), f: Array.from(cF, x => +(x / 24).toFixed(4)), Ti: aTi / 24, Te: aTe / 24, pi: aRi / 24, pe: aRe / 24 });
      cT.fill(0); cF.fill(0); indo.T.push(aTi / 24); indo.RH.push(aRi / 24 * 100); out.T.push(aTe / 24); out.RH.push(aRe / 24 * 100); aTi = aRi = aTe = aRe = 0;
      if (onProgress && day % 60 === 0) onProgress(day / days);
    }
    }
    // stop once the yearly cycle repeats
    if (des.years === 'auto' && y >= 2) { const a = tot.slice(-365).reduce((s, x) => s + x, 0) / 365, b = tot.slice(-730, -365).reduce((s, x) => s + x, 0) / 365; if (Math.abs(a - b) < Math.max(.02, .005 * b)) break; }
  }
  let m1 = 0; for (let c = 0; c < n; c++) m1 += X.w(c) * dx[c];
  const balErr = X.bal.abs > 0 ? Math.abs(X.bal.in - (m1 - m0)) / X.bal.abs * 100 : 0;
  // steady monthly check
  const mT = monthly(W, W.T), mp = monthly(W, W.p), io = mT.map((t, m) => indoor(des.indoor, t, mp[m]));
  const gT = des.ext === 'ground' ? DIM.map((_, m) => ground((MON0[m] + 15) * 24)) : des.ext === 'void' ? mT.map((t, m) => t + .2 * (io[m][0] - t)) : mT;
  const clim = { T: gT, p: des.ext === 'ground' ? gT.map(t => .99 * psat(t)) : mp.map((p, m) => Math.min(p, psat(gT[m]))), Ti: io.map(x => x[0]), pi: io.map(x => x[1]), Tair: mT };
  const gl = glaser(des, clim);
  const lastY = a => a.slice(-365), avg = a => a.reduce((s, x) => s + x, 0) / a.length, drift = yr > 1 ? avg(lastY(tot)) - avg(tot.slice(-730, -365)) : null;
  return { start, years: yr, fails: X.fails(), balErr, n, pts: pts.map(({ s, a, b, ...p }) => p), wl, tot, film, cells: cells.map(c => ({ x: c.x, dx: c.dx, L: c.L })), span: X.G.span, len: X.G.len, vent, av, ins, wood: wood.map(({ _d, ...q }) => q), indo, out, ft: ft.n, drift, clim, gl, U: gl.U, U0: gl.U0, dU: gl.dU, fbr: gl.fbr, dUp: gl.dUp, fwp: gl.fwp, psi: gl.psi, driv: driv / yr, q: fluxQ / N, cls: layers.map(L => L.m.sens) };
}
// ---------- EN 15026 Annex B benchmark: 20 m slab at 20 C and 50 % meets 30 C and 95 % ----------
const BENCH = { w: { 7: [[.01, 52.4], [.02, 43.4], [.03, 42.9], [.04, 42.9], [.05, 42.9], [.06, 42.9], [.08, 42.9], [.1, 42.9]], 30: [[.01, 83.1], [.02, 53.3], [.03, 45.7], [.04, 43.6], [.05, 43], [.06, 42.9], [.08, 42.9], [.1, 42.9]], 365: [[.01, 119.7], [.02, 106.6], [.03, 90.8], [.04, 75.7], [.05, 64.9], [.06, 57.8], [.08, 50], [.1, 46.3]] }, T: { 7: [[.5, 26.64], [1, 23.84], [1.5, 21.91], [2, 20.82], [2.5, 20.3], [3, 20.09], [4, 20.01], [5, 20]], 30: [[.5, 28.35], [1, 26.75], [1.5, 25.29], [2, 24.01], [2.5, 22.93], [3, 22.07], [4, 20.92], [5, 20.35]], 365: [[.5, 29.54], [1, 29.06], [1.5, 28.58], [2, 28.11], [2.5, 27.64], [3, 27.19], [4, 26.3], [5, 25.47]] } };
function benchmark() {
  const w = f => 146 / Math.pow(1 + Math.pow(-8e-8 * 462 * 293.15 * 1000 * Math.log(clamp(f, 1e-6, .9999999)), 1.6), .375), s = x => .125e8 * Math.pow(Math.pow(146 / x, 1 / .375) - 1, .625), K = x => { const y = x - 73; return Math.exp(-39.2619 + .0704 * y - 1.7420e-4 * y * y - 2.7953e-6 * y ** 3 - 1.1566e-7 * y ** 4 + 2.5969e-9 * y ** 5); };
  const m = { rho: 2145.88, c: 850, k: 1.5, mu: 200, wf: 146, w80: 50, por: .146001, iso: w, Dl: x => { x = Math.min(x, 145.99); return Math.max(1e-30, -(s(x + .001) - s(x - .001)) / .002 * K(x)); }, lam: x => 1.5 + .0158 * x, del: f => { const q = 1 - w(f) / 146; return .01801528 / 8.314 / 293.15 * 26.1e-6 / 200 * q / (.503 * q * q + .497); } };
  const cells = [], faces = []; let x = 0, dx = .001; while (x < 20) { cells.push({ dx, x: x + dx / 2, L: 0 }); faces.push(null); x += dx; dx *= 1.04; } faces.push([]);
  const X = transient({ layers: [{ m, d: 20000 }], T0: 20, f0: .5, G: { cells, faces, span: [[0, x, 0, cells.length - 1]], len: x } });
  const B = { Te: 30, pe: .95 * psat(30), he: 1e6, be: 1, Ti: 20, pi: .5 * psat(20), hi: 8, bi: 2e-8, rain: 0, wet: 0, sol: 0, leak: 0 }, out = [];
  const at = (x, fn) => { let i = 0; while (cells[i + 1].x < x) i++; const a = cells[i].x, b = cells[i + 1].x; return fn(i) + (fn(i + 1) - fn(i)) * (x - a) / (b - a); };
  // permitted band as published: +-2.5 % on moisture content, +-1 % on temperature
  for (let d = 1; d <= 365; d++) { for (let h = 0; h < 24; h++) X.step(B, 3600, 0); if (BENCH.w[d]) { for (const [x, r] of BENCH.w[d]) { const v = at(x, X.w); out.push({ q: 'w', d, x, r, v, ok: Math.abs(v - r) <= .0251 * r }); } for (const [x, r] of BENCH.T[d]) { const v = at(x, i => X.T[i]); out.push({ q: 'T', d, x, r, v, ok: Math.abs(v - r) <= .0101 * r }); } } }
  return out;
}
return { benchmark, kcl, psat, tdew, makeWeather, planeSun, parseEPW, monthly, indoor, prep, grid, transient, steady, bracketZone, postZone, mesh2, solve2, glaser, assess, VTT, rhCrit, mouldStep, memSd, airR, DIM, MON0, RSI, clamp, D0 };
})();
if (typeof module !== 'undefined') module.exports = HX;
