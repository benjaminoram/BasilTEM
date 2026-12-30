// ---------- full assessment of a design ----------
// design, from engineInput() in the page code:
//   layers       outside to inside: { id, d mm, airChanges per hour, bridged, m material }
//   flow         side, up or down. tilt and azimuth in degrees. outside: ground, void or null for open air
//   climate      monthly station values, with altitude and temperature shift, or weather: an hourly year
//   ground       what is known of the ground beyond the layers of soil, see ground.js, or null
//   indoor       room climate. loft: true if the ventilated layer is a loft
//   bridges      brackets, wind posts and chimney stacks, see bridges.js. studs: what crosses the layers marked bridged, see studs.js, or
//                null. frameShare: timber share of those layers
//   years        number, or 'auto' to stop when the yearly cycle repeats and no insulation is still gaining water, after 3 to 10 years. start: first month. startHumidity 0 to 1
//   airtightness q50 (a membrane layer with sealed: 1 on the room side of the main insulation lowers it, see airtightnessOf()), stackHeight m, leakPercent of driving rain, rainShare, windRainShare (with hourly wind direction)
//   rainUptake, coatingSd, absorptance (outer surface). finishSd, finishClass (room surface)
//   weakSpotFactor temperature factor of the coldest junction. chimneyFactor: of the surface beside a chimney stack, 0 if
//                there is none. refine, substeps: finer grid and time step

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
// Insulation layer with the most resistance inside any ventilated cavity, or -1
function mainInsulationOf(layers, vented) {
  const R = L => L.d / L.m.k;
  let main = -1;
  layers.forEach((L, i) => {
    if (i > vented && L.m.ins && (main < 0 || R(L) > R(layers[main]))) main = i;
  });
  return main;
}
// Airtightness q50 of this element. A membrane that is taped at laps, edges and pipes on the room side of the insulation keeps
// room air out of it as well as in a building at the Passive House level. It is never perfect
const SEALED_Q50 = 0.6;
function airtightnessOf({ layers, airtightness }) {
  const main = mainInsulationOf(
      layers,
      layers.findLastIndex(L => L.m.air && L.airChanges > 0),
    ),
    isSealed = main >= 0 && layers.some((L, i) => i > main && L.m.mem && L.sealed);
  return isSealed ? Math.min(airtightness, SEALED_Q50) : airtightness;
}
// Cells that exchange air or water: ventilated cavities, air leakage into the cold side of the main insulation or into
// the loft, and rain leakage behind the cladding.
function findSources(design, layers, vented, spans) {
  const firstCell = i => spans[i][2],
    isVented = L => L.m.air && L.airChanges > 0,
    sources = { vented: [], leak: -1, loft: -1, wet: -1 };
  layers.forEach((L, i) => {
    if (isVented(L)) sources.vented.push({ row: firstCell(i), rate: (L.airChanges * L.d) / 1000 });
  });
  const main = mainInsulationOf(layers, vented);
  if (design.loft && vented >= 0) sources.loft = firstCell(vented);
  else if (main >= 0 && design.airtightness > 0) sources.leak = firstCell(main);
  if (design.leakPercent > 0) {
    const behind = vented >= 0 ? layers.findIndex((L, i) => i > vented && !L.m.mem) : main > 0 ? main : -1;
    if (behind >= 0) sources.wet = firstCell(behind);
  }
  return sources;
}
const isFoam = m => (m.ins && m.mu >= 30) || m.tight;
// Where two materials touch, humidity is read on the open side of a tight foam: left, right, or undefined for the more
// humid side
function interfaceSide(left, right) {
  if (isFoam(left) && !isFoam(right)) return 'right';
  return isFoam(right) && !isFoam(left) ? 'left' : undefined;
}
// How an interface between two layers is assessed: { mouldClass, info, side }. behindCavity: on its inner side only
function interfaceTraits(layers, left, right, behindCavity) {
  const A = layers[left].m,
    B = right != null ? layers[right].m : null,
    classOf = m => (m ? (m.sens ?? 2) : 3);
  let mouldClass = Math.min(classOf(A), classOf(B));
  if (behindCavity || A.air) mouldClass = classOf(B);
  else if (B?.air) mouldClass = classOf(A);
  for (let i = left + 1; i < right; i++) mouldClass = Math.min(mouldClass, layers[i].m.sens ?? 3);
  // information only: bonded mineral contact, the back of the outermost skin (or the face to the ground) where nothing organic is present, or
  // metal bonded to foam, which has no air space. The underside of a floor over a void above the soil does count
  const info = !!(
    B &&
    ((A.min && B.min) ||
      (left <= soilCount(layers) && !(A.air && soilCount(layers)) && A.sens >= 2 && B.sens >= 2 && mouldClass >= 2) ||
      (A.tight && B.ins && B.mu >= 30) ||
      (B.tight && A.ins && A.mu >= 30))
  );
  return { mouldClass, info, side: behindCavity ? 'right' : B ? interfaceSide(A, B) : undefined };
}
// Monthly means over the final year for n cells. add() takes the sums of a day over its 24 hours: temperature and humidity of
// the cells, and optionally the means of the air. means(): by calendar month { T and p (vapour pressure, Pa) of each cell, air }
function monthlyProfile(n, startMonth) {
  let months;
  const reset = () => (months = DIM.map(() => ({ days: 0, T: new Float64Array(n), p: new Float64Array(n), air: {} })));
  reset();
  return {
    reset,
    add(day, sumT, sumF, air = {}) {
      const date = (MON0[startMonth] + day) % 365,
        month = months[MON0.findLastIndex(first => first <= date)];
      month.days++;
      for (let c = 0; c < n; c++) {
        const t = sumT[c] / 24;
        month.T[c] += t;
        month.p[c] += (sumF[c] / 24) * psat(t);
      }
      for (const key in air) month.air[key] = (month.air[key] || 0) + air[key];
    },
    means: () =>
      months.map(({ days, T, p, air }) => ({
        T: Array.from(T, x => x / days),
        p: Array.from(p, x => x / days),
        air: Object.fromEntries(Object.entries(air).map(([key, x]) => [key, x / days])),
      })),
  };
}
// Follows temperature, humidity and mould at one place. The place collects the daily series, with the hours of condensation
// in each day (wet), and the highest index.
function recorder(place) {
  Object.assign(place, { max: 0, maxFinalYear: 0, M: [], T: [], RH: [], wet: [] });
  const mould = { M: 0, dry: 0 };
  let sumT = 0,
    sumRH = 0,
    wet = 0;
  return {
    place,
    hour(t, rh) {
      mouldStep(mould, t, rh * 100, VTT[place.mouldClass]);
      sumT += t;
      sumRH += rh;
      if (rh >= SATURATED) wet++;
      place.max = Math.max(place.max, mould.M);
      place.maxFinalYear = Math.max(place.maxFinalYear, mould.M);
    },
    closeDay() {
      place.T.push(sumT / 24);
      place.RH.push((sumRH / 24) * 100);
      place.M.push(mould.M);
      place.wet.push(wet);
      sumT = sumRH = wet = 0;
    },
    startYear() {
      place.maxFinalYear = 0;
    },
  };
}
// Places where mould is assessed: each interface inside the outermost assessed layer, the room surface and a cold
// junction, and beside a chimney stack. Each has the more sensitive class of the materials it touches. Interfaces also have the cells at their face.
function assessedPositions(design, layers, outer, spans) {
  const solid = layers.map((L, i) => i).filter(i => !layers[i].m.mem),
    first = solid.indexOf(outer),
    roomLayer = solid[solid.length - 1],
    list = [];
  function addInterface(left, right, behindCavity) {
    const { mouldClass, info, side } = interfaceTraits(layers, left, right, behindCavity),
      cells = { leftCell: spans[left][3], rightCell: spans[right ?? left][2], side };
    list.push({ ...recorder({ kind: 'interface', left, right, mouldClass, info }), ...cells });
  }
  if (first >= 0) addInterface(solid[first], solid[first + 1], true);
  for (let j = Math.max(first + 1, 0); j < solid.length - 1; j++) addInterface(solid[j], solid[j + 1], false);
  const mouldClass = Math.min(layers[roomLayer].m.sens ?? 2, design.finishClass ?? 3);
  list.push(recorder({ kind: 'surface', left: roomLayer, mouldClass }));
  if (design.weakSpotFactor > 0) list.push(recorder({ kind: 'junction', left: roomLayer, mouldClass }));
  if (design.chimneyFactor > 0) list.push(recorder({ kind: 'chimney', left: roomLayer, mouldClass }));
  return list;
}
// The ground beyond the soil, for the weather and the room of a design
function beyondSoil(design, weather, airT, airP) {
  const { U, Rsi, Rse } = steady(design),
    room = Float64Array.from(airT, (t, i) => indoor(design.indoor, t, airP[i])[0]);
  return groundBeyond(design, 1 / U - Rsi - Rse, weather.T, monthlyMeans(room));
}
// Soil starts as moist and as cold as the ground below it
const soilStart = (design, { beyond }, hour) => {
  const count = groundLayers(design);
  return layer => (layer < count ? { T: beyond.face(hour), f: design.ground.humidity } : null);
};
// Conditions at both surfaces for hour i of the year, see transient()
function boundaryConditions(design, weather) {
  const wall = design.tilt > 60,
    sun = design.outside ? null : planeSun(weather, design.tilt, design.azimuth),
    airT = dailyMean(weather.T),
    airP = dailyMean(weather.p),
    ground = groundTemperature(weather.T),
    leakage = leakageCoefficient(airtightnessOf(design)),
    beyond = hasSoil(design) && beyondSoil(design, weather, airT, airP);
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
    ground(B, i, T) {
      if (beyond) {
        // humidity is that of the ground at the temperature of the deepest soil
        B.Te = beyond.temperature(i);
        B.pe = design.ground.humidity * psat(T ? T[0] : B.Te);
        B.he = 1 / beyond.beyond;
        B.be = 1e-6;
        return;
      }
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
    beyond,
    // T: temperatures of the cells, for the humidity of the ground
    at(i, T) {
      const [Ti, pi] = indoor(design.indoor, airT[i], airP[i]);
      const B = { Ti, pi, hi: 1 / RSI[design.flow], bi: 2.5e-8, sdi: design.finishSd || 0 };
      Object.assign(B, { sde: 0, rain: 0, wet: 0, sol: 0, Tv: weather.T[i], pv: weather.p[i] });
      outside(B, i, T);
      const buoyancy = (((1.3 * 9.81 * (design.stackHeight || 5)) / 2) * (Ti - airT[i])) / (Ti + 273.15); // Pa
      B.leak = buoyancy > 0 ? leakage * buoyancy : 0;
      return B;
    },
  };
}
// Twelve monthly values for the dew-point method
function monthlyClimate(design, weather, { ground, beyond } = {}) {
  const T = monthlyMeans(weather.T),
    p = monthlyMeans(weather.p),
    room = T.map((t, m) => indoor(design.indoor, t, p[m])),
    Ti = room.map(x => x[0]),
    pi = room.map(x => x[1]);
  if (design.outside === 'ground') {
    const Tg = DIM.map((_, m) => {
      const hour = (MON0[m] + 15) * 24;
      return beyond ? beyond.face(hour) : ground(hour);
    });
    // the cold corner of a floor over a void has the open air beside it
    return { T: Tg, p: Tg.map(t => 0.99 * psat(t)), Ti, pi, besideT: isOverVoid(design) ? T : Tg };
  }
  const To = design.outside === 'void' ? T.map((t, m) => t + 0.2 * (Ti[m] - t)) : T;
  return { T: To, p: p.map((x, m) => Math.min(x, psat(To[m]))), Ti, pi };
}
// Moisture of timber from the daily means of its slices { d, water, T, f }: the wettest 10 mm, % by mass, and whether any
// 10 mm is above the decay-risk humidity curve.
function wettestTimber(slices, density) {
  let wettest = 0,
    decay = false;
  for (let from = 0; from < slices.length; from++) {
    let d = 0,
      water = 0,
      f = 0,
      t = 0;
    for (let i = from; i < slices.length && d < 0.01; i++) {
      const s = slices[i];
      d += s.d;
      water += s.water * s.d;
      f += s.f * s.d;
      t += s.T * s.d;
    }
    if (d < 0.0099 && from > 0) break;
    wettest = Math.max(wettest, (water / d / density) * 100);
    if (t / d > 0 && (f / d) * 100 > 95 - 0.3 * clamp(t / d, 0, 30)) decay = true;
  }
  return { wettest, decay };
}
// The slices of a timber layer. The weathering zone of exposed timber is left out.
function timberSlices(span, outermost, sim, dayT, dayF) {
  const [, , firstCell, lastCell] = span,
    { cells } = sim.mesh,
    slices = [];
  let start = firstCell;
  if (outermost) while (cells[start].x < 0.01 && start < lastCell) start++;
  for (let c = start; c <= lastCell; c++)
    slices.push({ d: sim.dx[c], water: sim.water(c), T: dayT[c] / 24, f: dayF[c] / 24 });
  return slices;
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
// Highest water content of a year in insulation that cannot absorb it, g/m2, 0 for other layers. yearsBack: 0 for the final year
function waterHeld({ layers }, { layerWater, vented }, i, yearsBack = 0) {
  const { m, d } = layers[i];
  if (!m.ins || m.h || m.min || i <= vented) return 0;
  const end = layerWater[i].length - 365 * yearsBack;
  return Math.max(...layerWater[i].slice(end - 365, end)) * d;
}
const STILL_RISING = 10; // g/m2 in a year, from which such insulation counts as still gaining water

const ROOFING = 'Roofing and cladding'; // material group that is not checked for frost

const weatherOf = design =>
  design.weather || makeWeather(design.climate, { altitude: design.altitude, shift: design.shift });

function assess(design, onProgress) {
  const weather = weatherOf(design),
    { layers, vented } = resolveAirLayers(design),
    mesh = buildMesh(layers, design.refine),
    maxYears = design.years === 'auto' ? 10 : design.years,
    startMonth = design.start ?? 9,
    sources = findSources(design, layers, vented, mesh.spans),
    boundary = boundaryConditions(design, weather),
    startOf = soilStart(design, boundary, MON0[startMonth] * 24),
    sim = transient({ layers, sources, mesh, f0: design.startHumidity ?? 0.8, startOf }),
    { n, dx, T, f } = sim,
    soils = groundLayers(design),
    lastSoil = soils ? mesh.spans[soils - 1][3] : -1; // cell that touches the building
  const outerAssessed = design.loft ? layers.findIndex(L => L.m.air && L.airChanges > 0) : vented,
    recorders = assessedPositions(design, layers, outerAssessed, mesh.spans),
    frost = frostCounter(design, layers, sim);
  const timber = layers
    .map((L, layer) => ({ layer, moisture: [], decayDays: 0, max: 0 }))
    .filter(q => layers[q.layer].m.wood && q.layer > vented);
  // daily series
  const layerWater = layers.map(() => []),
    totalWater = [],
    film = [], // every fifth day of the final year: the whole section, for the drawing
    byMonth = monthlyProfile(n, startMonth),
    room = { T: [], RH: [] },
    outdoor = { T: [], RH: [] };
  // sums over the current day
  const dayT = new Float64Array(n),
    dayF = new Float64Array(n),
    dayAir = { Ti: 0, pi: 0, Te: 0, pe: 0 };
  const intoBuilding = { heat: 0, water: 0 }; // from the soil, over the current year
  const waterIn = (from, to) => {
    let m = 0;
    for (let c = from; c <= to; c++) m += sim.water(c) * dx[c];
    return m;
  };
  function atColdSpot(coldFactor, B, i) {
    const between = (outer, factor) => outer + factor * (B.Ti - outer);
    let t = between(boundary.airT[i], coldFactor);
    if (design.outside === 'ground' && !isOverVoid(design))
      t = Math.max(t, between(soils ? T[lastSoil] : B.Te, coldFactor));
    return [t, B.pi / psat(t)];
  }
  function assessHour(B, i) {
    const surface = sim.roomSurface(B);
    recorders.forEach(p => {
      const { kind } = p.place,
        [t, humidity] =
          kind === 'interface'
            ? sim.atFace(p.leftCell, p.rightCell, p.side)
            : kind === 'surface'
              ? surface
              : atColdSpot(kind === 'chimney' ? design.chimneyFactor : design.weakSpotFactor, B, i);
      p.hour(t, clamp(humidity, 0, 1));
    });
    frost.check();
    for (let c = 0; c < n; c++) {
      dayT[c] += T[c];
      dayF[c] += f[c];
    }
    dayAir.Ti += B.Ti;
    dayAir.pi += B.pi / psat(B.Ti);
    // with soil, the deepest of it stands for the outside
    dayAir.Te += soils ? T[0] : B.Te;
    dayAir.pe += soils ? Math.min(f[0], 1) : B.pe / psat(B.Te);
    if (lastSoil >= 0 && lastSoil + 1 < n) {
      const { heat, water } = sim.flowInto(lastSoil + 1);
      intoBuilding.heat += heat;
      intoBuilding.water += water;
    }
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
      if (l > vented && l >= soils) total += m;
    });
    totalWater.push(total);
    recorders.forEach(p => p.closeDay());
    timber.forEach(q => {
      const slices = timberSlices(mesh.spans[q.layer], q.layer === 0, sim, dayT, dayF),
        { wettest, decay } = wettestTimber(slices, layers[q.layer].m.rho);
      q.moisture.push(wettest);
      q.max = Math.max(q.max, wettest);
      if (decay) q.decayDays++;
    });
    const air = Object.fromEntries(Object.entries(dayAir).map(([k, v]) => [k, v / 24]));
    if (day % 5 === 0) {
      const mean = (a, digits) => Array.from(a, x => +(x / 24).toFixed(digits));
      film.push({ day: day % 365, T: mean(dayT, 2), f: mean(dayF, 4), ...air });
    }
    byMonth.add(day, dayT, dayF, {
      Ti: air.Ti,
      pi: air.pi * psat(air.Ti),
      Te: air.Te,
      pe: air.pe * psat(air.Te),
    });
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
    intoBuilding.heat = intoBuilding.water = 0;
    film.length = 0;
    byMonth.reset();
    frost.reset();
    recorders.forEach(p => p.startYear());
    timber.forEach(q => (q.max = q.decayDays = 0));
  }
  const yearMean = back => {
    const end = totalWater.length - 365 * back;
    return sum(totalWater.slice(end - 365, end)) / 365;
  };
  const cycleRepeats = () => Math.abs(yearMean(0) - yearMean(1)) < Math.max(0.02, 0.005 * yearMean(1));

  const insulationGains = () =>
    layers.some((_, i) => waterHeld({ layers }, { layerWater, vented }, i) - waterHeld({ layers }, { layerWater, vented }, i, 1) >= STILL_RISING); // prettier-ignore

  const waterAtStart = sim.totalWater(),
    substeps = design.substeps || 1;
  let years = 0;
  while (years < maxYears) {
    startYear();
    for (let k = 0; k < HOURS; k++) {
      const i = (MON0[startMonth] * 24 + k) % HOURS,
        B = boundary.at(i, T);
      for (let z = 0; z < substeps; z++) sim.step(B, 3600 / substeps);
      assessHour(B, i);
      if (k % 24 !== 23) continue;
      const day = years * 365 + (k - 23) / 24;
      closeDay(day);
      if (onProgress && day % 60 === 0) onProgress(day / (maxYears * 365));
    }
    years++;
    if (design.years === 'auto' && years >= 3 && cycleRepeats() && !insulationGains()) break;
  }

  const wall = steady(design),
    { balance } = sim,
    waterGained = sim.totalWater() - waterAtStart;
  return {
    startMonth,
    years,
    positions: recorders.map(p => p.place),
    layerWater,
    totalWater,
    film,
    byMonth: byMonth.means(),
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
    // final year: heat (kWh/m2) and water (kg/m2) from the building into the soil and from the soil into the building
    ground: soils
      ? { U: wall.groundU, heatLost: -intoBuilding.heat / 1000, waterGained: intoBuilding.water * 3600 }
      : null,
    U: wall.U,
    unbridgedU: wall.unbridgedU,
    plainFactor: wall.factor,
    bridges: wall.bridges,
    monthly: monthlyCondensation(wall, monthlyClimate(design, weather, boundary)),
  };
}
