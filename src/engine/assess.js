// ---------- full assessment of a design ----------
// design, from engineInput() in the page code:
//   layers       outside to inside: { id, d mm, airChanges per hour, bridged, m material }
//   flow         side, up or down. tilt and azimuth in degrees. outside: ground, void or null for open air
//   climate      monthly station values, with altitude and temperature shift, or weather: an hourly year
//   indoor       room climate. loft: true if the ventilated layer is a loft
//   bridges      brackets and wind posts, see bridges.js. frameShare: timber share of layers marked bridged
//   years        number, or 'auto' to stop when the yearly cycle repeats. start: first month. startHumidity 0 to 1
//   airtightness q50, stackHeight m, leakPercent of driving rain, rainShare, windRainShare (with hourly wind direction)
//   rainUptake, coatingSd, absorptance (outer surface). finishSd, finishClass (room surface)
//   weakSpotFactor temperature factor of the coldest junction. refine, substeps: finer grid and time step

// Mean of the last 24 hours, for each hour of a year that repeats.
function dailyMean(a) {
  const out = new Float64Array(HOURS);
  let s = 0;
  for (let i = -24; i < HOURS; i++) {
    s += a[(i + HOURS) % HOURS];
    if (i < 0) continue;
    s -= a[(i - 24 + HOURS) % HOURS];
    out[i] = s / 24;
  }
  return out;
}
// Ground temperature by hour: a damped, delayed yearly wave.
function groundTemperature(airT) {
  const mean = sum(airT) / HOURS,
    months = monthlyMeans(airT),
    hottest = Math.max(...months),
    amplitude = (hottest - Math.min(...months)) / 2,
    peak = months.indexOf(hottest);
  return i => mean + 0.35 * amplitude * Math.cos((2 * Math.PI * (i / 730 - peak - 0.5 - 1.3)) / 12) + 1.5;
}
// Cells that exchange air or water: ventilated cavities, air leakage into the cold side of the main insulation or into
// the loft, and rain leakage behind the cladding.
function findSources(design, layers, vented, spans) {
  const firstCell = i => spans[i][2],
    isVented = L => L.m.air && L.airChanges > 0,
    sources = { vented: [], leak: -1, loft: -1, wet: -1 };
  layers.forEach((L, i) => {
    if (isVented(L)) sources.vented.push({ cell: firstCell(i), rate: (L.airChanges * L.d) / 1000 });
  });
  let main = -1; // insulation layer with the most resistance
  const R = i => layers[i].d / layers[i].m.k;
  layers.forEach((L, i) => {
    if (i > vented && L.m.ins && (main < 0 || R(i) > R(main))) main = i;
  });
  if (design.loft && vented >= 0) sources.loft = firstCell(vented);
  else if (main >= 0 && design.airtightness > 0) sources.leak = firstCell(main);
  if (design.leakPercent > 0) {
    const behind = vented >= 0 ? layers.findIndex((L, i) => i > vented && !L.m.mem) : main > 0 ? main : -1;
    if (behind >= 0) sources.wet = firstCell(behind);
  }
  return sources;
}
// Places where mould is assessed: each interface inside the outermost assessed layer, the room surface and a cold
// junction. Each has the more sensitive class of the materials it touches.
function assessedPositions(design, layers, outer, spans) {
  const solid = layers.map((L, i) => i).filter(i => !layers[i].m.mem),
    first = solid.indexOf(outer),
    roomLayer = solid[solid.length - 1],
    classOf = i => (i == null ? 3 : (layers[i].m.sens ?? 2)),
    foam = m => (m.ins && m.mu >= 30) || m.tight,
    list = [];
  const add = (kind, left, right) => list.push({ kind, left, right, max: 0, maxFinalYear: 0, M: [], T: [], RH: [] });
  if (first >= 0) add('interface', solid[first], solid[first + 1]);
  for (let j = Math.max(first + 1, 0); j < solid.length - 1; j++) add('interface', solid[j], solid[j + 1]);
  add('surface', roomLayer);
  if (design.weakSpotFactor > 0) add('junction', roomLayer);

  const states = list.map((p, index) => {
    const A = layers[p.left].m,
      B = p.right != null ? layers[p.right].m : null,
      state = { mould: { M: 0, dry: 0 }, sumT: 0, sumRH: 0 };
    if (p.kind !== 'interface') {
      p.mouldClass = Math.min(classOf(p.left), design.finishClass ?? 3);
      return state;
    }
    const behindCavity = index === 0 && first >= 0; // assessed on its inner side only
    if (behindCavity || A.air) p.mouldClass = classOf(p.right);
    else if (B.air) p.mouldClass = classOf(p.left);
    else p.mouldClass = Math.min(classOf(p.left), classOf(p.right));
    for (let i = p.left + 1; i < p.right; i++) p.mouldClass = Math.min(p.mouldClass, layers[i].m.sens ?? 3);
    // information only: bonded mineral contact, the back of the outermost skin where nothing organic is present, or
    // metal bonded to foam, which has no air space
    p.info = !!(
      B &&
      ((A.min && B.min) ||
        (p.left === 0 && A.sens >= 2 && B.sens >= 2 && p.mouldClass >= 2) ||
        (A.tight && B.ins && B.mu >= 30) ||
        (B.tight && A.ins && A.mu >= 30))
    );
    // humidity is read on the open side of a tight foam, otherwise on the more humid side
    if (behindCavity || (foam(A) && !foam(B))) state.side = 'right';
    else if (foam(B) && !foam(A)) state.side = 'left';
    state.leftCell = spans[p.left][3];
    state.rightCell = spans[p.right ?? p.left][2];
    return state;
  });
  return { list, states };
}
// Conditions at both surfaces for hour i of the year, see transient()
function boundaryConditions(design, weather) {
  const wall = design.tilt > 60,
    sun = design.outside ? null : planeSun(weather, design.tilt, design.azimuth),
    airT = dailyMean(weather.T),
    airP = dailyMean(weather.p),
    ground = groundTemperature(weather.T);
  const windShare = i => Math.max(0, Math.cos(((weather.dir[i] - (180 + design.azimuth)) * Math.PI) / 180));
  // rain that reaches the surface, kg/m2h
  function rainOnSurface(i) {
    const rain = weather.rain[i];
    if (!wall) return rain;
    return 0.2 * rain * weather.v[i] * (weather.dir ? windShare(i) * design.windRainShare : design.rainShare || 0);
  }
  function openAir(B, i) {
    const wind = Math.max(weather.v[i] * 0.6, 0.5),
      hc = 4 + 4 * wind,
      raining = weather.rain[i] > 0,
      cloud = raining ? 0.1 : 0.6;
    B.Te = weather.T[i];
    B.pe = weather.p[i];
    B.he = hc + 5;
    B.be = 7e-9 * hc;
    B.sde = design.coatingSd || 0;
    B.sol = design.absorptance * sun[i] - 0.9 * 5 * (wall ? 0.5 : 1) * 11 * cloud;
    if (raining && B.Te > -0.5) {
      const g = rainOnSurface(i);
      B.rain = (((wall ? 0.7 : 1) * g) / 3600) * (design.rainUptake ?? 1);
      B.wet = ((design.leakPercent / 100) * g) / 3600;
    }
  }
  const outsideModels = {
    ground(B, i) {
      B.Te = ground(i);
      B.pe = 0.99 * psat(B.Te);
      B.he = 50;
      B.be = 1e-7;
    },
    void(B, i) {
      B.Te = airT[i] + 0.2 * (B.Ti - airT[i]);
      B.pe = Math.min(airP[i] + 60, 0.97 * psat(B.Te));
      B.he = 6;
      B.be = 2e-8;
    },
  };
  const outside = outsideModels[design.outside] || openAir;
  return {
    airT,
    ground,
    at(i) {
      const [Ti, pi] = indoor(design.indoor, airT[i], airP[i]);
      const B = { Ti, pi, hi: 1 / RSI[design.flow], bi: 2.5e-8, sdi: design.finishSd || 0 };
      Object.assign(B, { sde: 0, rain: 0, wet: 0, sol: 0, Tv: weather.T[i], pv: weather.p[i] });
      outside(B, i);
      const buoyancy = (((1.3 * 9.81 * (design.stackHeight || 5)) / 2) * (Ti - airT[i])) / (Ti + 273.15); // Pa
      B.leak = buoyancy > 0 ? leakageCoefficient(design.airtightness) * buoyancy : 0;
      return B;
    },
  };
}
// Twelve monthly values for the dew-point method
function monthlyClimate(design, weather, ground) {
  const T = monthlyMeans(weather.T),
    p = monthlyMeans(weather.p),
    room = T.map((t, m) => indoor(design.indoor, t, p[m])),
    Ti = room.map(x => x[0]),
    pi = room.map(x => x[1]);
  if (design.outside === 'ground') {
    const Tg = DIM.map((_, m) => ground((MON0[m] + 15) * 24));
    return { T: Tg, p: Tg.map(t => 0.99 * psat(t)), Ti, pi };
  }
  const To = design.outside === 'void' ? T.map((t, m) => t + 0.2 * (Ti[m] - t)) : T;
  return { T: To, p: p.map((x, m) => Math.min(x, psat(To[m]))), Ti, pi };
}
// Moisture of one timber layer from daily mean cell values: the wettest 10 mm strip, % by mass, and whether any strip is
// above the decay-risk humidity curve.
function timberDay(layer, span, sim, dayT, dayF) {
  const [, , firstCell, lastCell] = span,
    { cells } = sim.mesh,
    { dx } = sim;
  let start = firstCell,
    wettest = 0,
    decay = false;
  if (layer.outermost) while (cells[start].x < 0.01 && start < lastCell) start++; // weathering zone of exposed timber
  for (let c0 = start; c0 <= lastCell; c0++) {
    let d = 0,
      water = 0,
      f = 0,
      t = 0;
    for (let c = c0; c <= lastCell && d < 0.01; c++) {
      d += dx[c];
      water += sim.water(c) * dx[c];
      f += (dayF[c] / 24) * dx[c];
      t += (dayT[c] / 24) * dx[c];
    }
    if (d < 0.0099 && c0 !== start) break;
    wettest = Math.max(wettest, (water / d / layer.density) * 100);
    if (t / d > 0 && (f / d) * 100 > 95 - 0.3 * clamp(t / d, 0, 30)) decay = true;
  }
  return { wettest, decay };
}
// Counts freezes in the outer masonry while the cell 5 mm in is more than 85 % saturated
function frostCounter(design, layers, sim) {
  const outer = layers[0],
    { cells } = sim.mesh;
  if (design.outside || !outer.m.min || outer.d < 6 || outer.m.cat === ROOFING)
    return { check() {}, reset() {}, count: 0 };
  let c = 0,
    frozen = false;
  while (cells[c + 1] && cells[c].x < 0.005 && cells[c + 1].layer === 0) c++;
  return {
    count: 0,
    reset() {
      this.count = 0;
    },
    check() {
      if (!frozen && sim.T[c] < -1 && sim.water(c) / sim.mat[c].wf > 0.85) {
        frozen = true;
        this.count++;
      } else if (sim.T[c] > 0.5) frozen = false;
    },
  };
}
const ROOFING = 'Roofing and cladding'; // material group that is not checked for frost

