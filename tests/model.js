// Designs, settings, imports and the guided setup, without a page. Usage: node tests/model.js [part of a check's name]
const assert = require('assert');
const { runChecks } = require('./check.js');
const app = require('./load.js');
const { MATERIALS, CONSTRUCTIONS, SETTINGS, newDesign, cleanDesign, changeSetting, getPath } = app;

const version1 = require('./data/version-1.json');
const numberSettings = Object.keys(SETTINGS).filter(path => SETTINGS[path].max != null);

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
      orientation: 'N',
      tilt: 90,
      colour: 'dark',
      exposure: 'severe',
      drivingRain: 'full',
      coating: 'paint',
      rainLeak: 1,
      room: 'household',
      roomTemperature: 18,
      roomHumidity: 50,
      household: { people: 6, floorArea: 120, laundryLoads: 7, gasCooking: 1, airChanges: 0.8 },
      finish: 'vinyl',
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
  },
  'import and export keep the design, and hostile files are refused'() {
    app.state.design = newDesign('w_hh_conc');
    const record = app.recordOf(app.state.design, 'test');
    assert.equal(app.importAnalyses(JSON.stringify([record, version1])), 2);
    assert.deepEqual(app.state.design, record.input);
    assert.deepEqual(
      app
        .savedAnalyses()
        .map(saved => saved.id)
        .sort(),
      [record.id, version1.id].sort(),
    );
    const refuse = (text, message) => assert.throws(() => app.importAnalyses(text), message);
    refuse('{"layers": [', /not complete/);
    refuse('[]', /not an analysis/);
    refuse('null', /not an analysis/);
    refuse('{"el":"wall"}', /not an analysis/);
    refuse('{"el":"constructor","layers":[]}', /not an analysis/);
    refuse('{"el":"wall","layers":[{"id":"<img src=x onerror=alert(1)>"}]}', /Unknown material/);
  },
  'undo and redo'() {
    app.state.design = newDesign('w_solid9');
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
  'every suggested change is a valid design'() {
    for (const id of ['w_iwi_wf', 'w_solid13', 'w_wp_part', 'w_hh_conc', 'l_cold', 'c_pool']) {
      const design = newDesign(id),
        input = app.engineInput(design, null, { years: 1 }),
        fixes = app.possibleFixes(app.analysisOf(design, input, app.HX.assess(input)));
      assert.ok(fixes.length, id);
      for (const fix of fixes) assert.deepEqual(cleanDesign(app.clone(fix.design)), fix.design, `${id}: ${fix.title}`);
    }
  },
};
runChecks(CHECKS, process.argv[2]);
