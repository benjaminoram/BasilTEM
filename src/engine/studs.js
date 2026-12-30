// ---------- studs, joists and rafters: a two-dimensional section ----------
// Steel or timber that crosses the layers marked "bridged". studs: { m material, width, spacing, thickness of steel or 0 },
// in mm. The section runs from the middle of a stud (column 0) to halfway to the next one. A steel C-stud is drawn as an I
// of the same steel thickness, flange width and depth, so that half of it can stand for the whole.

// Studs hold insulation or still air between them
const canBeCrossed = L => !!L.m.ins || (!!L.m.air && !(L.airChanges > 0));
// Bridged layers around the one with the most resistance, inside any ventilated cavity: { first, last }, or null. A membrane
// between two of them does not end the studs
function studZone(layers) {
  const vented = layers.findLastIndex(L => L.m.air && L.airChanges > 0),
    R = L => L.d / L.m.k,
    crossed = i => i > vented && !!layers[i] && canBeCrossed(layers[i]) && !!layers[i].bridged,
    next = (i, step) => (layers[i + step]?.m.mem ? next(i + step, step) : i + step);
  let main = -1;
  layers.forEach((L, i) => {
    if (crossed(i) && (main < 0 || R(L) > R(layers[main]))) main = i;
  });
  if (main < 0) return null;
  let first = main,
    last = main;
  while (crossed(next(first, -1))) first = next(first, -1);
  while (crossed(next(last, 1))) last = next(last, 1);
  return { first, last };
}
// Column widths that double away from an edge, starting with the given one. The last takes what is left.
function widening(smallest, total) {
  const widths = [];
  let left = total,
    next = Math.min(smallest, total);
  while (left > next * 1.6) {
    widths.push(next);
    left -= next;
    next *= 2;
  }
  return [...widths, left];
}
// The layers with steel flanges split off, the columns, and what is a stud. origin: the layer that each new one came from.
function studSection(layers, studs, refine = 1) {
  const zone = studZone(layers);
  if (!zone) return null;
  const { first, last } = zone,
    mm = 1e-3,
    halfSpacing = (Math.max(studs.spacing, studs.width * 1.5) / 2) * mm,
    halfWidth = (studs.width / 2) * mm,
    smallest = (3 * mm) / refine,
    steel = studs.thickness > 0,
    halfWeb = steel ? Math.min((studs.thickness / 2) * mm, halfWidth / 4) : halfWidth,
    split = [],
    origin = [],
    flanges = new Set();
  layers.forEach((L, i) => {
    const flange = Math.min(studs.thickness, L.d / 4),
      outer = steel && i === first ? flange : 0,
      inner = steel && i === last ? flange : 0;
    const add = (d, isFlange) => {
      if (isFlange) flanges.add(split.length);
      split.push({ ...L, d });
      origin.push(i);
    };
    if (outer) add(outer, true);
    add(L.d - outer - inner, false);
    if (inner) add(inner, true);
  });
  const isCrossed = split.map((_, i) => origin[i] >= first && origin[i] <= last),
    bay = widening(smallest, halfSpacing - halfWidth);
  let studColumns, widths;
  if (steel) {
    const flange = halfWidth - halfWeb,
      half = widening(smallest * 1.3, flange / 2);
    widths = [halfWeb, ...half, ...[...half].reverse(), ...bay];
    studColumns = 1 + 2 * half.length;
  } else {
    const inStud = widening(smallest, halfWidth).reverse();
    widths = [...inStud, ...bay];
    studColumns = inStud.length;
  }
  return {
    layers: split,
    origin,
    first: isCrossed.indexOf(true),
    last: isCrossed.lastIndexOf(true),
    steel,
    widths,
    studColumns, // as far as the edge of the stud, or of its flange
    faceColumn: steel ? 1 : studColumns, // first column beside the web, or beside the timber
    stud: studs.m,
    isStud: (column, layer) =>
      isCrossed[layer] && (steel ? column === 0 || (flanges.has(layer) && column < studColumns) : column < studColumns),
  };
}

const steelStudResults = {}; // already worked out, by geometry
// U-value of a wall with steel studs, from steady heat flow through the section. The mean of upper and lower limits in
// ISO 6946 does not hold for steel. inside: the layers that count, Rse and Rsi the surface resistances.
function steelStudU(inside, studs, Rse, Rsi) {
  const section = studSection(inside, studs);
  if (!section) return null;
  const L = section.layers.map((layer, index) => ({ layer, index })).filter(x => !x.layer.m.mem),
    key = JSON.stringify([L.map(x => [x.layer.d, x.layer.m.k]), section.widths, section.first, studs.m.k, Rse, Rsi]);
  if (steelStudResults[key]) return steelStudResults[key];
  const depth = [0],
    xs = [0];
  L.forEach(x => depth.push(depth[depth.length - 1] + x.layer.d / 1000));
  section.widths.forEach(w => xs.push(xs[xs.length - 1] + w));
  const ys = gridLines(depth);
  const K = (i, j) => {
    const y = (ys[j] + ys[j + 1]) / 2;
    let l = 0;
    while (l < L.length - 1 && y > depth[l + 1]) l++;
    return section.isStud(i, L[l].index) ? studs.m.k : L[l].layer.m.k;
  };
  return (steelStudResults[key] = solveSection(xs, ys, K, Rse, Rsi).flow / xs[xs.length - 1]);
}

