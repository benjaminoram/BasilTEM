// The two-dimensional section across a stud. Usage: node tests/studs.js [part of a check's name]
const assert = require('assert');
const { runChecks } = require('./check.js');
const app = require('./load.js');
const { HX, MATERIALS, newDesign, cleanDesign, changeSetting, engineInput } = app;

const largest = values => values.reduce((a, b) => Math.max(a, b));
const TIMBER = { m: MATERIALS.sw, width: 38, spacing: 600, thickness: 0 };
const STEEL = { m: MATERIALS.steel, width: 50, spacing: 600, thickness: 1.6 };
const inputOf = (id, options) => engineInput(newDesign(id), null, { years: 1, ...options });

// Steady flow of heat or vapour through the section by solveSection(), which is tested against BS EN ISO 10211.
// conductivity(material) of the quantity that flows. Result per m2 for a difference of 1.
function steadyFlow(layers, studs, conductivity, Rse, Rsi) {
  const section = HX.studSection(layers, studs),
    xs = [0],
    depth = [0];
  section.widths.forEach(w => xs.push(xs.at(-1) + w));
  section.layers.forEach(L => depth.push(depth.at(-1) + L.d / 1000));
  const ys = HX.gridLines(depth),
    { flow } = HX.solveSection(
      xs,
      ys,
      (i, j) => {
        const y = (ys[j] + ys[j + 1]) / 2,
          layer = depth.findLastIndex(d => d < y);
        return conductivity(section.isStud(i, layer) ? studs.m : section.layers[layer].m);
      },
      Rse,
      Rsi,
    );
  return flow / xs.at(-1);
}
// Materials that neither store much nor change with moisture, so that the simulation settles quickly
const plain = (k, mu) => ({ rho: 20, c: 1000, k, mu, muw: mu, w80: 0.1, wf: 1, A: 0, por: 0.9 });
const INSULATION = { ...plain(0.035, 1), ins: 1 },
  BOARD = plain(0.2, 10);

