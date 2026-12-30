// Designs, settings, imports and the guided setup, without a page. Usage: node tests/model.js [part of a check's name]
const assert = require('assert');
const { runChecks } = require('./check.js');
const app = require('./load.js');
const { MATERIALS, CONSTRUCTIONS, SETTINGS, newDesign, cleanDesign, changeSetting, getPath } = app;

const version1 = require('./data/version-1.json');
const numberSettings = Object.keys(SETTINGS).filter(path => SETTINGS[path].max != null);

const designs = set => set.buildUps.map(b => b.design);
const CHECKS = {
  'materials make physical sense'() {
    for (const m of Object.values(MATERIALS)) {
      if (m.mem) continue;
      const numbers = [m.rho, m.k, m.c, m.mu, m.muw, m.w80, m.wf, m.A, m.por, m.sens];
      assert.ok(numbers.every(Number.isFinite), `${m.id}: missing number`);
      assert.ok(m.w80 < 0.8 * m.wf, `${m.id}: w80 is too close to wf`);
      assert.ok(m.wf <= m.por * 1000, `${m.id}: wf is more than the pores can hold`);
    }
  },
  'constructions use known materials and settings'() {
    for (const c of CONSTRUCTIONS) {
      for (const l of c.layers) assert.ok(MATERIALS[l.id], `${c.id}: ${l.id}`);
      for (const [path, value] of Object.entries(c.settings))
        assert.deepEqual(app.cleanSetting(path, value, null), value, `${c.id}: ${path}`);
    }
  },
  'a new design survives cleaning unchanged'() {
    for (const c of CONSTRUCTIONS) {
      const design = newDesign(c.id);
      assert.deepEqual(cleanDesign(app.clone(design)), design);
    }
  },
  'every number setting stays within its limits'() {
    for (const path of numberSettings) {
      const { min, max, percent } = SETTINGS[path],
        scale = percent ? 100 : 1,
        design = newDesign('w_solid9'),
        after = text => {
          changeSetting(design, path, text);
          return getPath(design, path);
        };
      assert.equal(after(String(max * scale * 10 + 1)), max, path);
      assert.equal(after(String(min * scale - 1000)), min, path);
      assert.equal(after('not a number'), min, path);
      if (!SETTINGS[path].optional) assert.equal(after(''), min, `${path} emptied`);
    }
  },
  'settings that depend on others follow them'() {
    const design = newDesign('w_solid9');
    changeSetting(design, 'conditions.room', 'pool');
    assert.equal(design.conditions.roomTemperature, 30);
    assert.equal(design.conditions.roomHumidity, 60);
    changeSetting(design, 'element', 'flat');
    assert.equal(design.conditions.tilt, 2);
    design.conditions.useWeatherFile = true;
    changeSetting(design, 'conditions.climate', 'Oslo');
    assert.equal(design.conditions.useWeatherFile, false);
    changeSetting(design, 'conditions.climate', 'Atlantis');
    assert.equal(design.conditions.climate, 'Oslo');
  },
  'an analysis saved by version 1 opens with every setting'() {
    const design = cleanDesign(version1.input),
      own = Object.keys(design.materials)[0];
    assert.equal(design.version, 2);
    assert.equal(design.id, version1.id);
    assert.equal(design.name, 'Version 1 example');
    assert.equal(design.frameShare, 0.12);
    assert.deepEqual(design.layers, [
      { id: 'brick_f', d: 102 },
      { id: 'air', d: 50, airChanges: 5 },
      { id: 'pir_f', d: 100 },
      { id: 'block_med', d: 100 },
      { id: own, d: 12.5 },
    ]);
    assert.deepEqual(design.materials[own], version1.input.mats[own]);
    assert.deepEqual(design.bracket, { type: 'none', density: 2, loss: 0.03 });
    assert.deepEqual(design.post, { type: 'own', steel: 'ss', spacing: 2, loss: 0.12 });
    assert.deepEqual(design.conditions, {
      climate: 'Tokyo',
      designYear: 'warm',
      altitude: 300,
      useWeatherFile: false,
      directions: 'four',
      orientation: 'N',
      tilt: 90,
      colour: 'dark',
      exposure: 'severe',
      drivingRain: 'full',
      coating: 'paint',
      rainLeak: 1,
      room: 'household',
      moistureLoads: 'both',
      roomTemperature: 18,
      roomHumidity: 50,
      household: { people: 6, floorArea: 120, laundryLoads: 7, gasCooking: 1, airChanges: 0.8 },
      finish: 'vinyl',
      ground: { place: 'two', moisture: 'moist', depth: null, area: 50, perimeter: 28 },
      weakSpot: 0.62,
      airtightness: 10,
      stackHeight: 9,
      years: 3,
      startHumidity: 95,
      startMonth: 2,
    });
  },
  'a version 1 analysis gives the result that version 1 gave'() {
    const design = cleanDesign(version1.input),
      input = app.engineInput(design, null),
      { result, judgement } = app.analysisOf(design, input, app.HX.assess(input));
    assert.equal(judgement.headline, version1.result.head);
    assert.equal(+result.U.toFixed(3), version1.result.U);
    assert.equal(+judgement.mouldIndex.toFixed(2), version1.result.mould);
    assert.equal(+judgement.timberMoisture.toFixed(1), version1.result.wood);
  },
  'an analysis from before brackets and wind posts opens'() {
    const old = app.clone(version1.input);
    for (const key of ['bk', 'bn', 'bx', 'wp', 'wm', 'ws', 'wx']) delete old[key];
    const design = cleanDesign(old);
    assert.equal(design.bracket.type, 'none');
    assert.equal(design.post.type, 'none');
    assert.equal(design.chimney.type, 'none');
  },
  'import and export keep sets and designs, and hostile files are refused'() {
    app.state.set = app.newSet(newDesign('w_hh_conc'), 'House');
    app.addConstruction('w_solid9');
    const set = app.setRecordOf(app.state.set, 'test'),
      single = app.recordOf({ design: newDesign('w_solid13'), result: null }, 'test'),
      sets = app.importSets(JSON.stringify([set, single, version1]), 'test');
    assert.deepEqual(
      sets.map(({ name, buildUps }) => [name, buildUps.length]),
      [
        ['House (imported)', 2],
        ['Imported build-ups', 2],
      ],
    );
    assert.deepEqual(designs(sets[0]), designs(app.state.set));
    assert.deepEqual(designs(sets[1])[0], single.input);
    assert.equal(sets[1].buildUps[1].result.mould, version1.result.mould);
    assert.equal(app.savedSets().length, 2);
    const twice = app.cleanSet({ buildUps: [single, single] });
    assert.notEqual(...designs(twice).map(d => d.id));
    const refuse = (text, message) => assert.throws(() => app.importSets(text), message);
    refuse('{"layers": [', /not complete/);
    refuse('[]', /not an analysis/);
    refuse('null', /not an analysis/);
    refuse('{"buildUps":[]}', /not a set/);
    refuse('{"buildUps":[null]}', /not an analysis/);
    refuse('{"el":"wall"}', /not an analysis/);
    refuse('{"el":"constructor","layers":[]}', /not an analysis/);
    refuse('{"el":"wall","layers":[{"id":"<img src=x onerror=alert(1)>"}]}', /Unknown material/);
  },
  'build-ups are added, copied, renamed and removed, and undo brings them back'() {
    app.state.set = app.newSet(newDesign('w_solid9'), 'House');
    const { state } = app,
      names = () => state.set.buildUps.map(b => b.design.shortName);
    state.design.conditions.climate = 'Oslo';
    app.changeLabel('shortName', 'EW09');
    app.changeLabel('location', 'North');
    assert.equal(app.fullTitle(state.design), 'EW09 · North · ' + state.design.name);
    app.addConstruction('w_cav_block');
    assert.deepEqual([state.design.conditions.climate, state.design.location, names()], ['Oslo', '', ['EW09', 'EW10']]);
    app.duplicateBuildUp(0);
    assert.deepEqual([names(), state.set.current], [['EW09', 'EW11', 'EW10'], 1]);
    assert.equal(new Set(designs(state.set).map(d => d.id)).size, 3);
    app.showBuildUp(0);
    app.removeBuildUp(0);
    assert.deepEqual([names(), state.set.current], [['EW11', 'EW10'], 0]);
    app.undo();
    assert.deepEqual([names(), state.design.shortName], [['EW09', 'EW11', 'EW10'], 'EW09']);
    app.changeLabel('location', '');
    assert.equal(state.design.location, '');
  },
  'another construction keeps the id, location and short name'() {
    app.state.set = app.newSet({ ...newDesign('w_solid9'), location: 'North', shortName: 'EW1' });
    const { id } = app.state.design;
    app.commit(design => app.putConstruction(design, 'w_cav_block'));
    const { location, shortName, preset, id: after } = app.state.design;
    assert.deepEqual([after, location, shortName, preset], [id, 'North', 'EW1', 'w_cav_block']);
  },
  'a chimney stack counts on roofs only, and is judged on its own'() {
    const design = newDesign('l_chim'),
      analyse = () => {
        const input = app.engineInput(design, null, { years: 1 });
        return app.analysisOf(design, input, app.HX.assess(input));
      },
      place = ({ result }) => result.positions.find(p => p.kind === 'chimney');
    const sealed = analyse();
    assert.equal(app.placeName(place(sealed), design), 'where the chimney stack meets the ceiling');
    assert.ok(sealed.result.U > sealed.result.unbridgedU);
    changeSetting(design, 'chimney.type', 'outside');
    const cold = analyse();
    assert.ok(place(cold).maxFinalYear > place(sealed).maxFinalYear);
    assert.equal(cold.input.weakSpotFactor, sealed.input.weakSpotFactor);
    assert.ok(app.possibleFixes(cold).some(fix => fix.design.chimney.type === 'vented'));
    app.putConstruction(design, 'l_cold');
    assert.equal(design.chimney.type, 'none');
    const wall = newDesign('w_solid9');
    changeSetting(wall, 'chimney.type', 'outside');
    assert.deepEqual(app.engineInput(wall, null).bridges, []);
  },
  'layers swap places with their thickness'() {
    const design = newDesign('w_cav_block'),
      before = app.clone(design.layers),
      last = before.length - 1;
    app.swapLayers(design, 0, last);
    assert.deepEqual([design.layers[0], design.layers[last]], [before[last], before[0]]);
    assert.deepEqual(design.layers.slice(1, -1), before.slice(1, -1));
  },
  'analyses saved before version 14 become a set, once'() {
    app.store.set('sets', null);
    app.store.set('saved', [version1, { broken: true }]);
    app.adoptSingleAnalyses('test');
    app.adoptSingleAnalyses('test');
    const [set, ...others] = app.savedSets();
    assert.deepEqual([set.name, set.buildUps.length, others.length], ['Earlier analyses', 1, 0]);
    const design = cleanDesign(version1.input);
    assert.deepEqual([app.setAround(design).id, app.setAround(design).unsaved], [set.id, false]);
    design.layers[0].d += 1;
    const open = app.setAround(design);
    assert.deepEqual([open.buildUps[0].design, open.unsaved], [design, true]);
  },
  'a design is tested in four directions with two moisture loads, unless it makes no difference'() {
    const ids = design => app.casesOf(design).map(c => c.id),
      wall = newDesign('w_solid9');
    assert.deepEqual(ids(wall), [
      ...['N-normal', 'E-normal', 'S-normal', 'W-normal'],
      ...['N-high', 'E-high', 'S-high', 'W-high'],
    ]);
    for (const { design } of app.casesOf(wall)) assert.deepEqual(app.casesOf(design).length, 1);
    changeSetting(wall, 'conditions.directions', 'one');
    assert.deepEqual(ids(wall), ['SW-normal', 'SW-high']);
    changeSetting(wall, 'conditions.moistureLoads', 'normal');
    assert.deepEqual(ids(wall), ['SW-normal']);
    for (const id of ['f_warm', 's_timber']) assert.deepEqual(ids(newDesign(id)), ['any-normal', 'any-high']);
    const basement = newDesign('b_int');
    assert.deepEqual(ids(basement), ['cold-normal', 'deep-normal', 'cold-high', 'deep-high']);
    assert.equal(app.caseName(app.casesOf(basement)[0]), 'top of the wall, normal indoor moisture');
    for (const { place, design } of app.casesOf(basement)) assert.equal(app.engineInput(design, null).ground.place, place); // prettier-ignore
    changeSetting(basement, 'conditions.ground.place', 'deep');
    assert.deepEqual(ids(basement), ['deep-normal', 'deep-high']);
    basement.layers.shift();
    assert.deepEqual(ids(basement), ['any-normal', 'any-high']);
    const flat = newDesign('f_warm');
    changeSetting(flat, 'conditions.room', 'high');
    assert.deepEqual(ids(flat), ['any-normal']);
  },
  'soil belongs to floors on the ground and basement walls'() {
    const ground = design => app.engineInput(design, null).ground;
    for (const { id, element } of app.CONSTRUCTIONS) {
      const design = newDesign(id),
        onGround = ['floor', 'bwall'].includes(element);
      assert.equal(!!ground(design), onGround, id);
      assert.equal(app.lacksSoil(design), false, id);
    }
    // a file from before there was soil keeps its simple ground until the soil is added
    const { conditions, ...rest } = newDesign('b_int'),
      old = app.cleanDesign({
        ...rest,
        layers: rest.layers.slice(1),
        conditions: { ...conditions, ground: undefined },
      }),
      U = app.HX.steady(app.engineInput(old, null)).U;
    assert.ok(app.lacksSoil(old));
    assert.equal(ground(old), null);
    app.addSoil(old);
    assert.deepEqual(ground(old), { humidity: 0.99, depth: 2.4, area: 50, perimeter: 28, place: null });
    assert.equal(app.HX.steady(app.engineInput(old, null)).U, U);
    changeSetting(old, 'conditions.ground.depth', '1.2');
    changeSetting(old, 'conditions.ground.moisture', 'wet');
    assert.deepEqual(app.cleanDesign(app.clone(old)).conditions.ground, old.conditions.ground);
    assert.equal(ground(newDesign('g_slab')).depth, 0);
    const own = newDesign('g_slab');
    own.materials.u_1 = { id: 'u_1', name: 'Peat', rho: 500, k: 0.6, c: 3000, soil: 1 };
    own.layers[0].id = 'u_1';
    assert.ok(ground(app.cleanDesign(own)), 'soil of the user’s own');
  },
  'a high moisture load makes every room more humid, and a normal one leaves it alone'() {
    for (const room in SETTINGS['conditions.room'].choices) {
      const design = newDesign('w_solid9');
      changeSetting(design, 'conditions.room', room);
      const humidity = design => {
        const { lo, cls, G, rh, mode } = app.roomClimate(design);
        return { en: lo, class: cls, bal: G, const: rh }[mode];
      };
      const [normal, high] = ['N-normal', 'N-high'].map(id => app.casesOf(design).find(c => c.id === id)?.design);
      assert.deepEqual(app.roomClimate(normal), app.roomClimate(design), room);
      if (high) assert.ok(humidity(high) > humidity(normal), room);
      else assert.ok(['high', 'laundry'].includes(room), room);
    }
  },
  'condensation is counted by month, on the line with the higher risk'() {
    const day = (from, to, hours) => Array.from({ length: 365 }, (_, i) => (i >= from && i < to ? hours : 0)),
      place = (kind, wet, more) => ({ kind, left: 0, wet, RH: wet.map(h => 80 + h / 2), ...more }),
      result = (positions, studs) => ({
        design: newDesign('w_cav_block'),
        result: { startMonth: 0, positions, studs },
      }),
      surface = place('surface', day(0, 0, 0)),
      plain = place('interface', day(0, 31, 10)),
      hidden = place('interface', day(0, 365, 24), { right: 1, info: true }),
      corner = place('junction', day(334, 365, 24)),
      studs = { wettest: place('studFace', day(0, 59, 10)), places: [surface, place('studSurface', surface.wet)] };
    const alone = app.condensationOf(result([plain, hidden, surface, corner], null));
    assert.equal(alone.line, 'between');
    assert.deepEqual([alone.between.likelyMonths, alone.between.worst.total], [1, 310]);
    assert.deepEqual(app.monthRanges(alone.shown.likely), 'December to January');
    const both = app.condensationOf(result([plain, surface, corner], studs));
    assert.equal(both.line, 'beside');
    assert.deepEqual([both.beside.likelyMonths, both.shown.likelyMonths], [2, 3]);
    const drier = { ...studs, wettest: place('studFace', day(0, 31, 1)) };
    assert.equal(app.condensationOf(result([plain, surface], drier)).line, 'between');
    assert.equal(app.monthRanges([...'100001100000'].map(Number)), 'January, and June to July');
  },
  'the months of condensation agree with a verdict of water in the insulation'() {
    // PIR between felt and polythene under a concrete deck, which room air leaks into: only the felt is wet
    const roof = newDesign('f_warm_sp');
    roof.layers = [['bit', 8], ['pir_g', 150], ['vcl_pe25', 0], ['conc_r', 193], ['air', 45], ['vcl_hv', 0], ['gyp', 15]].map(([id, d]) => ({ id, d })); // prettier-ignore
    roof.conditions.airtightness = 10;
    const input = app.engineInput(roof, null, { years: 2 }),
      analysis = app.analysisOf(roof, input, app.HX.assess(input)),
      { between } = app.condensationOf(analysis);
    assert.equal(analysis.judgement.headline, 'Water collects in the insulation');
    // the deck dries while the insulation gets wetter
    const valueOf = kind => analysis.judgement.checks.find(c => c.kind === kind).value;
    assert.match(valueOf('wetInsulation'), /g\/m², rising by \d/);
    assert.match(valueOf('balance'), /^Falling by \d/);
    assert.ok(between.likelyMonths > 5, `${between.likelyMonths} months`);
    assert.deepEqual([between.worst.position.left, between.worst.position.right], [0, 1]);
    // sealed polythene lets as little room air past it as a building with q50 = 0.6. Above the insulation it does nothing
    const water = change => {
      const next = app.clone(roof);
      change(next);
      const { layerWater } = app.HX.assess(app.engineInput(app.cleanDesign(next), null, { years: 2 }));
      return Math.max(...layerWater.find((_, i) => next.layers[i].id === 'pir_g'));
    };
    const open = water(() => {}),
      sealed = water(next => app.changeLayer(next, 2, 'sealed', true));
    assert.ok(sealed < open / 3, `${open} and ${sealed}`);
    assert.equal(
      sealed,
      water(next => (next.conditions.airtightness = 0.6)),
    );
    assert.ok(water(next => next.layers.splice(1, 0, { id: 'dpm', d: 0, sealed: 1 })) > open * 0.9);
    const fix = app.possibleFixes(analysis).find(f => f.title === 'Seal the membrane airtight');
    assert.deepEqual(fix.design.layers.map(l => l.sealed).filter(Boolean), [1]); // prettier-ignore
  },
  'a simulation goes on while insulation gains water, and says so if it still does at the end'() {
    // the water of the whole cold store wall settles after 3 years, but its insulation gains about 11 g/m2 every year
    const wall = newDesign('c_cold'),
      input = app.engineInput(wall),
      result = app.HX.assess(input),
      { judgement } = app.analysisOf(wall, input, result),
      check = kind => judgement.checks.find(c => c.kind === kind);
    assert.equal(result.years, 10);
    assert.equal(judgement.headline, 'The insulation is still getting wetter');
    assert.equal(check('wetInsulation').status, 'warn');
    assert.match(check('wetInsulation').value, /^1\d\d g\/m², rising by 1\d g/);
    assert.equal(check('balance').status, 'ok');
    assert.match(check('balance').value, /^Still rising slowly, by \d/);
  },
  'months of the simulation add up to its days'() {
    const design = newDesign('w_new_part'),
      result = app.HX.assess(app.engineInput(design, null, { years: 1 })),
      { byMonth, room, positions } = result,
      january = room.T.slice(92, 123); // the simulation starts in October
    assert.ok(Math.abs(byMonth[0].air.Ti - january.reduce((a, b) => a + b) / 31) < 1e-6);
    for (const { T, p } of byMonth)
      T.forEach((t, i) => assert.ok(p[i] > 0 && p[i] < app.HX.psat(t) * 1.1, 'vapour pressure is out of range'));
    for (const { wet, RH } of positions)
      wet.forEach((hours, i) => assert.ok(hours < 24 || RH[i] > 99, 'a saturated day is not humid'));
  },
  'a suggested change is made to the design in use, not to the tested case'() {
    const design = newDesign('w_solid9'),
      worst = app.casesOf(design).find(c => c.id === 'N-high').design,
      input = app.engineInput(worst, null, { years: 1 }),
      fixes = app.possibleFixes(app.analysisOf(worst, input, app.HX.assess(input)));
    for (const fix of fixes) {
      const changed = app.clone(design);
      fix.apply(changed);
      assert.deepEqual([changed.conditions.orientation, changed.conditions.directions], ['SW', 'four'], fix.title);
      assert.deepEqual(changed.layers, fix.design.layers, fix.title);
    }
  },
  'undo and redo'() {
    app.state.set = app.newSet(newDesign('w_solid9'));
    const thickness = () => app.state.design.layers[0].d,
      before = thickness();
    app.commit(design => app.changeLayer(design, 0, 'd', '300'));
    assert.equal(thickness(), 300);
    app.undo();
    assert.equal(thickness(), before);
    app.redo();
    assert.equal(thickness(), 300);
  },
  'the guided setup leaves the design in use alone'() {
    const design = newDesign('w_solid9'),
      before = app.clone(design),
      draft = app.startSetup(design);
    for (const goal in app.GOALS) app.chooseGoal(draft, goal, design);
    app.chooseElement(draft, 'wall');
    app.chooseConstruction(draft, 'w_cav_block');
    for (const where in app.ADDED_INSULATION) {
      app.chooseAddedInsulation(draft, where);
      assert.deepEqual(cleanDesign(app.clone(draft.design)), draft.design, where);
    }
    assert.deepEqual(design, before);
  },
  'versions of one layer'() {
    const design = newDesign('w_iwi_mwn'),
      before = app.clone(design),
      edit = change => app.changeComparison(design, change),
      wool = app.comparisonOf(design).layer;
    assert.ok(MATERIALS[design.layers[wool].id].ins, 'the insulation is offered first');
    edit(c => app.addOptions(c, design, ['pir_f', 'pir_f', design.layers[wool].id, 'vcl_hv', app.NO_LAYER]));
    let { options } = app.comparisonOf(design);
    assert.deepEqual(options, [{ id: 'pir_f', d: 75 }, { id: 'vcl_hv', d: 0 }, { id: 'none', d: 0 }]); // prettier-ignore
    edit(c => app.repeatOption(c, 0));
    edit(c => app.matchThickness(c, design, 'resistance'));
    options = app.comparisonOf(design).options;
    assert.deepEqual([options[0].d, options[1].d], [50, 50]); // 75 mm / 0.035 x 0.022, rounded up to 5 mm
    edit(c => void c.options.splice(1, 1));
    for (const { design: version, index } of app.versionsOf(design)) {
      assert.deepEqual(cleanDesign(app.clone(version)), version);
      assert.equal(version.layers.length, design.layers.length - (index === 2 ? 1 : 0));
      const others = d => d.layers.filter(({ id }) => ![...options.map(o => o.id), 'mw35'].includes(id));
      assert.deepEqual(others(version), others(design));
    }
    assert.deepEqual(design, before);
    edit(c => app.addOptions(c, design, Object.keys(MATERIALS)));
    assert.equal(app.comparisonOf(design).options.length, app.MAX_OPTIONS);
  },
  'a comparison follows the design'() {
    const design = newDesign('w_cav_block'),
      layer = 2;
    app.changeComparison(design, () => ({ layer, now: { id: design.layers[layer].id, d: design.layers[layer].d }, options: [{ id: 'aac600', d: 100 }] })); // prettier-ignore
    const used = app.withOption(design, layer, { id: 'aac600', d: 100 });
    assert.deepEqual(app.comparisonOf(used).options, [{ id: 'block_med', d: 100 }]); // changes places
    assert.deepEqual(app.comparisonOf(design).options, [{ id: 'aac600', d: 100 }]); // after an undo
    const moved = app.clone(design);
    app.swapLayers(moved, 2, 3);
    assert.equal(app.comparisonOf(moved).layer, 3);
    const gone = app.withOption(design, layer, { id: app.NO_LAYER, d: 0 });
    assert.deepEqual(app.comparisonOf(gone).options, []);
  },
  'every suggested change is a valid design'() {
    for (const id of ['w_iwi_wf', 'w_solid13', 'w_wp_part', 'w_hh_conc', 'l_cold', 'l_chim', 'c_pool']) {
      const design = newDesign(id),
        input = app.engineInput(design, null, { years: 1 }),
        fixes = app.possibleFixes(app.analysisOf(design, input, app.HX.assess(input)));
      assert.ok(fixes.length, id);
      for (const fix of fixes) assert.deepEqual(cleanDesign(app.clone(fix.design)), fix.design, `${id}: ${fix.title}`);
    }
  },
};
runChecks(CHECKS, process.argv[2]);
