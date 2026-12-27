// ---------- transient solver (EN 15026: coupled heat and moisture in one dimension) ----------
// Divides the layers into cells, finest at the layer faces. Membranes have no cells and sit on the faces between them.
// spans: for each layer its start and end (m), first and last cell (-1 for membranes).
function buildMesh(layers, refine = 1) {
  const cells = [],
    faces = [],
    spans = [];
  let membranes = [],
    x = 0;
  layers.forEach((L, layer) => {
    if (L.m.mem) {
      membranes.push(layer);
      spans.push([x, x, -1, -1]);
      return;
    }
    const d = L.d / 1000,
      firstCell = cells.length;
    const widths = L.m.air || d < 0.0025 ? [d] : cellWidths(d, refine);
    widths.forEach((dx, k) => {
      faces.push(k === 0 ? membranes : null);
      if (k === 0) membranes = [];
      cells.push({ dx, x: x + dx / 2, layer });
      x += dx;
    });
    spans.push([x - d, x, firstCell, cells.length - 1]);
  });
  faces.push(membranes);
  return { cells, faces, spans };
}
function cellWidths(d, refine) {
  const smallest = Math.min(d / 4, d > 0.03 ? 0.0025 : 0.0015) / refine,
    largest = Math.max(d / 7 / refine, smallest),
    half = [];
  let next = smallest,
    total = 0;
  while (total + next < d / 2) {
    half.push(next);
    total += next;
    next = Math.min(next * (1 + 0.7 / refine), largest);
  }
  const fit = d / 2 / total,
    widths = half.map(a => a * fit);
  return [...widths, ...[...widths].reverse()];
}

// Pore water freezes when its chemical potential equals that of ice, so at t < 0 only w(phiIce) stays liquid
const phiIce = t => Math.exp(0.00972 * t);
const vapourDensity = (p, t) => p / (RV * (t + 273.15)); // kg/m3