const CHECKS = {
  'a stud made of insulation gives the one-dimensional result'() {
    const studs = { m: MATERIALS.mw35, width: 38, spacing: 600, thickness: 0 },
      input = inputOf('w_iwi_mwn', { studs }),
      { positions } = HX.assess(input),
      { places } = HX.assessStuds(input);
    for (const place of places.filter(p => p.kind !== 'studFace')) {
      const same = positions.find(p =>
        place.kind === 'studSurface' ? p.kind === 'surface' : p.left === place.left && p.right === place.right,
      );
      for (const key of ['T', 'RH', 'M']) {
        const difference = largest(place[key].map((v, day) => Math.abs(v - same[key][day])));
        assert.ok(difference < 0.1, `${place.kind}: ${key} differs by ${difference}`);
      }
    }
  },
  // Constant conditions, and vapour that flows without condensing
  'steady heat and vapour flow match the solver tested against BS EN ISO 10211'() {
    const found = [];
    for (const studs of [
      { ...TIMBER, m: plain(0.13, 50) },
      { ...STEEL, m: plain(50, 1e6) },
    ]) {
      const layers = [
          { d: 12, m: BOARD },
          { d: 100, m: INSULATION, bridged: 1 },
          { d: 12, m: BOARD },
        ],
        section = HX.studSection(layers, studs),
        sim = HX.transient({ layers: section.layers, section, T0: 20, f0: 0.5 }),
        B = { Te: 0, pe: 300, he: 25, be: 1e-7, sol: 0, rain: 0, wet: 0, leak: 0 };
      Object.assign(B, { Ti: 20, pi: 500, hi: 1 / 0.13, bi: 2.5e-8, sdi: 0 });
      for (let hour = 0; hour < 1500; hour++) sim.step(B, 3600);
      const total = section.widths.reduce((a, b) => a + b),
        perArea = flow => section.widths.reduce((s, w, column) => s + w * flow(column), 0) / total,
        surface = column => sim.roomSurface(B, column),
        heat = perArea(column => (B.Ti - surface(column)[0]) * B.hi) / (B.Ti - B.Te),
        vapour = perArea(column => {
          const [t, rh] = surface(column);
          return B.bi * (B.pi - rh * HX.psat(t));
        });
      const heatExpected = steadyFlow(layers, studs, m => m.k, 1 / B.he, 1 / B.hi),
        vapourExpected = steadyFlow(layers, studs, m => 2e-10 / m.mu, 1 / B.be, 1 / B.bi) * (B.pi - B.pe),
        errors = [heat / heatExpected - 1, vapour / vapourExpected - 1].map(e => Math.abs(e) * 100);
      assert.ok(largest(errors) < 1.5, `off by ${errors.map(e => e.toFixed(2))}%`);
      found.push(...errors.map(e => e.toFixed(2)));
    }
    return `heat and vapour within ${found.join(', ')}%`;
  },
  // Effective resistance of the insulated layer, ft2 h F/Btu, for 3.5 inch studs: ASHRAE 90.1 table A9.2-2, also in the
  // Washington State Energy Code, table A103.3.6.2
  'U-value of steel studs against the ASHRAE 90.1 table'() {
    const UNIT = 0.1761,
      published = [[406, 11, 5.5], [406, 13, 6], [406, 15, 6.4], [610, 11, 6.6], [610, 13, 7.2], [610, 15, 7.8]]; // prettier-ignore
    const found = published.map(([spacing, rated, effective]) => {
      const insulation = { ...MATERIALS.mw35, k: 0.0889 / (rated * UNIT) },
        board = { d: 12.7, m: MATERIALS.gyp },
        layers = [board, { d: 88.9, m: insulation, bridged: 1 }, board],
        { U } = HX.steady({ flow: 'side', layers, studs: { ...STEEL, width: 41, thickness: 1.2, spacing } }),
        value = (1 / U - 0.17 - 0.0254 / MATERIALS.gyp.k) / UNIT;
      assert.ok(
        Math.abs(value / effective - 1) < 0.06,
        `R-${rated} at ${spacing} mm: ${value}, published ${effective}`,
      );
      return value.toFixed(1);
    });
    return found.join(' ');
  },
  'a finer grid gives the same answer'() {
    const [standard, fine] = [1, 1.6].map(refine => HX.assessStuds(inputOf('w_iwi_mwn', { studs: TIMBER, refine })));
    standard.places.forEach((place, i) => {
      assert.ok(Math.abs(place.maxFinalYear - fine.places[i].maxFinalYear) < 0.1, place.kind);
      assert.ok(Math.abs(largest(place.RH) - largest(fine.places[i].RH)) < 1, place.kind);
    });
    assert.ok(Math.abs(standard.timber.max - fine.timber.max) < 0.5);
  },
  'steel studs chill the plasterboard in front of them, and water is conserved'() {
    const input = inputOf('w_hh_sfs'),
      { places, balanceError, failedSteps, timber } = HX.assessStuds(input),
      plainWall = HX.assess(input).positions.find(p => p.kind === 'surface'),
      coldest = p => -largest(p.T.map(t => -t));
    assert.equal(input.studs.thickness, 1.6);
    assert.ok(coldest(places.find(p => p.kind === 'studSurface')) < coldest(plainWall) - 0.3);
    assert.ok(balanceError < 0.1 && failedSteps === 0, `balance ${balanceError}%, ${failedSteps} steps`);
    assert.equal(timber, null);
  },
  'studs can stand in still air, alone or with insulation'() {
    const crossing = (id, crossed, studs) => {
      const design = newDesign(id);
      for (const layer of design.layers) {
        delete layer.bridged;
        if (crossed.includes(layer.id) && !layer.airChanges) layer.bridged = 1;
      }
      design.frameShare = studs.thickness ? 0 : 0.15;
      return { ...engineInput(design), studs, years: 1 };
    };
    // by hand: 50 mm of still air has 0.18 m2K/W, 50 mm of timber 0.385
    const air = { d: 50, m: MATERIALS.air, bridged: 1 },
      leaf = { d: 100, m: { ...MATERIALS.gyp, k: 0.5 } },
      { U } = HX.steady({ flow: 'side', layers: [leaf, air, leaf], studs: TIMBER, frameShare: 0.2 }),
      [rest, still, wood] = [0.4 + 0.13 + 0.04, 0.18, 0.05 / 0.13],
      upper = 1 / (0.2 / (rest + wood) + 0.8 / (rest + still)),
      lower = rest + 1 / (0.2 / wood + 0.8 / still);
    assert.ok(Math.abs(U - 2 / (upper + lower)) < 0.002, `U ${U}`);
    // a ventilated space holds none, and a membrane does not end them
    const layers = [leaf, { ...air, airChanges: 10 }, { d: 50, m: INSULATION, bridged: 1 }, { d: 0, m: MATERIALS.brm }, air, leaf]; // prettier-ignore
    assert.deepEqual(HX.studZone(layers), { first: 2, last: 4 });
    assert.equal(HX.studZone([leaf, { ...air, airChanges: 10 }, leaf]), null);
    for (const [id, crossed, studs] of [
      ['w_cav_block', ['air'], STEEL],
      ['w_tf_pir', ['pir_f', 'air'], TIMBER],
    ]) {
      const { balanceError, failedSteps, places } = HX.assessStuds(crossing(id, crossed, studs));
      assert.ok(balanceError < 0.5 && failedSteps === 0, `${id}: balance ${balanceError}%, ${failedSteps} steps`);
      assert.ok(
        places.every(p => p.RH.every(rh => rh > 0 && rh <= 100)),
        id,
      );
    }
  },
  'studs can start inside a layer and stop before its room side'() {
    const design = newDesign('w_tf_brick'),
      { first, last, whole, cold, depth } = app.studPlace(design),
      { id } = design.layers[first],
      pieces = () => design.layers.filter(l => l.id === id).map(l => [l.d, !!l.bridged]),
      plainU = () => HX.steady(engineInput(design)).plainU,
      before = plainU(),
      count = design.layers.length;
    assert.deepEqual([first, cold, depth], [last, 0, whole]);
    app.placeStuds(design, 'cold', '20');
    assert.deepEqual(pieces(), [[20, false], [whole - 20, true]]); // prettier-ignore
    app.placeStuds(design, 'depth', '60');
    assert.deepEqual(pieces(), [[20, false], [60, true], [whole - 80, false]]); // prettier-ignore
    assert.ok(Math.abs(plainU() - before) < 1e-9);
    assert.deepEqual([app.studPlace(design).cold, app.studPlace(design).whole], [20, whole]);
    const { balanceError, failedSteps, places } = HX.assessStuds(engineInput(design, null, { years: 1 }));
    assert.ok(balanceError < 0.5 && failedSteps === 0, `balance ${balanceError}%`);
    assert.ok(places.some(p => p.kind === 'studInside' && design.layers[p.right].id === id));
    assert.deepEqual(cleanDesign(design).layers, design.layers);
    // out of reach, and back to the whole layer
    app.placeStuds(design, 'cold', '9999');
    assert.deepEqual(pieces(), [[whole - 10, false], [10, true]]); // prettier-ignore
    app.placeStuds(design, 'depth', '');
    assert.deepEqual([pieces(), design.layers.length], [[[whole, true]], count]);
  },
  'studs follow the construction, the element and older files'() {
    const steel = newDesign('w_lsf');
    assert.deepEqual(steel.stud, { material: 'steel', width: 50, thickness: 1.6, spacing: 600 });
    assert.deepEqual(newDesign('r_sark').stud, { material: 'timber', width: 47, thickness: 1.6, spacing: 400 });
    changeSetting(steel, 'stud.material', 'timber');
    assert.deepEqual([steel.stud.width, steel.frameShare], [38, 0.15]);
    const old = { ...newDesign('w_lsf'), frameShare: 0.01 }; // as saved before version 12
    delete old.stud;
    assert.equal(cleanDesign(old).stud.material, 'steel');
    assert.equal(engineInput(newDesign('w_solid9'), null).studs, null);
  },
};
runChecks(CHECKS, process.argv[2]);
