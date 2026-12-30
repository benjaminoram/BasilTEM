// ---------- transient solver (EN 15026: coupled heat and moisture, in one or two dimensions) ----------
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

// Simulates layers [{ m, d }] step by step. Options: mesh, refine, T0 and f0 (start), startOf(layer): { T, f } where a layer
// starts otherwise, or null, sources (rows that take part in air
// or water exchange): { vented: [{ row, rate m3/m2h }], leak, loft, wet }.
//
// Without a section the calculation is one-dimensional: one column of cells, one for each row of the mesh. A section adds
// columns side by side, for a stud that crosses some of the layers: { widths (m), stud: its material, isStud(column, layer) }.
// Cells are numbered along each row, and no heat or moisture passes the two sides of the section.
//
// Conditions B for a step, outside: Te, pe, he (W/m2K), be (kg/m2sPa), sde (coating), sol (W/m2), rain and wet (kg/m2s).
// Inside: Ti, pi, hi, bi, sdi (finish), leak (room air into the construction, m3/m2h). Cavity air: Tv, pv.
//
// Each step is implicit. It repeats a heat balance and a moisture balance until both settle, and is halved if they do not.
function transient({
  layers,
  sources = {},
  refine,
  mesh = buildMesh(layers, refine),
  T0 = 20,
  f0 = 0.8,
  section,
  startOf,
}) {
  const { cells: meshRows, faces } = mesh,
    widths = section ? section.widths : [1], // of each column, m
    columns = widths.length,
    rows = meshRows.length,
    n = rows * columns,
    top = n - columns, // first cell of the room-side row
    { vented = [], leak = -1, loft = -1, wet = -1 } = sources,
    byLayer = layers.map(L => (L.m.mem ? null : moistureFunctions(L.m))),
    studFunctions = section && moistureFunctions(section.stud);
  const field = (size = n) => new Float64Array(size);
  const dx = Float64Array.from(meshRows, c => c.dx),
    height = field(), // of each cell, outside to room
    width = field(), // of each cell, along the wall
    part = new Int32Array(n), // layer of each cell, or -1 for a stud
    mat = [],
    T = field().fill(T0),
    f = field().fill(f0);
  for (let i = 0; i < n; i++) {
    const column = i % columns,
      { layer } = meshRows[(i - column) / columns],
      isStud = !!section && section.isStud(column, layer);
    height[i] = dx[(i - column) / columns];
    width[i] = widths[column];
    part[i] = isStud ? -1 : layer;
    mat.push(isStud ? studFunctions : byLayer[layer]);
    const own = startOf?.(layer);
    if (own) [T[i], f[i]] = [own.T, own.f];
  }
  // room air leaks through the insulation, not through a stud
  const cellsInRow = row => (row < 0 ? [] : widths.map((_, column) => row * columns + column)),
    leakCells = cellsInRow(leak).filter(i => part[i] >= 0),
    loftCells = cellsInRow(loft),
    wetCells = cellsInRow(wet),
    ventedCells = vented.flatMap(({ row, rate }) => cellsInRow(row).map(cell => ({ cell, rate: rate * width[cell] })));
  // start of the step, and last iteration
  const To = field(),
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
  // conductances between a cell and the one before it: heat, vapour, liquid. Across a row face and along the row
  const heatG = field(),
    vapourG = field(),
    liquidG = field(),
    heatS = field(),
    vapourS = field(),
    liquidS = field();
  // equations: diagonal, right-hand side, and the cells before and after across the rows and along the row
  const b = field(),
    r = field(),
    before = field(),
    after = field(),
    left = field(),
    right = field();
  const solve = columns === 1 ? solveChain : solveBand,
    span = 2 * columns + 1,
    factorsFor = limit => (columns === 1 ? null : { ready: false, limit, A: field(n * span) }),
    heatFactors = factorsFor(1e-4), // K
    moistureFactors = factorsFor(1e-7),
    q = field();
  // surface conductances for heat and vapour, to the middle of the end cells of each column
  const he = field(columns),
    hi = field(columns),
    ge = field(columns),
    gi = field(columns);
  const wetInflow = field(columns), // cladding leak taken in
    rainAbsorbed = new Int8Array(columns); // whether the surface takes all the rain (1), or is saturated (0)
  let failedSteps = 0;
  const balance = { net: 0, exchanged: 0 };
  const RAIN_LINK = 0.02; // ties a rain-soaked surface to saturation

  function solveChain(x) {
    for (let i = 1; i < n; i++) {
      const m = before[i] / b[i - 1];
      b[i] -= m * after[i - 1];
      r[i] -= m * r[i - 1];
    }
    x[n - 1] = r[n - 1] / b[n - 1];
    for (let i = n - 2; i >= 0; i--) x[i] = (r[i] - after[i] * x[i + 1]) / b[i];
  }
  // The equations of a section, by elimination within the band. That is most of the work, so the factors of an earlier
  // iteration are used again for as long as they correct the last values quickly. factors: { ready, limit, A }, where
  // A[i * span + columns + k] links cell i with cell i + k and limit is the largest correction to leave out.
  function solveBand(x, factors) {
    if (factors.ready) {
      let last = Infinity;
      for (let pass = 0; pass < 5; pass++) {
        const largest = correct(x, factors.A);
        if (largest < factors.limit) return;
        if (!(largest < last * 0.2)) break;
        last = largest;
      }
    }
    factorise(factors.A);
    factors.ready = true;
    q.set(r);
    substitute(factors.A);
    x.set(q);
  }
  function factorise(A) {
    const size = columns,
      step = span - 1; // from the equation of one cell to the next, for the same cell
    A.fill(0);
    for (let i = 0; i < n; i++) {
      const at = i * span + size;
      A[at] = b[i];
      A[at - 1] = left[i];
      A[at + 1] = right[i];
      A[at - size] = before[i];
      A[at + size] = after[i];
    }
    for (let i = 0; i < n; i++) {
      const at = i * span + size,
        end = Math.min(size, n - 1 - i),
        pivot = 1 / A[at];
      for (let k = 1; k <= end; k++) {
        const row = at + k * step,
          m = A[row] * pivot;
        A[row] = m;
        if (m !== 0) for (let j = 1; j <= size; j++) A[row + j] -= m * A[at + j];
      }
    }
  }
  function substitute(A) {
    const y = q,
      size = columns;
    for (let i = 1; i < n; i++) {
      const at = i * span + size;
      let s = y[i];
      for (let k = Math.min(size, i); k > 0; k--) s -= A[at - k] * y[i - k];
      y[i] = s;
    }
    for (let i = n - 1; i >= 0; i--) {
      const at = i * span + size,
        end = Math.min(size, n - 1 - i);
      let s = y[i];
      for (let k = 1; k <= end; k++) s -= A[at + k] * y[i + k];
      y[i] = s / A[at];
    }
  }
  // Adds to x the correction that the factors give for what x leaves over. Returns the largest one.
  function correct(x, A) {
    for (let i = 0; i < n; i++) {
      let s = r[i] - b[i] * x[i];
      if (i > 0) s -= left[i] * x[i - 1];
      if (i < n - 1) s -= right[i] * x[i + 1];
      if (i >= columns) s -= before[i] * x[i - columns];
      if (i < top) s -= after[i] * x[i + columns];
      q[i] = s;
    }
    substitute(A);
    let largest = 0;
    for (let i = 0; i < n; i++) {
      x[i] += q[i];
      largest = Math.max(largest, Math.abs(q[i]));
    }
    return largest;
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
  // between neighbours p and i of thickness dp and di
  function liquidConductance(p, i, dp, di) {
    if (!Dl[p] || !Dl[i]) return 0;
    if (part[p] !== part[i]) return 1 / (dp / 2 / (Dl[p] * dw[p]) + di / 2 / (Dl[i] * dw[i]));
    const l = Math.log(Dl[i] / Dl[p]),
      D = Math.abs(l) < 1e-6 ? Dl[i] : (Dl[i] - Dl[p]) / l,
      df = fk[i] - fk[p],
      slope = Math.abs(df) < 1e-7 ? (dw[i] + dw[p]) / 2 : Math.max(0, (w[i] - w[p]) / df);
    return (D * slope * 2) / (di + dp);
  }
  function updateConductances(B) {
    for (let i = columns; i < n; i++) {
      const p = i - columns,
        face = columns === 1 ? i : (i / columns) | 0,
        membranes = faces[face],
        area = width[i];
      heatG[i] = area / (height[p] / 2 / lam[p] + height[i] / 2 / lam[i]);
      vapourG[i] = area / (height[p] / 2 / del[p] + height[i] / 2 / del[i] + membraneResistance(face, fk[p], fk[i]));
      liquidG[i] = membranes && membranes.length ? 0 : area * liquidConductance(p, i, height[p], height[i]);
    }
    if (columns > 1)
      for (let i = 1; i < n; i++) {
        if (i % columns === 0) continue;
        const p = i - 1,
          area = height[i];
        heatS[i] = area / (width[p] / 2 / lam[p] + width[i] / 2 / lam[i]);
        vapourS[i] = area / (width[p] / 2 / del[p] + width[i] / 2 / del[i]);
        liquidS[i] = area * liquidConductance(p, i, width[p], width[i]);
      }
    const halfCell = i => height[i] / 2 / (del[i] + (Dl[i] * dw[i]) / ps[i]);
    for (let j = 0; j < columns; j++) {
      const e = top + j,
        area = width[j];
      he[j] = area / (1 / B.he + height[j] / 2 / lam[j]);
      hi[j] = area / (1 / B.hi + height[e] / 2 / lam[e]);
      ge[j] = area / (1 / B.be + halfCell(j) + (B.sde || 0) / D0 + membraneResistance(0, B.pe / psat(B.Te), fk[j]));
      gi[j] = area / (1 / B.bi + halfCell(e) + (B.sdi || 0) / D0 + membraneResistance(rows, fk[e], B.pi / psat(B.Ti)));
    }
  }
  // extra heat capacity while pore water freezes or thaws
  function freezingCapacity(i, dt) {
    const m = mat[i];
    if (m.m.air || !(Tk[i] < 0 || To[i] < 0)) return 0;
    const ice = t => (t < 0 ? Math.max(0, w[i] - m.w(phiIce(t))) : 0),
      other = Math.abs(Tk[i] - To[i]) > 0.002 ? To[i] : Tk[i] + 0.01;
    return (HF * Math.max(0, (ice(other) - ice(Tk[i])) / (Tk[i] - other)) * height[i] * width[i]) / dt;
  }
  // Heat and latent heat between neighbours p and i, linearised in temperature so that thin wet layers stay stable.
  // toBefore and toAfter hold the links of i with p, and of p with i.
  function linkHeat(p, i, heat, vapour, toBefore, toAfter) {
    const latentP = HV * vapour * fk[p] * dps[p],
      latentI = HV * vapour * fk[i] * dps[i],
      source = HV * vapour * (fk[p] * ps[p] - fk[i] * ps[i]) - latentP * Tk[p] + latentI * Tk[i];
    toBefore[i] = -heat - latentP;
    toAfter[p] = -heat - latentI;
    b[p] += heat + latentP;
    b[i] += heat + latentI;
    r[p] -= source;
    r[i] += source;
  }
  function solveHeat(B, dt) {
    for (let i = 0; i < n; i++) {
      const C = ((mat[i].C + CW * w[i]) * height[i] * width[i]) / dt + freezingCapacity(i, dt);
      b[i] = C;
      r[i] = C * To[i];
    }
    for (let i = columns; i < n; i++) linkHeat(i - columns, i, heatG[i], vapourG[i], before, after);
    if (columns > 1)
      for (let i = 1; i < n; i++) {
        if (i % columns) linkHeat(i - 1, i, heatS[i], vapourS[i], left, right);
        else left[i] = right[i - 1] = 0;
      }
    for (let j = 0; j < columns; j++) {
      const e = top + j,
        latentOut = HV * ge[j] * fk[j] * dps[j],
        latentIn = HV * gi[j] * fk[e] * dps[e];
      b[j] += he[j] + latentOut;
      r[j] += he[j] * (B.Te + B.sol / B.he) + latentOut * Tk[j] + HV * ge[j] * (B.pe - fk[j] * ps[j]);
      b[e] += hi[j] + latentIn;
      r[e] += hi[j] * B.Ti + latentIn * Tk[e] + HV * gi[j] * (B.pi - fk[e] * ps[e]);
    }
    for (const { cell, rate } of ventedCells) {
      const g = (rate / 3600) * RHOA * CPA;
      b[cell] += g;
      r[cell] += g * B.Tv;
    }
    if (B.leak > 0) for (const i of leakCells) r[i] += HV * width[i] * leakInflow(B, ps[i], Tk[i]);
    solve(T, heatFactors);
  }
  function linkMoisture(p, i, vapour, liquid, toBefore, toAfter) {
    const fromP = vapour * ps[p] + liquid,
      fromI = vapour * ps[i] + liquid;
    toBefore[i] = -fromP;
    toAfter[p] = -fromI;
    b[p] += fromP;
    b[i] += fromI;
  }
  function solveMoisture(B, dt, iteration) {
    for (let i = 0; i < n; i++) {
      ps[i] = psat(T[i]);
      const size = (height[i] * width[i]) / dt,
        C = dw[i] * size;
      b[i] = C;
      r[i] = C * fk[i] - (w[i] - wo[i]) * size;
    }
    for (let i = columns; i < n; i++) linkMoisture(i - columns, i, vapourG[i], liquidG[i], before, after);
    if (columns > 1)
      for (let i = 1; i < n; i++) if (i % columns) linkMoisture(i - 1, i, vapourS[i], liquidS[i], left, right);
    for (let j = 0; j < columns; j++) {
      const e = top + j;
      b[j] += ge[j] * ps[j];
      r[j] += ge[j] * B.pe;
      b[e] += gi[j] * ps[e];
      r[e] += gi[j] * B.pi;
    }
    for (const { cell, rate } of ventedCells) {
      const g = rate / 3600 / (RV * (T[cell] + 273.15));
      b[cell] += g * ps[cell];
      r[cell] += g * B.pv;
    }
    if (B.leak > 0) {
      for (const i of loftCells) {
        b[i] += ((width[i] * B.leak) / 3600) * vapourDensity(ps[i], T[i]);
        r[i] += ((width[i] * B.leak) / 3600) * vapourDensity(B.pi, B.Ti);
      }
      for (const i of leakCells) r[i] += width[i] * leakInflow(B, ps[i], T[i]);
    }
    // no more than free saturation, the rest drains
    if (B.wet > 0)
      wetCells.forEach((i, j) => (r[i] += wetInflow[j] = width[i] * B.wet * clamp((1 - fk[i]) * 50, 0, 1)));
    if (B.rain > 0)
      for (let j = 0; j < columns; j++) {
        if (iteration < 4 || rainAbsorbed[j] < 0) rainAbsorbed[j] = RAIN_LINK * (0.9995 - fk[j]) > B.rain ? 1 : 0;
        else if (rainAbsorbed[j] && fk[j] > 1) rainAbsorbed[j] = 0;
        if (rainAbsorbed[j]) r[j] += width[j] * B.rain;
        else {
          b[j] += width[j] * RAIN_LINK;
          r[j] += width[j] * RAIN_LINK * 0.9995;
        }
      }
    solve(f, moistureFactors);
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
    let g = 0;
    for (let j = 0; j < columns; j++) {
      g += ge[j] * (B.pe - p(j)) + gi[j] * (B.pi - p(top + j)) + wetInflow[j];
      if (B.rain > 0) g += width[j] * (rainAbsorbed[j] ? B.rain : RAIN_LINK * (0.9995 - f[j]));
    }
    for (const { cell, rate } of ventedCells) g += ((rate / 3600) * (B.pv - p(cell))) / (RV * (T[cell] + 273.15));
    if (B.leak > 0) {
      for (const i of loftCells)
        g += ((width[i] * B.leak) / 3600) * (vapourDensity(B.pi, B.Ti) - vapourDensity(p(i), T[i]));
      for (const i of leakCells) g += width[i] * leakInflow(B, ps[i], T[i]);
    }
    balance.net += g * dt;
    balance.exchanged += Math.abs(g) * dt;
  }
  function step(B, dt, halvings = 0) {
    To.set(T);
    const fo = f.slice();
    for (let i = 0; i < n; i++) wo[i] = mat[i].w(fo[i]);
    wetInflow.fill(0);
    rainAbsorbed.fill(-1);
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
  const water = i => mat[i].w(f[i]);
  // water in the whole model, kg/m2, or kg for each metre of stud in a section
  function totalWater() {
    let s = 0;
    for (let i = 0; i < n; i++) s += water(i) * height[i] * width[i];
    return s;
  }
  // temperature and humidity of the room surface of a column
  function roomSurface(B, column = 0) {
    const e = top + column,
      q = (B.Ti - T[e]) / (1 / B.hi + height[e] / 2 / mat[e].lam(water(e))),
      t = B.Ti - q / B.hi,
      g = (B.pi - f[e] * psat(T[e])) / (1 / B.bi + B.sdi / D0 + height[e] / 2 / mat[e].del(f[e]));
    return [t, clamp((B.pi - g / B.bi) / psat(t), 0, 1)];
  }
  // Temperature and humidity on the face between two neighbouring cells of thickness da and dc. side: the cell whose air
  // counts (left or right), otherwise the more humid one.
  function atFace(a, c, side, da = height[a], dc = height[c]) {
    const Ra = da / mat[a].lam(water(a)),
      Rc = dc / mat[c].lam(water(c)),
      t = T[c] + ((T[a] - T[c]) * Rc) / (Ra + Rc),
      fromA = (f[a] * psat(T[a])) / psat(t),
      fromC = (f[c] * psat(T[c])) / psat(t);
    return [t, side === 'left' ? fromA : side === 'right' ? fromC : Math.max(fromA, fromC)];
  }
  // Heat (W) and water (kg/s) that cross the outer face of a row towards the room, in the last step
  function flowInto(row) {
    let heat = 0,
      water = 0;
    for (let i = row * columns; i < (row + 1) * columns; i++) {
      const p = i - columns,
        vapour = vapourG[i] * (f[p] * ps[p] - f[i] * ps[i]);
      heat += heatG[i] * (T[p] - T[i]) + HV * vapour;
      water += vapour + liquidG[i] * (f[p] - f[i]);
    }
    return { heat, water };
  }
  return {
    ...{ mesh, mat, T, f, dx, n, columns, step, water, totalWater, roomSurface, atFace, flowInto, balance },
    failedSteps: () => failedSteps,
  };
}