function assess(design, onProgress) {
  const weather = design.weather || makeWeather(design.climate, { altitude: design.altitude, shift: design.shift }),
    { layers, vented } = resolveAirLayers(design),
    mesh = buildMesh(layers, design.refine),
    maxYears = design.years === 'auto' ? 10 : design.years,
    startMonth = design.start ?? 9,
    sources = findSources(design, layers, vented, mesh.spans),
    sim = transient({ layers, sources, mesh, f0: design.startHumidity ?? 0.8 }),
    { n, dx, T, f } = sim,
    boundary = boundaryConditions(design, weather);
  const outerAssessed = design.loft ? layers.findIndex(L => L.m.air && L.airChanges > 0) : vented,
    { list: positions, states } = assessedPositions(design, layers, outerAssessed, mesh.spans),
    frost = frostCounter(design, layers, sim);
  const timber = layers
    .map((L, layer) => ({ layer, moisture: [], decayDays: 0, max: 0 }))
    .filter(q => layers[q.layer].m.wood && q.layer > vented);
  // daily series
  const layerWater = layers.map(() => []),
    totalWater = [],
    film = [], // every fifth day of the final year: the whole section, for the drawing
    room = { T: [], RH: [] },
    outdoor = { T: [], RH: [] };
  // sums over the current day
  const dayT = new Float64Array(n),
    dayF = new Float64Array(n),
    dayAir = { Ti: 0, pi: 0, Te: 0, pe: 0 };
  const waterIn = (from, to) => {
    let m = 0;
    for (let c = from; c <= to; c++) m += sim.water(c) * dx[c];
    return m;
  };
  const e = n - 1; // room-side cell

  function roomSurface(B) {
    const q = (B.Ti - T[e]) / (1 / B.hi + dx[e] / 2 / sim.mat[e].lam(sim.water(e))),
      t = B.Ti - q / B.hi,
      g = (B.pi - f[e] * psat(T[e])) / (1 / B.bi + B.sdi / D0 + dx[e] / 2 / sim.mat[e].del(f[e]));
    return [t, clamp((B.pi - g / B.bi) / psat(t), 0, 1)];
  }
  // face temperature between the two half cells, then humidity on each side of the face
  function atInterface({ leftCell: l, rightCell: r, side }) {
    const Rl = dx[l] / sim.mat[l].lam(sim.water(l)),
      Rr = dx[r] / sim.mat[r].lam(sim.water(r)),
      t = T[r] + ((T[l] - T[r]) * Rr) / (Rl + Rr),
      left = (f[l] * psat(T[l])) / psat(t),
      right = (f[r] * psat(T[r])) / psat(t);
    return [t, side === 'left' ? left : side === 'right' ? right : Math.max(left, right)];
  }
  function atJunction(B, i) {
    const between = (outer, factor) => outer + factor * (B.Ti - outer);
    let t = between(boundary.airT[i], design.weakSpotFactor);
    if (design.outside === 'ground') t = Math.max(t, between(B.Te, design.weakSpotFactor));
    return [t, B.pi / psat(t)];
  }
  function assessHour(B, i) {
    const surface = roomSurface(B);
    positions.forEach((p, j) => {
      const s = states[j],
        [t, humidity] = p.kind === 'interface' ? atInterface(s) : p.kind === 'surface' ? surface : atJunction(B, i),
        rh = clamp(humidity, 0, 1);
      mouldStep(s.mould, t, rh * 100, VTT[p.mouldClass]);
      s.sumT += t;
      s.sumRH += rh;
      p.max = Math.max(p.max, s.mould.M);
      p.maxFinalYear = Math.max(p.maxFinalYear, s.mould.M);
    });
    frost.check();
    for (let c = 0; c < n; c++) {
      dayT[c] += T[c];
      dayF[c] += f[c];
    }
    dayAir.Ti += B.Ti;
    dayAir.pi += B.pi / psat(B.Ti);
    dayAir.Te += B.Te;
    dayAir.pe += B.pe / psat(B.Te);
  }
  function closeDay(day) {
    let total = 0;
    layers.forEach((L, l) => {
      const [, , from, to] = mesh.spans[l];
      if (from < 0) return layerWater[l].push(0);
      let d = 0;
      for (let c = from; c <= to; c++) d += dx[c];
      const m = waterIn(from, to);
      layerWater[l].push(m / d);
      if (l > vented) total += m;
    });
    totalWater.push(total);
    positions.forEach((p, j) => {
      const s = states[j];
      p.T.push(s.sumT / 24);
      p.RH.push((s.sumRH / 24) * 100);
      p.M.push(s.mould.M);
      s.sumT = s.sumRH = 0;
    });
    timber.forEach(q => {
      const layer = { density: layers[q.layer].m.rho, outermost: q.layer === 0 },
        { wettest, decay } = timberDay(layer, mesh.spans[q.layer], sim, dayT, dayF);
      q.moisture.push(wettest);
      q.max = Math.max(q.max, wettest);
      if (decay) q.decayDays++;
    });
    const air = Object.fromEntries(Object.entries(dayAir).map(([k, v]) => [k, v / 24]));
    if (day % 5 === 0) {
      const mean = (a, digits) => Array.from(a, x => +(x / 24).toFixed(digits));
      film.push({ day: day % 365, T: mean(dayT, 2), f: mean(dayF, 4), ...air });
    }
    room.T.push(air.Ti);
    room.RH.push(air.pi * 100);
    outdoor.T.push(air.Te);
    outdoor.RH.push(air.pe * 100);
    dayT.fill(0);
    dayF.fill(0);
    for (const k in dayAir) dayAir[k] = 0;
  }
  // figures for the final year start afresh each year, because any year may turn out to be the last
  function startYear() {
    film.length = 0;
    frost.reset();
    positions.forEach(p => (p.maxFinalYear = 0));
    timber.forEach(q => (q.max = q.decayDays = 0));
  }
  const yearMean = back => {
    const end = totalWater.length - 365 * back;
    return sum(totalWater.slice(end - 365, end)) / 365;
  };
  const cycleRepeats = () => Math.abs(yearMean(0) - yearMean(1)) < Math.max(0.02, 0.005 * yearMean(1));

  const waterAtStart = waterIn(0, e),
    substeps = design.substeps || 1;
  let years = 0;
  while (years < maxYears) {
    startYear();
    for (let k = 0; k < HOURS; k++) {
      const i = (MON0[startMonth] * 24 + k) % HOURS,
        B = boundary.at(i);
      for (let z = 0; z < substeps; z++) sim.step(B, 3600 / substeps);
      assessHour(B, i);
      if (k % 24 !== 23) continue;
      const day = years * 365 + (k - 23) / 24;
      closeDay(day);
      if (onProgress && day % 60 === 0) onProgress(day / (maxYears * 365));
    }
    years++;
    if (design.years === 'auto' && years >= 3 && cycleRepeats()) break;
  }

  const wall = steady(design),
    { balance } = sim,
    waterGained = waterIn(0, e) - waterAtStart;
  return {
    startMonth,
    years,
    positions,
    layerWater,
    totalWater,
    film,
    cells: mesh.cells,
    spans: mesh.spans,
    vented,
    timber,
    room,
    outdoor,
    frostCycles: frost.count,
    drift: years > 1 ? yearMean(0) - yearMean(1) : null, // change of mean water content over the last year, kg/m2
    failedSteps: sim.failedSteps(),
    balanceError: balance.exchanged > 0 ? (Math.abs(balance.net - waterGained) / balance.exchanged) * 100 : 0, // %
    U: wall.U,
    unbridgedU: wall.unbridgedU,
    plainFactor: wall.factor,
    bridges: wall.bridges,
    monthly: monthlyCondensation(wall, monthlyClimate(design, weather, boundary.ground)),
  };
}