// Simulates layers [{ m, d }] step by step. Options: mesh, refine, T0 and f0 (start), sources (cells that take part in air
// or water exchange): { vented: [{ cell, rate m3/m2h }], leak, loft, wet }.
//
// Conditions B for a step, outside: Te, pe, he (W/m2K), be (kg/m2sPa), sde (coating), sol (W/m2), rain and wet (kg/m2s).
// Inside: Ti, pi, hi, bi, sdi (finish), leak (room air into the construction, m3/m2h). Cavity air: Tv, pv.
//
// Each step is implicit. It repeats a heat balance and a moisture balance until both settle, and is halved if they do not.
function transient({ layers, sources = {}, refine, mesh = buildMesh(layers, refine), T0 = 20, f0 = 0.8 }) {
  const { cells, faces } = mesh,
    n = cells.length,
    last = n - 1,
    { vented = [], leak = -1, loft = -1, wet = -1 } = sources,
    byLayer = layers.map(L => (L.m.mem ? null : moistureFunctions(L.m))),
    mat = cells.map(c => byLayer[c.layer]);
  const field = (size = n) => new Float64Array(size);
  const dx = Float64Array.from(cells, c => c.dx),
    T = field().fill(T0),
    f = field().fill(f0);
  // start of the step, and last iteration
  const To = field(),
    fo = field(),
    wo = field(),
    Tk = field(),
    fk = field();
  // properties of each cell: saturation pressure and its slope, water content and its slope, conductivity, vapour
  // permeability, liquid diffusivity
  const ps = field(),
    dps = field(),
    w = field(),
    dw = field(),
    lam = field(),
    del = field(),
    Dl = field();
  // conductances across the face before each cell: heat, vapour, liquid
  const heatG = field(n + 1),
    vapourG = field(n + 1),
    liquidG = field(n + 1);
  // tridiagonal system
  const a = field(),
    b = field(),
    c = field(),
    r = field();
  let he, hi, ge, gi; // surface conductances for heat and vapour, to the middle of the end cells
  let wetInflow, rainAbsorbed; // cladding leak taken in; whether the surface takes all the rain (1), or is saturated (0)
  let failedSteps = 0;
  const balance = { net: 0, exchanged: 0 };
  const RAIN_LINK = 0.02; // ties a rain-soaked surface to saturation

  function solve(x) {
    for (let i = 1; i < n; i++) {
      const m = a[i] / b[i - 1];
      b[i] -= m * c[i - 1];
      r[i] -= m * r[i - 1];
    }
    x[last] = r[last] / b[last];
    for (let i = n - 2; i >= 0; i--) x[i] = (r[i] - c[i] * x[i + 1]) / b[i];
  }
  function membraneResistance(face, fBefore, fAfter) {
    const list = faces[face];
    if (!list || !list.length) return 0;
    let s = 0;
    for (const layer of list) s += membraneSd(layers[layer].m.sd, clamp((fBefore + fAfter) / 2, 0, 1));
    return s / D0;
  }
  // room air leaking into the cold side of the insulation leaves behind the vapour it cannot hold
  const leakInflow = (B, p, t) => (B.leak / 3600) * Math.max(0, vapourDensity(B.pi, B.Ti) - vapourDensity(p, t));

  function updateProperties(B) {
    for (let i = 0; i < n; i++) {
      const m = mat[i],
        t = Tk[i];
      ps[i] = psat(t);
      dps[i] = ps[i] * (t >= 0 ? 4097.9 / (237.3 + t) ** 2 : 5807.8 / (265.5 + t) ** 2);
      w[i] = m.w(fk[i]);
      dw[i] = Math.max(m.dw(fk[i]), 1e-6);
      lam[i] = m.lam(w[i]);
      del[i] = m.del(fk[i]);
      const unfrozen = t < 0 ? Math.min(w[i], m.w(phiIce(t))) : w[i];
      Dl[i] = m.Dl ? Math.max(m.Dl(Math.min(unfrozen, m.wf), B.rain > 0), 1e-30) : 0;
    }
  }
  function liquidConductance(i) {
    const membranes = faces[i];
    if (!Dl[i - 1] || !Dl[i] || (membranes && membranes.length)) return 0;
    if (cells[i - 1].layer !== cells[i].layer)
      return 1 / (dx[i - 1] / 2 / (Dl[i - 1] * dw[i - 1]) + dx[i] / 2 / (Dl[i] * dw[i]));
    const l = Math.log(Dl[i] / Dl[i - 1]),
      D = Math.abs(l) < 1e-6 ? Dl[i] : (Dl[i] - Dl[i - 1]) / l,
      df = fk[i] - fk[i - 1],
      slope = Math.abs(df) < 1e-7 ? (dw[i] + dw[i - 1]) / 2 : Math.max(0, (w[i] - w[i - 1]) / df);
    return (D * slope * 2) / (dx[i] + dx[i - 1]);
  }
  function updateConductances(B) {
    for (let i = 1; i < n; i++) {
      heatG[i] = 1 / (dx[i - 1] / 2 / lam[i - 1] + dx[i] / 2 / lam[i]);
      vapourG[i] = 1 / (dx[i - 1] / 2 / del[i - 1] + dx[i] / 2 / del[i] + membraneResistance(i, fk[i - 1], fk[i]));
      liquidG[i] = liquidConductance(i);
    }
    he = 1 / (1 / B.he + dx[0] / 2 / lam[0]);
    hi = 1 / (1 / B.hi + dx[last] / 2 / lam[last]);
    const halfCell = i => dx[i] / 2 / (del[i] + (Dl[i] * dw[i]) / ps[i]);
    ge = 1 / (1 / B.be + halfCell(0) + (B.sde || 0) / D0 + membraneResistance(0, B.pe / psat(B.Te), fk[0]));
    gi = 1 / (1 / B.bi + halfCell(last) + (B.sdi || 0) / D0 + membraneResistance(n, fk[last], B.pi / psat(B.Ti)));
  }
  // extra heat capacity while pore water freezes or thaws
  function freezingCapacity(i, dt) {
    const m = mat[i];
    if (m.m.air || !(Tk[i] < 0 || To[i] < 0)) return 0;
    const ice = t => (t < 0 ? Math.max(0, w[i] - m.w(phiIce(t))) : 0),
      other = Math.abs(Tk[i] - To[i]) > 0.002 ? To[i] : Tk[i] + 0.01;
    return (HF * Math.max(0, (ice(other) - ice(Tk[i])) / (Tk[i] - other)) * dx[i]) / dt;
  }
  function solveHeat(B, dt) {
    for (let i = 0; i < n; i++) {
      const C = ((mat[i].C + CW * w[i]) * dx[i]) / dt,
        freezing = freezingCapacity(i, dt),
        p = fk[i] * ps[i];
      let d = C + freezing,
        q = C * To[i] + freezing * To[i],
        vapour = 0; // net vapour flow into the cell
      if (i > 0) vapour += vapourG[i] * (fk[i - 1] * ps[i - 1] - p);
      if (i < last) vapour += vapourG[i + 1] * (fk[i + 1] * ps[i + 1] - p);
      a[i] = i ? -heatG[i] : 0;
      c[i] = i < last ? -heatG[i + 1] : 0;
      d -= a[i] + c[i];
      // latent heat, linearised in temperature so that thin wet layers stay stable
      const before = i ? vapourG[i] : ge,
        after = i < last ? vapourG[i + 1] : gi,
        own = HV * fk[i] * dps[i] * (before + after);
      d += own;
      q += own * Tk[i];
      if (i) {
        const h = HV * before * fk[i - 1] * dps[i - 1];
        a[i] -= h;
        q -= h * Tk[i - 1];
      }
      if (i < last) {
        const h = HV * after * fk[i + 1] * dps[i + 1];
        c[i] -= h;
        q -= h * Tk[i + 1];
      }
      if (i === 0) {
        vapour += ge * (B.pe - p);
        d += he;
        q += he * B.Te + (he / B.he) * B.sol;
      }
      if (i === last) {
        vapour += gi * (B.pi - p);
        d += hi;
        q += hi * B.Ti;
      }
      for (const v of vented)
        if (v.cell === i) {
          const g = (v.rate / 3600) * RHOA * CPA;
          d += g;
          q += g * B.Tv;
        }
      if (leak === i && B.leak > 0) vapour += leakInflow(B, ps[i], Tk[i]);
      b[i] = d;
      r[i] = q + HV * vapour;
    }
    solve(T);
  }
  function solveMoisture(B, dt, iteration) {
    for (let i = 0; i < n; i++) {
      ps[i] = psat(T[i]);
      const C = (dw[i] * dx[i]) / dt;
      b[i] = C;
      r[i] = C * fk[i] - ((w[i] - wo[i]) * dx[i]) / dt;
    }
    for (let i = 0; i < n; i++) {
      a[i] = i ? -(vapourG[i] * ps[i - 1] + liquidG[i]) : 0;
      c[i] = i < last ? -(vapourG[i + 1] * ps[i + 1] + liquidG[i + 1]) : 0;
      if (i) b[i] += vapourG[i] * ps[i] + liquidG[i];
      if (i < last) b[i] += vapourG[i + 1] * ps[i] + liquidG[i + 1];
    }
    b[0] += ge * ps[0];
    r[0] += ge * B.pe;
    b[last] += gi * ps[last];
    r[last] += gi * B.pi;
    for (const { cell, rate } of vented) {
      const g = rate / 3600 / (RV * (T[cell] + 273.15));
      b[cell] += g * ps[cell];
      r[cell] += g * B.pv;
    }
    if (loft >= 0 && B.leak > 0) {
      b[loft] += (B.leak / 3600) * vapourDensity(ps[loft], T[loft]);
      r[loft] += (B.leak / 3600) * vapourDensity(B.pi, B.Ti);
    }
    if (leak >= 0 && B.leak > 0) r[leak] += leakInflow(B, ps[leak], T[leak]);
    // no more than free saturation, the rest drains
    if (wet >= 0 && B.wet > 0) r[wet] += wetInflow = B.wet * clamp((1 - fk[wet]) * 50, 0, 1);
    if (B.rain > 0) {
      if (iteration < 4 || rainAbsorbed < 0) rainAbsorbed = RAIN_LINK * (0.9995 - fk[0]) > B.rain ? 1 : 0;
      else if (rainAbsorbed && fk[0] > 1) rainAbsorbed = 0;
      if (rainAbsorbed) r[0] += B.rain;
      else {
        b[0] += RAIN_LINK;
        r[0] += RAIN_LINK * 0.9995;
      }
    }
    solve(f);
  }
  // keeps humidity within bounds and returns the largest change since the last iteration
  function largestChange() {
    let e = 0;
    for (let i = 0; i < n; i++) {
      f[i] = f[i] < 0.001 ? 0.001 : f[i] > 1.05 ? 1.05 : f[i];
      e = Math.max(e, Math.abs(f[i] - fk[i]) * 10, Math.abs(T[i] - Tk[i]));
      if (Number.isNaN(f[i])) return 1e9;
    }
    return e;
  }
  function iterate(B, dt) {
    const LIMIT = 14;
    for (let k = 0; k < LIMIT; k++) {
      Tk.set(T);
      fk.set(f);
      updateProperties(B);
      updateConductances(B);
      solveHeat(B, dt);
      solveMoisture(B, dt, k);
      const change = largestChange();
      if (change < 0.004) return true;
      if (k > 5)
        for (let i = 0; i < n; i++) {
          f[i] = 0.5 * (f[i] + fk[i]);
          T[i] = 0.5 * (T[i] + Tk[i]);
        }
      if (k === LIMIT - 1 && change < 0.05) return true;
    }
    return false;
  }
  function recordBalance(B, dt) {
    const p = i => f[i] * ps[i];
    let g = ge * (B.pe - p(0)) + gi * (B.pi - p(last)) + wetInflow;
    if (B.rain > 0) g += rainAbsorbed ? B.rain : RAIN_LINK * (0.9995 - f[0]);
    for (const { cell, rate } of vented) g += ((rate / 3600) * (B.pv - p(cell))) / (RV * (T[cell] + 273.15));
    if (loft >= 0 && B.leak > 0) g += (B.leak / 3600) * (vapourDensity(B.pi, B.Ti) - vapourDensity(p(loft), T[loft]));
    if (leak >= 0 && B.leak > 0) g += leakInflow(B, ps[leak], T[leak]);
    balance.net += g * dt;
    balance.exchanged += Math.abs(g) * dt;
  }
  function step(B, dt, halvings = 0) {
    To.set(T);
    fo.set(f);
    for (let i = 0; i < n; i++) wo[i] = mat[i].w(fo[i]);
    wetInflow = 0;
    rainAbsorbed = -1;
    const settled = iterate(B, dt);
    if (!settled && halvings < 4) {
      T.set(To);
      f.set(fo);
      step(B, dt / 2, halvings + 1);
      step(B, dt / 2, halvings + 1);
      return;
    }
    if (!settled) failedSteps++;
    recordBalance(B, dt);
  }
  return { mesh, mat, T, f, dx, n, step, water: i => mat[i].w(f[i]), balance, failedSteps: () => failedSteps };
}
