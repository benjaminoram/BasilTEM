// ---------- steady state: resistances, U-value and the monthly dew-point method ----------
// Gives every air layer its equivalent conductivity, and finds the innermost ventilated layer (-1 if none).
function resolveAirLayers(design) {
  const isStill = L => L?.m.air && !(L.airChanges > 0);
  // Two still layers of the same air that touch are one air space, which studs reach only partly into
  function airSpace(i) {
    const same = n => isStill(design.layers[n]) && design.layers[n].m.refl === design.layers[i].m.refl;
    let total = design.layers[i].d;
    if (same(i)) for (const step of [-1, 1]) for (let n = i + step; same(n); n += step) total += design.layers[n].d;
    return total / 1000;
  }
  const layers = design.layers.map((L, i) => {
    if (!L.m.air) return inWetGround(design, L, i);
    const d = L.d / 1000,
      whole = airSpace(i),
      still = (airLayerR(whole, design.flow, L.m.refl) * d) / whole,
      R = L.airChanges > 0 ? Math.min(still, 0.18) : still;
    return {
      ...L,
      m: { ...L.m, k: d / R, mu: Math.min(1, 0.01 / d), rho: 1.2, c: 1006, w80: 0.4, wf: 2, por: 0.999, A: 0 },
    };
  });
  return { layers, vented: layers.findLastIndex(L => L.m.air && L.airChanges > 0) };
}
function outsideResistance(design, vented, Rsi) {
  if (vented >= 0) return Rsi;
  return { ground: 0, void: Rsi }[design.outside] ?? 0.04;
}
// U-value and temperature factor, ISO 6946. Layers outside a ventilated cavity do not count, nor does the soil: groundU is the
// U-value of the whole with the ground, or null if no soil is drawn.
function steady(design) {
  const { layers, vented } = resolveAirLayers(design),
    Rsi = RSI[design.flow],
    Rse = outsideResistance(design, vented, Rsi);
  const counted = layers.slice(Math.max(vented + 1, groundLayers(design))),
    L = counted.map(layer => ({
      layer,
      R: layer.m.mem ? 0 : layer.d / 1000 / layer.m.k,
      sd: layer.m.mem ? membraneSd(layer.m.sd, 0.45) : layer.m.air ? 0.01 : (layer.d / 1000) * layer.m.mu,
    }));
  const R = L.reduce((s, x) => s + x.R, 0),
    plainU = 1 / (R + Rsi + Rse);
  const { studs, frameShare } = design,
    framed = studs?.thickness
      ? steelStudU(counted, studs, Rse, Rsi)
      : framedU(L, R + Rsi + Rse, clamp(frameShare || 0, 0, 0.5));
  let U = framed ?? plainU;
  const factor = 1 - 0.25 / (R + 0.25 + Rse),
    bridges = bridgeEffects(design.bridges || [], layers, { Rse, Rsi, factor }),
    unbridgedU = U;
  for (const b of bridges) U += b.added;
  const groundU = hasSoil(design) ? groundTransfer(design, 1 / U - Rsi - Rse).U : null;
  return { layers: L, R, Rsi, Rse, vented, plainU, unbridgedU, U, factor, bridges, groundU };
}
// Timber framing through the insulation or still air: mean of the upper and lower limits, over all layers that it crosses.
function framedU(L, total, share) {
  const zone = studZone(L.map(x => x.layer));
  if (!(share > 0) || !zone) return null;
  const crossed = L.slice(zone.first, zone.last + 1).filter(x => !x.layer.m.mem),
    frameR = x => x.layer.d / 1000 / 0.13,
    all = values => values.reduce((a, b) => a + b, 0),
    plainR = all(crossed.map(x => x.R)),
    rest = total - plainR,
    upper = 1 / (share / (rest + all(crossed.map(frameR))) + (1 - share) / (rest + plainR)),
    lower = rest + all(crossed.map(x => 1 / (share / frameR(x) + (1 - share) / x.R)));
  return 2 / (upper + lower);
}
// Monthly dew-point method of ISO 13788. wall: result of steady(). clim: twelve values each of T and p outside, Ti and pi inside
function monthlyCondensation(wall, clim) {
  const nodes = []; // from outside: cumulative R and sd
  let R = wall.Rse,
    z = 0;
  nodes.push({ R, z });
  wall.layers.forEach(x => {
    const k = x.layer.m.mem || x.layer.m.air ? 1 : Math.max(1, Math.min(6, Math.ceil(x.R / 0.25)));
    for (let j = 0; j < k; j++) {
      R += x.R / k;
      z += x.sd / k;
      nodes.push({ R, z: Math.max(z, nodes[nodes.length - 1].z + 1e-9) });
    }
  });
  const N = nodes.length,
    RT = R + wall.Rsi,
    Ma = new Float64Array(N),
    hist = [];
  let start = 0;
  // condensation (+) or drying (-) at each node in month m, kg/m2, given the water already held there
  const change = (m, held) => {
    const Te = clim.T[m],
      Ti = clim.Ti[m],
      pe = Math.min(clim.p[m], psat(Te)),
      pi = clim.pi[m],
      t = nodes.map(q => Te + ((Ti - Te) * q.R) / RT),
      ps = t.map(psat),
      p = ps.slice();
    p[0] = Math.min(pe, ps[0]);
    p[N - 1] = Math.min(pi, ps[N - 1]);
    const fix = [0];
    for (let i = 1; i < N - 1; i++) if (held[i] > 1e-9) fix.push(i);
    fix.push(N - 1);
    const on = new Set(fix); // greatest convex minorant of saturation between fixed points
    for (let q = 0; q < fix.length - 1; q++) {
      const h = [fix[q]];
      for (let i = fix[q] + 1; i <= fix[q + 1]; i++) {
        while (h.length > 1) {
          const A = h[h.length - 2],
            B = h[h.length - 1];
          if ((p[B] - p[A]) * (nodes[i].z - nodes[A].z) >= (p[i] - p[A]) * (nodes[B].z - nodes[A].z)) h.pop();
          else break;
        }
        h.push(i);
      }
      h.forEach(i => on.add(i));
    }
    const O = [...on].sort((x, y) => x - y),
      g = new Float64Array(N),
      sec = DIM[m] * 86400;
    for (let k = 1; k < O.length - 1; k++) {
      const i = O[k],
        a = O[k - 1],
        b = O[k + 1];
      g[i] = D0 * ((p[b] - p[i]) / (nodes[b].z - nodes[i].z) - (p[i] - p[a]) / (nodes[i].z - nodes[a].z)) * sec;
    }
    return g;
  };
  const dryness = m => change(m, Ma).reduce((s, x) => s + Math.max(0, x), 0);
  for (let m = 0; m < 12; m++)
    if (dryness(m) > 1e-9 && dryness((m + 11) % 12) <= 1e-9) {
      start = m;
      break;
    }
  for (let k = 0; k < 12; k++) {
    const m = (start + k) % 12,
      g = change(m, Ma);
    for (let i = 0; i < N; i++) Ma[i] = Math.max(0, Ma[i] + g[i]);
    hist[k] = { month: m, held: sum(Ma) };
  }
  // temperature factor that keeps the surface below 80 % humidity in the worst month
  let requiredFactor = 0,
    worstMonth = 0;
  (clim.besideT ?? clim.T).forEach((Te, m) => {
    const ts = dewPoint(clim.pi[m] / 0.8),
      d = clim.Ti[m] - Te;
    if (d > 2) {
      const q = (ts - Te) / d;
      if (q > requiredFactor) {
        requiredFactor = q;
        worstMonth = m;
      }
    }
  });
  return { hist, peak: Math.max(...hist.map(h => h.held)), left: hist[11].held, requiredFactor, worstMonth };
}