const BESIDE = 3; // columns next to the stud, about 20 mm, in which held water is reported

// Simulates the section hour by hour under the same conditions as assess(). design.years must be a number.
// Returns null without studs, otherwise
//   places    like the positions of assess(), next to the stud. Kinds: studFace (the worst point of its side),
//             studOutside and studInside (corners with the neighbouring layers), studSurface (room surface in front of it).
//             left and right are layers of the design, depth in mm from the outer edge of the stud
//   profile   side of the stud from outside to room: { depth, max, maxFinalYear, peakRH (daily), saturatedHours }
//   timber    { moisture daily, max, decayDays } of the stud, or null for steel
//   water     most water held in the insulation beside the stud, kg/m2 by day
//   wettest   the point of its side with the most hours of condensation, like the places
//   byMonth   see monthlyProfile()
//   film      every fifth day of the final year: { day, T, f } of every cell, by rows
//   section   { widths, studColumns, rows: [{ dx, x, layer }], stud: 1 for each cell of a stud }
function assessStuds(design, onProgress) {
  // air gets its resistance as a whole layer, before steel flanges are split off
  const section = design.studs && studSection(resolveAirLayers(design).layers, design.studs, design.refine);
  if (!section) return null;
  const { layers } = section,
    vented = layers.findLastIndex(L => L.m.air && L.airChanges > 0),
    weather = weatherOf(design),
    mesh = buildMesh(layers, design.refine),
    { spans } = mesh,
    sources = findSources(design, layers, vented, spans),
    boundary = boundaryConditions(design, weather),
    startMonth = design.start ?? 9,
    startOf = soilStart(design, boundary, MON0[startMonth] * 24),
    sim = transient({ layers, sources, mesh, section, f0: design.startHumidity ?? 0.8, startOf }),
    { n, columns, T, f, dx } = sim,
    { origin, first, last, steel, widths, studColumns, faceColumn, stud } = section,
    cell = (row, column) => row * columns + column,
    firstRow = spans[first][2],
    lastRow = spans[last][3],
    outerEdge = mesh.cells[firstRow].x - dx[firstRow] / 2;

  // ---------- points to follow. read(B) gives temperature and humidity ----------
  const faceClass = L => Math.min(stud.sens ?? 2, L.m.sens ?? 2),
    point = (place, read) => ({
      ...recorder(place),
      depth: null,
      saturated: 0, // hours in the final year
      read,
    });
  const facePoint = (row, a, c, side, da, dc, depth) => {
    const left = mesh.cells[row].layer;
    return {
      ...point({ kind: 'studFace', left: origin[left], mouldClass: faceClass(layers[left]) }, () =>
        sim.atFace(a, c, side, da, dc),
      ),
      depth: depth * 1000,
    };
  };
  const face = [],
    faceTraits = layer => interfaceSide(stud, layers[layer].m);
  for (let row = firstRow; row <= lastRow; row++) {
    const { layer, x } = mesh.cells[row],
      tip = studColumns - 1;
    if (!steel || !section.isStud(tip, layer))
      face.push(
        facePoint(
          row,
          cell(row, faceColumn - 1),
          cell(row, faceColumn),
          faceTraits(layer),
          widths[faceColumn - 1],
          widths[faceColumn],
          x - outerEdge,
        ),
      );
    // the insulation side of the two steel flanges, at their tips
    else if (row === firstRow)
      face.push(facePoint(row + 1, cell(row, tip), cell(row + 1, tip), 'right', undefined, undefined, dx[row]));
    else
      face.push(
        facePoint(
          row - 1,
          cell(row - 1, tip),
          cell(row, tip),
          'left',
          undefined,
          undefined,
          x - dx[row] / 2 - outerEdge,
        ),
      );
  }
  const isSolid = L => L && !L.m.mem,
    outside = layers.findLastIndex((L, i) => i < first && isSolid(L)),
    inside = layers.findIndex((L, i) => i > last && isSolid(L)),
    places = [];
  const corner = (kind, left, right, behindCavity) => {
    const { side, mouldClass, info } = interfaceTraits(layers, left, right, behindCavity),
      a = cell(spans[left][3], studColumns),
      c = cell(spans[right][2], studColumns);
    places.push(
      point(
        {
          kind,
          left: origin[left],
          right: origin[right],
          mouldClass: behindCavity ? mouldClass : Math.min(mouldClass, stud.sens ?? 2),
          info,
        },
        () => sim.atFace(a, c, side),
      ),
    );
  };
  if (outside >= 0) corner('studOutside', outside, first, outside === vented);
  if (inside >= 0) corner('studInside', last, inside, false);
  const roomLayer = layers.findLastIndex(isSolid);
  places.push(
    point(
      {
        kind: 'studSurface',
        left: origin[roomLayer],
        mouldClass: Math.min(layers[roomLayer].m.sens ?? 2, design.finishClass ?? 3),
      },
      B => sim.roomSurface(B, 0),
    ),
  );
  const points = [...face, ...places];

  // ---------- daily values ----------
  const dayT = new Float64Array(n),
    dayF = new Float64Array(n),
    timber = stud.wood ? { moisture: [], max: 0, decayDays: 0 } : null,
    water = [],
    byMonth = monthlyProfile(n, startMonth),
    film = [];
  // the 10 mm of timber next to the insulation, which gets wettest
  const strip = [];
  for (let j = studColumns - 1, d = 0; j >= 0 && d < 0.0099; j--) {
    strip.push(j);
    d += widths[j];
  }
  function closeDay(day) {
    points.forEach(p => p.closeDay());
    if (timber) {
      const total = strip.reduce((s, j) => s + widths[j], 0),
        acrossStrip = (row, value) => strip.reduce((s, j) => s + value(cell(row, j)) * widths[j], 0) / total,
        slices = [];
      for (let row = firstRow; row <= lastRow; row++)
        slices.push({
          d: dx[row],
          water: acrossStrip(row, sim.water),
          T: acrossStrip(row, i => dayT[i] / 24),
          f: acrossStrip(row, i => dayF[i] / 24),
        });
      const { wettest, decay } = wettestTimber(slices, stud.rho);
      timber.moisture.push(wettest);
      timber.max = Math.max(timber.max, wettest);
      if (decay) timber.decayDays++;
    }
    let most = 0;
    for (let j = faceColumn; j < Math.min(columns, studColumns + BESIDE); j++) {
      let held = 0;
      for (let row = firstRow; row <= lastRow; row++)
        if (!section.isStud(j, mesh.cells[row].layer)) held += sim.water(cell(row, j)) * dx[row];
      most = Math.max(most, held);
    }
    water.push(most);
    if (day % 5 === 0) film.push({ day: day % 365, T: Float32Array.from(dayT, t => t / 24), f: Float32Array.from(dayF, x => x / 24) }); // prettier-ignore
    byMonth.add(day, dayT, dayF);
    dayT.fill(0);
    dayF.fill(0);
  }
  function startYear() {
    film.length = 0;
    byMonth.reset();
    points.forEach(p => {
      p.startYear();
      p.saturated = 0;
    });
    if (timber) timber.max = timber.decayDays = 0;
  }

  const substeps = design.substeps || 1,
    waterAtStart = sim.totalWater();
  for (let year = 0; year < design.years; year++) {
    startYear();
    for (let k = 0; k < HOURS; k++) {
      const B = boundary.at((MON0[startMonth] * 24 + k) % HOURS, T);
      for (let z = 0; z < substeps; z++) sim.step(B, 3600 / substeps);
      for (const p of points) {
        const [t, rh] = p.read(B);
        p.hour(t, clamp(rh, 0, 1));
        if (rh >= SATURATED) p.saturated++;
      }
      for (let i = 0; i < n; i++) {
        dayT[i] += T[i];
        dayF[i] += f[i];
      }
      if (k % 24 !== 23) continue;
      const day = year * 365 + (k - 23) / 24;
      closeDay(day);
      if (onProgress && day % 10 === 0) onProgress(day / (design.years * 365));
    }
  }

  const { balance } = sim,
    gained = sim.totalWater() - waterAtStart,
    peakOf = p => p.place.RH.slice(-365).reduce((a, b) => Math.max(a, b)),
    concern = p => p.place.maxFinalYear * 1000 + p.place.max * 100 + peakOf(p) / 10 + p.saturated / 1e4,
    worst = face.reduce((a, p) => (concern(p) > concern(a) ? p : a)),
    wettest = face.reduce((a, p) => (p.saturated > a.saturated ? p : a), worst),
    result = p => ({ ...p.place, saturatedHours: p.saturated, ...(p.depth == null ? {} : { depth: p.depth }) });
  return {
    startMonth,
    years: design.years,
    steel,
    places: [worst, ...places].map(result),
    wettest: result(wettest),
    byMonth: byMonth.means(),
    profile: face.map(p => ({
      depth: p.depth,
      max: p.place.max,
      maxFinalYear: p.place.maxFinalYear,
      peakRH: peakOf(p),
      saturatedHours: p.saturated,
    })),
    timber,
    water,
    film,
    section: {
      widths,
      studColumns,
      rows: mesh.cells.map(c => ({ dx: c.dx, x: c.x, layer: origin[c.layer] })),
      stud: Array.from(
        { length: n },
        (_, i) => +section.isStud(i % columns, mesh.cells[Math.floor(i / columns)].layer),
      ),
    },
    balanceError: balance.exchanged > 0 ? (Math.abs(balance.net - gained) / balance.exchanged) * 100 : 0, // %
    failedSteps: sim.failedSteps(),
  };
}
