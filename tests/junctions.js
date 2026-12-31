// Heat loss of junctions against published figures, and the junctions of a set. No page.
// Usage: node tests/junctions.js [part of a check's name]
const assert = require('assert');
const { runChecks } = require('./check.js');
const app = require('./load.js');
const { HX, CONSTRUCTIONS, JUNCTION_TYPES, JUNCTION_SETTINGS, state } = app;

state.set = app.newSet(app.newDesign('w_new_full'), 'House');
const asDrawn = (p, q) => [p, q];
const solve = (rectangles, ps, qs, filmOf) =>
  HX.solvePlane({ ps, qs, place: asDrawn, ...HX.paintCells(ps, qs, rectangles) }, filmOf);
const nearest = (lines, x) => {
  const i = lines.findIndex(line => Math.abs(line - x) < 1e-7);
  assert.ok(i >= 0, `no line at ${x}`);
  return i;
};
const even = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const near = (value, reference, limit, what) =>
  assert.ok(Math.abs(value - reference) <= limit, `${what}: ${value} instead of ${reference}`);

const usual = (type, wall = 'w_new_full', other = null, options = {}) => ({
  id: 'test1',
  type,
  name: '',
  wall: 'preset:' + wall,
  other: other && 'preset:' + other,
  length: null,
  options,
});
const calculate = (...args) => HX.junction(app.junctionInput(app.junctionContext(usual(...args))));
const OTHERS = { floor: 'g_slab', susp: 's_beam', loft: 'l_cold_br', pitch: 'r_raft_pir', flat: 'f_warm' };
// Every type, with each kind of floor or roof that it can have
const everyJunction = Object.entries(JUNCTION_TYPES).flatMap(([type, { other }]) =>
  other ? other.map(element => [type, OTHERS[element]]) : [[type, null]],
);

// ---------- drawings ----------
const page = { title: 'Test', colourOf: () => '#ffffff', app: 'test' };
const throughFile = drawing => JSON.parse(JSON.stringify(drawing));
// Shapes of a junction for the engine after a change to its drawing
function edited(context, change) {
  const drawing = throughFile(app.drawingOf(context, page));
  change(drawing);
  return app.readDrawing(drawing).shapes.map(({ material, points }) => ({ ...material, points }));
}
// From 20 mm to 40 mm on the reveal of a window head
function thickerLining({ objects }) {
  for (const o of objects) {
    if (o.type?.startsWith('Rigid insulation')) o.points = o.points.map(([x, y]) => [x, y < -5 ? -40 : y]);
    if (o.type?.startsWith('Plasterboard')) o.points = o.points.map(([x, y]) => [x, y - 20]);
  }
}

const CHECKS = {
  'BS EN ISO 10211 case 1, half a square column'() {
    const reference = [
        [9.7, 13.4, 14.7, 15.1],
        [5.3, 8.6, 10.3, 10.8],
        [3.2, 5.6, 7.0, 7.5],
        [2.0, 3.6, 4.7, 5.0],
        [1.3, 2.3, 3.0, 3.2],
        [0.7, 1.4, 1.8, 1.9],
        [0.3, 0.6, 0.8, 0.9],
      ],
      ps = [-0.1, ...even(0, 1, 40)],
      qs = [-0.1, ...even(0, 2, 80), 2.1],
      { T } = solve(
        [
          { p: [-1, 9], q: [-1, 9], part: { air: 0 } },
          { p: [0, 1], q: [2, 9], part: { air: 1 } },
          { p: [0, 1], q: [0, 2], part: { k: 1 } },
        ],
        ps,
        qs,
        () => 1e-7,
      );
    reference.forEach((row, r) =>
      row.forEach((expected, c) => {
        const node = nearest(ps, (c + 1) / 4) * qs.length + nearest(qs, 2 - (r + 1) / 4);
        near(20 * T[node], expected, 0.1, `row ${r + 1}, column ${c + 1}`);
      }),
    );
    return '28 of 28 temperatures within 0.1 °C';
  },
  'BS EN ISO 10211 case 2, a metal bridge through insulation'() {
    const lines = anchors => HX.gradedLines(anchors, 0.002, 1.4),
      ps = lines([0, 0.0015, 0.015, 0.5]),
      qs = lines([-0.01, 0, 0.006, 0.011, 0.0125, 0.046, 0.0475, 0.0575]),
      [aluminium, wood] = [{ k: 230 }, { k: 0.12 }],
      { T, surfaces } = solve(
        [
          { p: [0, 1], q: [-1, 1], part: { air: 0 } },
          { p: [0, 1], q: [0.0475, 1], part: { air: 1 } },
          { p: [0, 1], q: [0, 0.006], part: { k: 1.15 } },
          { p: [0, 1], q: [0.006, 0.046], part: { k: 0.029 } },
          { p: [0, 0.015], q: [0.006, 0.011], part: wood },
          { p: [0, 0.015], q: [0.011, 0.0125], part: aluminium },
          { p: [0, 0.0015], q: [0.0125, 0.046], part: aluminium },
          { p: [0, 1], q: [0.046, 0.0475], part: aluminium },
        ],
        ps,
        qs,
        ({ air }) => (air ? 0.11 : 0.06),
      ),
      flow = 20 * surfaces.filter(s => s.air.air).reduce((sum, s) => sum + s.flow, 0),
      points = [
        ['A', 0, 0, 7.1],
        ['B', 0.5, 0, 0.8],
        ['C', 0, 0.006, 7.9],
        ['D', 0.015, 0.006, 6.3],
        ['E', 0.5, 0.006, 0.8],
        ['F', 0, 0.011, 16.4],
        ['G', 0.015, 0.011, 16.3],
        ['H', 0, 0.0475, 16.8],
        ['I', 0.5, 0.0475, 18.3],
      ];
    near(flow, 9.5, 0.1, 'heat flow');
    for (const [name, p, q, expected] of points)
      near(20 * T[nearest(ps, p) * qs.length + nearest(qs, q)], expected, 0.1, name);
    return `${flow.toFixed(2)} W/m, 9 of 9 temperatures within 0.1 °C`;
  },
  // psi / k = -2 J / pi, from a conformal map of a bent strip of one material without surface resistance
  'a corner of one material at any angle, against the exact solution'() {
    const input = app.junctionInput(app.junctionContext(usual('corner_out', 'w_solid9'))),
      [brick] = input.wall.layers,
      k = 0.001,
      found = [];
    input.wall.layers = [{ ...brick, d: 300, m: { ...brick.m, k } }];
    for (const [angle, exact] of [
      [60, 0.683],
      [90, 0.559],
      [120, 0.411],
      [135, 0.325],
    ]) {
      // prettier-ignore
      const { psi } = HX.junction({ ...input, options: { ...input.options, angle } });
      near(psi / k, exact, 0.02, `${angle}°`);
      found.push(`${angle}° ${(psi / k).toFixed(3)}`);
    }
    return found.join(', ');
  },
  // two ways of slanting the layers: a roof slope that leans, and walls at an angle
  'a dormer roof against a slope is an inward corner, at any slope'() {
    const [brick] = app.junctionInput(app.junctionContext(usual('corner_in', 'w_solid9'))).wall.layers,
      solid = design => ({ ...design, layers: [{ ...brick, d: 300, m: { ...brick.m, k: 0.001 } }] }),
      found = [];
    for (const slope of [30, 45, 70, 85]) {
      const dormer = app.junctionInput(app.junctionContext(usual('dormer_roof', 'r_raft_pir', 'f_warm', { slope }))),
        corner = app.junctionInput(app.junctionContext(usual('corner_in', 'w_solid9', null, { angle: 180 - slope }))),
        a = HX.junction({ ...dormer, wall: solid(dormer.wall), other: solid(dormer.other) }),
        b = HX.junction({ ...corner, wall: solid(corner.wall) });
      near(a.psi / b.psi, 1, 0.02, `${slope}°`);
      near(a.psiExternal / b.psiExternal, 1, 0.02, `${slope}°, outside`);
      found.push(`${slope}° ${(a.psi / b.psi).toFixed(3)}`);
    }
    return `ψ of one over the other: ${found.join(', ')}`;
  },
  'every junction of different walls gives a sound result'() {
    let most = 0,
      count = 0;
    const walls = ['w_new_full', 'w_solid9', 'w_iwi_wf', 'w_ewi_eps', 'w_tf_brick', 'w_lsf', 'w_sip'],
      slopes = ['r_raft_pir', 'r_warm', 'r_metal', 'r_thatch'];
    for (const [type, other] of everyJunction)
      for (const wall of JUNCTION_TYPES[type].wall ? slopes : walls) {
        count++;
        const name = [type, wall, other].join(' '),
          { psi, psiExternal, factor, factorUsual, plainFactor, change, settled, climate } = calculate(type, wall, other); // prettier-ignore
        assert.ok([psi, psiExternal, factorUsual, climate.needed].every(Number.isFinite), `${name}: not a number`);
        assert.ok(psi > -1 && psi < 2, `${name}: psi ${psi}`);
        assert.ok(factor > 0.1 && factor < 1 && factor <= plainFactor + 0.02, `${name}: factor ${factor}`);
        assert.ok(settled, `${name}: a finer grid still changes psi by ${change}`);
        most = Math.max(most, Math.abs(change));
      }
    return `${count} junctions, a finer grid changes psi by up to ${most.toFixed(4)} W/mK`;
  },
  'every wall and roof of the library can form a junction'() {
    const typeOf = { wall: 'corner_out', floor: 'foot', susp: 'foot', loft: 'eaves', pitch: 'eaves', flat: 'parapet' };
    let count = 0;
    for (const { id, element } of CONSTRUCTIONS) {
      if (!typeOf[element]) continue;
      const result = element === 'wall' ? calculate('corner_out', id) : calculate(typeOf[element], 'w_new_full', id);
      assert.ok(Number.isFinite(result.psi) && result.factor > 0 && result.factor < 1, id);
      count++;
    }
    return `${count} constructions`;
  },
  'changes to a detail have the effect they should'() {
    const psi = (...args) => calculate(...args).psi;
    assert.ok(psi('head', undefined, null, { lintel: 'split' }) < 0.2 * psi('head', undefined, null, { lintel: 'steel' })); // prettier-ignore
    assert.ok(psi('storey', undefined, null, { floorEdge: 'balcony', floorKind: 'slab' }) > 2 * psi('storey', undefined, null, { floorEdge: 'balcony_break', floorKind: 'slab' })); // prettier-ignore
    assert.ok(psi('foot', 'w_ewi_eps', 'g_slab', { below: 500 }) < psi('foot', 'w_ewi_eps', 'g_slab', { below: 0 }));
    assert.ok(psi('jamb', 'w_iwi_wf', null, { lining: 25 }) < psi('jamb', 'w_iwi_wf', null, { lining: 0 }));
    assert.ok(psi('mansard', undefined, 'r_raft_pir', { gutterInsulation: 150 }) < psi('mansard', undefined, 'r_raft_pir', { gutterInsulation: 0 })); // prettier-ignore
    assert.ok(psi('terrace', undefined, 'f_warm', { wallBase: 'inner' }) < psi('terrace', undefined, 'f_warm', { wallBase: 'whole' })); // prettier-ignore
    const [out, inward] = [calculate('corner_out'), calculate('corner_in')];
    assert.ok(out.psi > 0 && inward.psi < 0 && out.psiExternal < 0 && inward.psiExternal > 0);
  },
  'a new junction takes the build-ups of the set that suit it'() {
    const { set } = state,
      sidesOf = type => {
        const { wall, other } = app.newJunction(type);
        return [wall, other].map(ref => ref && app.junctionContext({ ...usual(type), wall, other })[ref === wall ? 'wallDesign' : 'otherDesign'].preset); // prettier-ignore
      };
    state.set = app.newSet(app.newDesign('w_solid9'), 'House');
    assert.deepEqual(sidesOf('dormer_cheek'), ['w_tf_clad', 'r_raft_pir'], 'a solid wall is no dormer cheek');
    assert.deepEqual(sidesOf('dormer_roof'), ['r_raft_pir', 'f_warm']);
    assert.deepEqual(sidesOf('mansard'), ['w_solid9', 'r_raft_pir']);
    state.set = app.newSet(app.newDesign('w_tf_pir'), 'House');
    assert.deepEqual(sidesOf('dormer_cheek'), ['w_tf_pir', 'r_raft_pir']);
    state.set = set;
  },
  'junctions are kept with their set, and faulty ones are repaired'() {
    app.addJunctions(['head', 'foot']);
    app.changeJunction('lintel', 'steel');
    app.changeJunction('length', '12.5');
    const record = app.setRecordOf(state.set),
      cleaned = app.cleanSet(JSON.parse(JSON.stringify(record)));
    assert.deepEqual(cleaned.junctions, state.set.junctions);
    assert.equal(cleaned.junctions[0].length, 12.5);
    app.undo();
    assert.equal(state.set.junctions[0].length, null);

    const [only, ...more] = app.cleanJunctions([
      null,
      { type: 'constructor' },
      { type: 'jamb', id: '<b>', name: ' x '.repeat(200), wall: '"><script>', length: -5, options: { setback: 1e9, frame: 'toString', angle: 'x', other: 1 } }, // prettier-ignore
    ]);
    assert.equal(more.length, 0);
    assert.match(only.id, /^[\w-]+$/);
    assert.equal(only.wall, '');
    assert.equal(only.length, 0);
    assert.deepEqual(only.options, { setback: JUNCTION_SETTINGS.setback.max });
    assert.ok(app.junctionContext(only).wallDesign, 'no wall takes the place of the missing one');
    assert.deepEqual(app.cleanJunctions('x'), []);
  },
  'a junction comes back from a drawing with the same result'() {
    let count = 0,
      most = 0;
    for (const wall of ['w_new_full', 'w_iwi_wf', 'w_tf_brick', 'w_lsf'])
      for (const [type, other] of everyJunction) {
        const context = app.junctionContext(usual(type, wall, other)),
          input = app.junctionInput(context);
        if (!HX.junctionShapes(input)) continue;
        const { shapes, unknown } = app.readDrawing(throughFile(app.drawingOf(context, page))),
          drawing = shapes.map(({ material, points }) => ({ ...material, points })),
          [before, after] = [HX.junction(input), HX.junction({ ...input, drawing })],
          name = [type, wall, other].join(' ');
        assert.deepEqual(unknown, [], name);
        assert.deepEqual(after.gaps, [], name);
        near(after.psi, before.psi, 0.0025, name);
        near(after.factor, before.factor, 0.005, name);
        most = Math.max(most, Math.abs(after.psi - before.psi));
        count++;
      }
    return `${count} junctions, psi within ${most.toFixed(4)} W/mK`;
  },
  'a changed drawing gives what the same change of a setting gives'() {
    const context = app.junctionContext(usual('head', 'w_iwi_wf')),
      thicker = calculate('head', 'w_iwi_wf', null, { lining: 40 }),
      { psi, factor } = HX.junction({ ...app.junctionInput(context), drawing: edited(context, thickerLining) });
    near(psi, thicker.psi, 0.001, 'psi');
    near(factor, thicker.factor, 0.002, 'factor');
  },
  'every shape of a drawing can be moved and copied'() {
    const refused = [];
    let count = 0;
    for (const wall of ['w_new_full', 'w_iwi_wf'])
      for (const [type, other] of everyJunction) {
        const input = app.junctionInput(app.junctionContext(usual(type, wall, other))),
          shapes = HX.junctionShapes(input)?.shapes ?? [];
        for (const [n, shape] of shapes.entries())
          for (const by of [
            [0, 20],
            [0, -20],
            [20, 0],
            [-60, 40],
          ]) {
            // prettier-ignore
            const moved = { ...shape, points: shape.points.map((v, i) => v + by[i % 2]) };
            for (const drawing of [shapes.with(n, moved), [...shapes, moved]])
              try {
                count++;
                HX.checkJunctionDrawing({ ...input, drawing });
              } catch (error) {
                refused.push([shape.cat, error.message]);
              }
          }
      }
    // only a hole through the wall is refused
    assert.ok(
      refused.every(([, message]) => /joins the room to the outdoor air/.test(message)),
      String(refused),
    );
    assert.ok(refused.length < count / 50, `${refused.length} of ${count} are refused`);

    const context = app.junctionContext(usual('head', 'w_iwi_wf')),
      input = app.junctionInput(context),
      after = change => HX.junction({ ...input, drawing: edited(context, change) }),
      move = (name, [dx, dy]) => d => d.objects.filter(o => o.type?.startsWith(name)).forEach(o => (o.points = o.points.map(([x, y]) => [x + dx, y + dy]))), // prettier-ignore
      usually = after(() => {});
    assert.deepEqual(usually.steps, []);
    // a layer that is moved along the wall still goes on beyond the frame
    const down = after(move('Wood fibre', [0, -20]));
    assert.deepEqual([down.steps, down.gaps], [[], []]);
    // one that is moved out of its plane makes a step, which is told
    const aside = after(move('Wood fibre', [-20, 0]));
    assert.deepEqual(aside.steps, ['top']);
    assert.ok(Math.abs(aside.psi - usually.psi) < 0.2);
    // a frame of another height has another loss of its own
    const framed = app.junctionInput(app.junctionContext(usual('head', 'w_iwi_wf', null, { frame: 'timber' }))),
      { shapes } = HX.junctionShapes(framed),
      shorter = shapes.map(s => (s.cat === 'Frame' ? { ...s, points: s.points.map(v => (v === -100 ? -80 : v)) } : s)),
      { psi, flanks } = HX.junction({ ...framed, drawing: shorter });
    near(flanks.find(f => f.of === 'frame').length, 0.08, 1e-6, 'height of the frame');
    near(psi, HX.junction(framed).psi, 0.02, 'psi with a shorter frame');
  },
  'drawings that cannot be calculated are refused with a reason'() {
    const context = app.junctionContext(usual('head', 'w_iwi_wf')),
      input = app.junctionInput(context),
      check = change => HX.checkJunctionDrawing({ ...input, drawing: edited(context, change) }),
      isWall = o => o.kind === 'poly' && o.points.some(([, y]) => y > 400);
    check(() => {});
    // a slot through the whole wall
    assert.throws(() => check(d => {
      for (const o of d.objects.filter(isWall)) {
        const xs = o.points.map(([x]) => x);
        o.points = o.points.map(([x, y]) => [x, Math.max(y, 250)]);
        d.objects.push({ ...o, id: 900 + o.id, points: [[Math.min(...xs), 0], [Math.max(...xs), 0], [Math.max(...xs), 230], [Math.min(...xs), 230]] }); // prettier-ignore
      }
    }), /joins the room to the outdoor air/); // prettier-ignore
    // a closed gap counts as still air
    const { gaps } = HX.junction({ ...input, drawing: edited(context, d => {
      const brick = d.objects.find(o => o.type?.startsWith('Old solid brick'));
      brick.points = [[-90, 450], [-305, 450], [-305, 0], [-190, 0], [-190, 235], [-90, 235]];
    }) }); // prettier-ignore
    assert.deepEqual(gaps, [[100, 20]]);

    const file = change => {
      const drawing = throughFile(app.drawingOf(context, page));
      change(drawing);
      return app.readDrawing(drawing);
    };
    assert.throws(() => file(d => (d.objects[0].points[0][0] += 30)), /sloping or curved/);
    assert.throws(() => file(d => (d.format = 'x')), /not a drawing/);
    assert.throws(() => file(d => (d.version = 7)), /older basilcad/);
    assert.throws(() => file(d => (d.objects = [])), /no closed shapes/);
    assert.throws(() => app.readDrawing(null), /not a drawing/);
    const { shapes, unknown } = file(d => {
      d.objects[0].type = 'Cork board, λ 0,04';
      d.objects[1].type = 'Mystery';
      d.objects[2].type = 'XPS';
      d.objects[3].points = [[0, 0], [90, 0], [90, 90], [0, 90], [0, 0], [30, 30], [30, 60], [60, 60], [60, 30], [30, 30]]; // prettier-ignore
    });
    assert.deepEqual([shapes[0].material.name, shapes[0].material.k], ['Cork board', 0.04]);
    assert.equal(shapes[2].material.k, 0.034);
    assert.deepEqual(unknown, ['Mystery']);
    assert.equal(shapes[3].points.length, 20, 'a hole joined by a line that runs there and back');
    // the material tag of basilcad counts before the type
    const tagged = file(d => {
      Object.assign(d.objects[0], {
        type: 'Mystery',
        tags: { material: { name: 'Hemp mix', k: 0.09, cat: 'Boards' } },
      });
      d.objects[1].tags = { material: { name: 'Glass, left out of the calculation', k: null, cat: 'Pane' } };
      d.objects[2].tags = { material: 'x' };
    });
    assert.deepEqual(tagged.shapes.slice(0, 2).map(s => [s.material.name, s.material.k]), [['Hemp mix', 0.09], ['Glass, left out of the calculation', null]]); // prettier-ignore
    assert.deepEqual([tagged.shapes[0].typeName, tagged.unknown], ['Hemp mix, λ 0.09', []]);
  },
  'a drawing belongs to its junction, survives saving and can be undone'() {
    state.set = app.newSet(app.newDesign('w_iwi_wf'), 'House');
    app.addJunctions(['foot', 'head']);
    state.junction = 1;
    const reading = () => {
      const drawing = app.drawingOf(app.junctionContext(app.currentJunction()), page);
      thickerLining(drawing);
      return app.readDrawing(throughFile(drawing));
    };
    const read = reading();
    state.junction = 0;
    app.putDrawing(read);
    assert.equal(state.junction, 1);
    const [foot, head] = state.set.junctions;
    assert.ok(!foot.drawing && head.drawing);
    const cleaned = app.cleanSet(JSON.parse(JSON.stringify(app.setRecordOf(state.set))));
    assert.deepEqual(cleaned.junctions, state.set.junctions);
    // it starts the next drawing
    assert.deepEqual(app.readDrawing(throughFile(app.drawingOf(app.junctionContext(head), page))).shapes.map(s => s.points), head.drawing.shapes.map(s => s.points)); // prettier-ignore
    app.undo();
    assert.equal(state.set.junctions[1].drawing, null);
    state.junction = 0;
    assert.throws(() => app.putDrawing({ ...read, junction: 'elsewhere' }), /another kind of junction/);
    assert.equal(app.cleanJunctions([{ type: 'head', drawing: { shapes: [{ k: -1, points: [0, 0, 1, 0, 1, 1] }, { k: 1, points: ['x'] }, null] } }])[0].drawing, null); // prettier-ignore
  },
  'a detail drawn from scratch gives what the same junction gives'() {
    for (const wall of ['w_new_full', 'w_cav_block'])
      for (const [type, other] of [['corner_out'], ['corner_in'], ['eaves', 'f_warm'], ['parapet', 'f_warm']]) {
        const input = app.junctionInput(app.junctionContext(usual(type, wall, other))),
          { shapes, air } = HX.junctionShapes(input),
          detail = { ...input, shapes, plan: type.startsWith('corner'), airs: [] };
        detail.airs = air.filter(a => a.air).map(({ at }) => ({ at, kind: 'room' }));
        const found = HX.detail(detail),
          expected = HX.junction(input);
        near(found.psi, expected.psi, 0.005, `${wall} ${type}`);
        near(found.factor, expected.factor, 0.015, `${wall} ${type}, factor`);
      }
  },
  'details with sloping and curved shapes'() {
    const LAYERS = [
        ['Plasterboard', 13, 0.21],
        ['Block', 100, 0.5],
        ['Wool', 100, 0.035],
        ['Brick', 103, 0.77],
      ], // from the room
      { wall } = app.junctionInput(app.junctionContext(usual('corner_out', 'w_new_full'))),
      detailOf = (layers, face, at) => {
        let depth = 0;
        const shapes = layers.map(([name, d, k]) => {
          const points = [...face(depth), ...face((depth += d)).reverse()].flat();
          return { name, k, cat: 'Boards', points };
        });
        return HX.detail({ shapes, plan: true, wall, airs: [{ at, kind: 'room' }] });
      },
      turnOf = angle => ((180 - angle) * Math.PI) / 180,
      along = (d, turn, length) => [d[0] + Math.sin(turn) * length, d[1] + Math.cos(turn) * length];

    // two walls at an angle against the corner of the same angle on the Junctions page
    const input = app.junctionInput(app.junctionContext(usual('corner_out', 'w_new_full'))),
      list = HX.elementOf(input.wall).list.map(({ material, from, to }) => [material.name, (to - from) * 1000, material.k]); // prettier-ignore
    for (const angle of [100, 135]) {
      const turn = turnOf(angle),
        face = d => [[-d, -900], [-d, d * Math.tan(turn / 2)], along([-d * Math.cos(turn), d * Math.sin(turn)], turn, 900)], // prettier-ignore
        found = detailOf(list, face, [200, -300]),
        expected = HX.junction({ ...input, options: { ...input.options, angle } });
      near(found.psi, expected.psi, 0.001, `corner of ${angle}°`);
      near(found.factor, expected.factor, 0.005, `corner of ${angle}°, factor`);
    }

    // a quarter of a round wall between straight ones, against the formula for a pipe
    const RADIUS = 1000,
      quarter = Math.PI / 2,
      face = d => {
        const r = RADIUS + d,
          bend = Array.from({ length: 33 }, (_, n) => [-r * Math.cos((quarter * n) / 32), r * Math.sin((quarter * n) / 32)]); // prettier-ignore
        return [[-r, -800], ...bend, [800, r]];
      };
    let r = RADIUS / 1000,
      round = 0.13 / r,
      flat = 0.17;
    for (const [, d, k] of LAYERS) {
      round += Math.log((r + d / 1000) / r) / k;
      flat += d / 1000 / k;
      r += d / 1000;
    }
    round += 0.04 / r;
    near(detailOf(LAYERS, face, [0, 0]).psi, quarter * (1 / round - RADIUS / 1000 / flat), 0.001, 'round wall');

    // eaves with the roof cut by the very corner of the drawing, as by a detail area: a sound ψ or none
    for (const [angle, above] of [
      [40, 2],
      [45, 0],
      [45, 8],
      [50, 12],
    ]) {
      // prettier-ignore
      const slope = Math.tan((angle * Math.PI) / 180),
        [lining, depth] = [13, 213].map(d => d / Math.cos((angle * Math.PI) / 180)),
        top = 480 * slope + above, // the right edge ends this much above the room surface
        inner = [-13, lining - 13 * slope],
        cornered = [
          { name: 'Lining', k: 0.21, cat: 'Boards', points: [-13, -500, 0, -500, 0, 0, 480, 480 * slope, 480, top, (top - lining) / slope, top, ...inner] }, // prettier-ignore
          { name: 'Wool', k: 0.035, cat: 'Insulation', points: [-113, -500, -13, -500, ...inner, (top - lining) / slope, top, (top - depth) / slope, top, -113, depth - 113 * slope] }, // prettier-ignore
        ],
        { psi } = HX.detail({ shapes: cornered, wall, airs: [{ at: [470, 10], kind: 'room' }] });
      if (psi !== null) near(psi, 0.02, 0.003, `roof of ${angle}° cut at a corner`);
    }

    // the panel reads a roof of 40° with its pitch, and the membrane that runs along it
    const { panel } = app,
      pitch = (40 * Math.PI) / 180,
      above = d => [[-600, d / Math.cos(pitch) - 600 * Math.tan(pitch)], [600, d / Math.cos(pitch) + 600 * Math.tan(pitch)]], // prettier-ignore
      sheet = (type, from, to) => ({ kind: 'poly', closed: 1, type, points: [...above(from), ...above(to).reverse()] }),
      types = ['Plasterboard', 'Insulation', 'VCL', 'Steel'].map(name => ({ name })),
      roof = {
        ...{ format: 'basil-drawing', version: 10, types, layers: [] },
        objects: [
          sheet('Plasterboard', 0, 13),
          sheet('Insulation', 13, 213),
          { kind: 'poly', type: 'VCL', points: above(13) },
          { kind: 'circle', type: 'Steel', centre: [0, 150], radius: 30 },
        ],
      };
    app.openInPanel({ id: 'pitch', drawing: roof, detail: { airs: [{ at: [300, -300], kind: 'room' }] } });
    app.readForPanel(roof);
    assert.equal(panel.message, null);
    // a bar in a layer adds about 2 A k (U / k)², and somewhat more where it takes up much of the depth
    near(HX.detail(panel.input).psi, 0.0054, 0.001, 'a steel bar in the insulation');
    const parts = app.plainParts();
    assert.equal(parts.length, 1);
    assert.equal(parts[0].design.element, 'pitch');
    near(parts[0].design.conditions.tilt, 40, 0.5, 'pitch');
    assert.deepEqual(parts[0].design.layers.slice(-3).map(l => l.id), ['mw35', 'vcl_pe', 'gyp']); // prettier-ignore
  },
  'types named by hand get a material that can be changed'() {
    const expected = {
      brick_f: ['Brick', 'walls-external-brickwork'],
      mw35: ['Insulation', 'Brick insulation', 'Glass wool', 'Wall - insulation (new)'],
      ...{
        pir_f: ['100 PIR'],
        sw: ['Timber frame', 'Studs'],
        steel: ['Metal studs', 'Steel'],
        steel_s: ['Steel beam', '203x133x25 UB', 'Structural steelwork', 'I-section'],
      },
      ...{ block_dense: ['Concrete block'], conc: ['Concrete slab'], gyp: ['InsulatedPlasterboard'], osb: ['OSB3'] },
      ...{ frame: ['Window frame', 'Doors'], glass: ['Glazing'], cavity: ['Cavity', 'Air gap'] },
      null: ['BKEO-Wall-New', 'Window board', 'Ground floor', 'Soil', 'constructor', ''],
    };
    for (const [id, names] of Object.entries(expected))
      for (const name of names) assert.equal(String(app.materialOfWords(name)), id, name);

    const { panel } = app,
      box = (type, a, b, c, d) => ({ kind: 'rect', type, start: [a, b], end: [c, d] }),
      types = ['Brickwork', 'Cavity', 'Blocks'].map(name => ({ name })),
      drawing = {
        ...{ format: 'basil-drawing', version: 10, types, layers: [] },
        objects: [
          box('Brickwork', 0, 0, 100, 1000),
          box('Cavity', 100, 0, 150, 1000),
          box('Blocks', 150, 0, 250, 1000),
          { kind: 'circle', type: 'Cavity', center: [0, 0], radius: 50 },
        ],
      },
      names = () => panel.shapes.map(shape => shape.name);
    app.openInPanel({ id: 'c', drawing, detail: { materials: { Blocks: 'aac460' } } });
    app.readForPanel(drawing);
    assert.deepEqual(names(), ['Facing brick, clay', 'Aircrete (AAC) 460']);
    assert.deepEqual(panel.leftOut, []);
    delete panel.detail.materials.Blocks;
    panel.detail.materials.Brickwork = 'none';
    app.readForPanel(drawing);
    assert.deepEqual(names(), ['Medium concrete block']);
  },
  'the panel in basilcad reads junctions and details'() {
    const { panel } = app,
      context = app.junctionContext(usual('head')),
      drawing = throughFile(app.drawingOf(context, page));
    app.openInPanel({ id: 'a', drawing });
    app.readForPanel(drawing);
    assert.ok(panel.junction && !panel.message);
    near(HX.junction(panel.input).psi, HX.junction(app.junctionInput(context)).psi, 0.0005, 'junction in the panel');

    // a wall with a slab through it, one shape without a material
    const box = (type, a, b, c, d) => ({ kind: 'rect', type, start: [a, b], end: [c, d] }),
      types = ['Brick, λ 0.77', 'Wool, λ 0.035', 'Slab, λ 2', 'Shelf'].map(name => ({ name })),
      own = {
        ...{ format: 'basil-drawing', version: 10, types, layers: [] },
        objects: [
          box('Brick, λ 0.77', 0, -1000, 215, 1000),
          box('Wool, λ 0.035', 215, -1000, 315, 1000),
          box('Slab, λ 2', -800, -100, 1500, 100),
          box('Shelf', 700, 100, 800, 200),
        ],
      };
    app.openInPanel({ id: 'b', drawing: own, detail: { climate: 'nowhere', airs: 'x', cuts: { left: 'yes' } } });
    app.readForPanel(own);
    assert.match(panel.message.title, /room/);
    assert.deepEqual(panel.leftOut, [{ typeName: 'Shelf', count: 1 }]);
    for (const region of panel.layout.regions.filter(({ at }) => at[0] > 315)) app.setAir(region, 'room');
    app.readForPanel(own);
    assert.equal(panel.message, null);
    const { psi, factor } = HX.detail(panel.input);
    assert.ok(psi > 0.5 && factor < 0.75, `ψ ${psi}, factor ${factor}`);
    panel.detail.materials.Shelf = 'sw';
    app.readForPanel(own);
    assert.equal(panel.shapes.length, 4);
    own.objects.push({ kind: 'poly', closed: 1, type: 'Slab, λ 2', points: [0, 0, 100, 50, 0, 80] });
    app.readForPanel(own);
    assert.equal(panel.message, null, 'a sloping edge');
    assert.ok(panel.layout.triangles || panel.layout.regions.every(r => r.triangles));
    own.objects.pop();
    // a parapet whose felt laps 10 mm past the roof below it and covers the head: the roof goes on, the parapet does not
    const rect = (name, x1, y1, x2, y2) => ({ name, k: 1, cat: 'Boards', points: [x1, y1, x2, y1, x2, y2, x1, y2] }),
      parapet = HX.detailLayout({
        shapes: [
          rect('Wall', 0, 0, 200, 900),
          rect('Deck', 200, 400, 1500, 600),
          rect('Insulation', 200, 600, 1500, 750),
          rect('Felt', 200, 750, 1510, 760),
          { ...rect('Capping'), points: [0, 900, 200, 900, 200, 760, 210, 760, 210, 910, 0, 910] },
        ],
        airs: [{ at: [800, 200], kind: 'room' }],
      });
    assert.deepEqual(parapet.cuts, { right: true, left: false, bottom: true, top: false });
    assert.deepEqual(parapet.elements.map(e => [e.kind, e.layers.map(l => l.name)]), [['roof', ['Felt', 'Insulation', 'Deck']], ['wall', ['Wall']]]); // prettier-ignore
  },
  'a void below a floor is as damp as its ventilation leaves it'() {
    const { panel } = app,
      SOIL = 'Clay or silt soil',
      WOOL = 'Loft roll, 0.044',
      rect = (id, type, a, b, c, d) => ({ id, kind: 'rect', type, start: [a, b], end: [c, d] }),
      objects = [rect(1, SOIL, -2300, -1400, 0, -590), rect(2, SOIL, 215, -1400, 700, -350), rect(3, SOIL, 0, -1400, 215, -950), rect(4, 'Brick', 0, -950, 215, 2150), rect(5, WOOL, -2300, -100, 0, 0), rect(6, 'Softwood', -2300, 0, 0, 22)], // prettier-ignore
      types = [SOIL, 'Brick', WOOL, 'Softwood'].map(name => ({ name })),
      gap = { at: [-1000, -300], kind: 'gap' },
      sloped = { id: 7, kind: 'poly', type: 'Brick', closed: true, points: [[215, 1000], [300, 1100], [215, 1200]] }, // prettier-ignore
      floorOf = (airs, about = {}, extra = []) => {
        const drawing = { format: 'basil-drawing', version: 10, layers: [], types, objects: [...objects, ...extra] };
        app.openInPanel({ id: 'void', drawing, detail: { cuts: { left: true, right: false, top: true, bottom: false }, airs: [{ at: [-1000, 1000], kind: 'room' }, ...airs], ...about } }); // prettier-ignore
        app.readForPanel(drawing);
        assert.equal(panel.message, null);
        return app.plainParts().find(({ kind }) => kind === 'floor');
      },
      layersOf = ({ design }) => design.layers.map(({ id, airChanges }) => id + (airChanges ? '~' + airChanges : '')),
      analysisOf = ({ design }) => {
        const [first] = app.casesOf(design),
          input = app.engineInput(first.design, null);
        return app.analysisOf(first.design, input, HX.assess(input));
      },
      indexBelow = ({ design, result }) => result.positions.find(({ kind, right }) => kind === 'interface' && design.layers[right]?.id === 'mw44'); // prettier-ignore
    for (const extra of [[], [sloped]]) {
      // not said: taken as ventilated, which is an assumption
      const assumed = floorOf([], {}, extra);
      assert.deepEqual([layersOf(assumed), assumed.void], [['mw44', 'sw'], { air: 'vented', isAssumed: true }]);
      assert.equal(assumed.layers.length, 4);
      assert.equal(floorOf([], { voidAir: 'vented' }, extra).void.isAssumed, false);
      assert.deepEqual(layersOf(floorOf([], { voidAir: 'poor' }, extra)), ['soil', 'air~0.3', 'mw44', 'sw']);
      // still air above bare soil has no ventilation
      for (const closed of [floorOf([gap], {}, extra), floorOf([], { voidAir: 'none' }, extra)]) {
        assert.deepEqual([layersOf(closed), closed.design.element], [['soil', 'air', 'mw44', 'sw'], 'floor']);
        assert.equal(closed.void.isAssumed, false);
      }
      // where the ground goes on past the side below as well, it is the same floor. Calling the void a floor puts no joists in it
      const below = { cuts: { left: true, right: false, top: true, bottom: true } },
        deep = floorOf([gap], below, extra);
      assert.deepEqual([layersOf(deep), deep.void.air], [['soil', 'air', 'mw44', 'sw'], 'none']);
      assert.deepEqual(layersOf(floorOf([], { ...below, voidAir: 'poor' }, extra)), ['soil', 'air~0.3', 'mw44', 'sw']);
      const { psi, loose, flanks } = HX.detail(panel.input);
      assert.deepEqual([psi, loose, flanks.map(({ kind }) => kind).sort()], [null, 'left', ['floor', 'wall']]);
      const named = [...objects, ...extra, rect(8, 'Air or cavity', -2300, -590, 0, -100)],
        drawing = { format: 'basil-drawing', version: 10, layers: [], types: [...types, { name: 'Air or cavity' }], objects: named }; // prettier-ignore
      for (const [id, studs] of [
        [8, 0],
        [5, 1],
      ]) {
        app.openInPanel({
          id: 'void',
          drawing,
          detail: { ...below, airs: [{ at: [-1000, 1000], kind: 'room' }, gap] },
        });
        panel.drawing = drawing;
        app.readForPanel(drawing);
        app.addSpaces(panel.detail, [id]);
        app.readForPanel(drawing);
        assert.equal(panel.spaces[0].problem, null);
        assert.equal(panel.layout.elements[panel.spaces[0].elements[0]].kind, 'floor');
        assert.equal(panel.detail.studs.length, studs);
      }
    }
    // the underside of the floor counts in the verdict, and what would help can be used here
    const closed = floorOf([gap]),
      damp = analysisOf(closed),
      fixes = app.possibleFixes(damp),
      useOf = title => app.fixForDetail(fixes.find(fix => fix.title.startsWith(title)).design, damp.design, closed);
    assert.notEqual(damp.judgement.status, 'ok');
    assert.ok(!indexBelow(damp).info && indexBelow(damp).maxFinalYear > 2);
    assert.equal(useOf('Ventilate the void').voidAir, 'vented');
    const { membranes } = useOf('Cover the soil');
    assert.deepEqual(Object.values(membranes), ['dpm']);
    const covered = floorOf([gap], { membranes });
    assert.deepEqual(layersOf(covered), ['soil', 'dpm', 'air', 'mw44', 'sw']);
    assert.ok(indexBelow(analysisOf(covered)).maxFinalYear < indexBelow(damp).maxFinalYear);
    assert.equal(analysisOf(floorOf([], { voidAir: 'vented' })).judgement.status, 'ok');
    // another void, over open ground that is not drawn as soil, is as it was
    objects.splice(0, 3);
    assert.equal(floorOf([]).void, null);
  },
  'an airspace that is called a floor counts as one, with its joists'() {
    const { panel } = app,
      rect = (id, type, a, b, c, d) => ({ id, kind: 'rect', type, start: [a, b], end: [c, d] }),
      types = ['Brick', 'Chipboard', 'Plasterboard', 'Airspace'].map(type => ({ name: type })),
      file = { format: 'basil-drawing', version: 10, layers: [], types },
      room = (x, y) => ({ at: [x, y], kind: 'room' }),
      open = (objects, airs, cuts) => {
        panel.drawing = { ...file, objects };
        app.openInPanel({ id: 'floor', drawing: panel.drawing, detail: { airs, cuts } });
        app.readForPanel(panel.drawing);
      },
      change = run => {
        run(panel.detail);
        panel.detail = app.cleanDetail(JSON.parse(JSON.stringify(panel.detail)));
        app.readForPanel(panel.drawing);
        return HX.detail(panel.input);
      };
    // a floor that goes on between rooms, over a passage between two walls. A deep airspace is no outdoor air then
    const layers = [rect(3, 'Plasterboard', -500, 2000, 2200, 2013), rect(4, 'Airspace', -500, 2013, 2200, 2213), rect(5, 'Chipboard', -500, 2213, 2200, 2235)], // prettier-ignore
      passage = [rect(1, 'Brick', 0, 0, 225, 2000), rect(2, 'Brick', 1475, 0, 1700, 2000), ...layers],
      cuts = { left: true, right: true, bottom: true, top: false },
      sloped = { id: 6, kind: 'poly', type: 'Brick', closed: true, points: [[225, 1000], [300, 1100], [225, 1200]] }; // prettier-ignore
    for (const objects of [passage, [...passage, sloped]]) {
      open(objects, [room(-250, 1000), room(1950, 1000), room(800, 2285)], cuts);
      const { flanks } = change(detail => app.addSpaces(detail, [4])),
        floor = flanks.at(-1);
      assert.deepEqual([floor.side, floor.kind, floor.layers.length], ['middle', 'floor', 3]);
      near(floor.length, 1.25, 1e-4, 'length of the floor over the passage');
      const part = app.plainParts().find(({ kind }) => kind === 'floor');
      assert.deepEqual(part.design.layers.map(({ id, bridged }) => [id, !!bridged]), [['gyp', false], ['air', true], ['chip', false]]); // prettier-ignore
      assert.equal(panel.input.stillAir.length, 1);
      const without = change(detail => app.chooseStuds(detail, flanks.length - 1, '')).flanks.at(-1);
      near(without.U, 1 / (0.17 + 0.04 + 0.013 / 0.21 + 0.18 + 0.022 / 0.13), 0.05, 'U of the floor without joists');
      assert.ok(Math.abs(without.U - floor.U) > 0.05);
      assert.ok(!change(detail => app.removeSpaces(detail, [4])).flanks.some(({ side }) => side === 'middle'));
    }
    // between two rooms it loses no heat and is not checked for moisture, but its joists count
    open([rect(1, 'Brick', 0, 0, 225, 4000), ...layers.map(o => ({ ...o, start: [225, o.start[1]] }))], [room(1200, 1000), room(1200, 3000)]); // prettier-ignore
    assert.deepEqual(change(detail => app.addSpaces(detail, [4])).flanks.map(({ kind }) => kind), ['wall', 'wall']); // prettier-ignore
    assert.deepEqual(app.allParts().map(({ kind, between }) => [kind, between ?? null]), [['wall', null], ['floor', 'room']]); // prettier-ignore
    assert.deepEqual([app.plainParts().length, panel.input.stillAir.length], [1, 1]);
    // where the airspace is open at its end, that is said
    change(detail => (detail.cuts.right = false));
    assert.equal(panel.spaces[0].problem, 'open');
    // a floor that goes on beyond a side is there already, and gets the joists
    open([rect(1, 'Brick', 0, -1500, 225, 2000), ...layers.map(o => ({ ...o, start: [-1500, o.start[1]] }))], [room(1200, 1000), room(1200, 2300)], cuts); // prettier-ignore
    assert.deepEqual(
      change(detail => app.addSpaces(detail, [4])).flanks.map(({ side }) => side),
      ['left', 'bottom'],
    );
    assert.equal(panel.detail.studs[0].kind, 'floor');
    change(detail => app.removeSpaces(detail, [4]));
    assert.deepEqual([panel.detail.studs, panel.detail.spaces], [[], []]);
  },
  'a joist right at the edge of a drawing does not end the roof'() {
    const rect = (name, k, x1, y1, x2, y2) => ({ name, k, cat: 'Boards', points: [x1, y1, x2, y1, x2, y2, x1, y2] }),
      { wall, highIndoor } = app.junctionInput(app.junctionContext(usual('parapet', 'w_new_full', 'f_warm'))),
      // a flat roof with joists every 400 mm, of which the first may stand right at the left side
      roof = (insulation, joists, cuts = {}) => ({
        shapes: [
          rect('Insulation', 0.044, 0, 0, 1770, insulation),
          ...joists.map(x => rect('Joist', 0.12, x, 0, x + 38, 100)),
          rect('Plasterboard', 0.21, 0, -13, 1770, 0),
        ],
        cuts: { top: false, bottom: false, ...cuts },
        airs: [{ at: [900, -50], kind: 'room' }],
        wall,
        highIndoor,
      }),
      inner = [400, 800, 1200, 1600];
    for (const insulation of [101, 150, 169, 221]) {
      const { cuts, problem, elements } = HX.detailLayout(roof(insulation, [0, ...inner]));
      assert.equal(problem, null, `${insulation} mm`);
      assert.deepEqual(cuts, { right: true, left: true, bottom: false, top: false });
      // the roof that goes on is the plain one, not one of solid timber
      for (const { layers } of elements)
        assert.deepEqual(
          layers.map(l => l.name),
          ['Insulation', 'Plasterboard'],
        );
      assert.equal(elements.length, 2);
    }
    // each joist adds the same heat loss, wherever it stands
    const psi = joists => HX.detail(roof(169, joists)).psi;
    near(psi([0, ...inner]) / 5, psi(inner) / 4, 0.0001, 'ψ of one joist');
    // a roof that ends there: the air above it is kept apart from the room by a band at that end
    const ending = HX.detailLayout(roof(169, [0, ...inner], { left: false }));
    assert.equal(ending.openings.length, 1);
    assert.equal(ending.regions.length, 2);
    // brick in front of a slab with an upstand behind it lies along the side, though the slab runs into it
    const upstand = HX.detailLayout({
      shapes: [
        rect('Brick', 0.77, 0, 0, 100, 1000),
        { ...rect('Slab', 2), points: [0, -200, 1500, -200, 1500, 0, 300, 0, 300, 1000, 100, 1000, 100, 0, 0, 0] },
      ],
      airs: [{ at: [800, 500], kind: 'room' }],
    });
    assert.equal(upstand.cuts.left, false);
    // so does the head plate of a parapet between two boards that reach the top
    const parapet = HX.detailLayout({
      shapes: [
        rect('Wool', 0.035, 12, 0, 152, 962),
        rect('Plate', 0.13, 12, 962, 152, 1000),
        rect('Board', 0.13, 0, 0, 12, 1000),
        rect('Board', 0.13, 152, 0, 164, 1000),
      ],
      airs: [{ at: [200, 500], kind: 'room' }],
    });
    assert.equal(parapet.cuts.top, false);
  },
  'walls of any outline in plan, with their openings drawn or not'() {
    // a splayed pier, a wall with a splay and two steps, and a plain one, as (x, y) in mm, y downwards
    const { panel } = app,
      down = list => list.map(([x, y]) => [x, -y]),
      poly = (type, list) => ({ kind: 'poly', closed: 1, type, points: down(list) }),
      pier = poly('Brick', [[627, 348], [750, 348], [837, 438], [627, 648]]), // prettier-ignore
      splayed = poly('Brick', [[1302, 900], [1845, 900], [1845, 1662], [1737, 1662], [1737, 3186], [1638, 3186], [1638, 1200], [1182, 1200], [1092, 1110]]), // prettier-ignore
      plain = poly('Brick', [
        [2664, 900],
        [2964, 900],
        [2964, 3186],
        [2664, 3186],
      ]),
      frame = (x, y, X, Y) => ({ kind: 'rect', type: 'Door frame', start: [x, -y], end: [X, -Y] }),
      // 9 mm beside the wall
      door = [frame(1854, 1563, 1887, 1662), frame(1887, 1563, 2622, 1662), frame(2622, 1563, 2655, 1662)],
      read = (objects, airs, more = {}) => {
        const drawing = { format: 'basil-drawing', version: 10, types: [{ name: 'Brick' }, { name: 'Door frame' }, { name: 'Glass' }], layers: [], objects }; // prettier-ignore
        app.openInPanel({ id: 'plan', drawing, detail: { plan: true, airs: airs.map(([x, y]) => ({ at: [x, -y], kind: 'room' })), ...more } }); // prettier-ignore
        app.readForPanel(drawing);
        return panel.layout;
      },
      room = [1100, 2500],
      hall = [2200, 2600];
    // a window beyond the pier, one between the walls and a doorway
    let layout = read([pier, splayed, plain], [room]);
    assert.equal(panel.message, null);
    assert.deepEqual(layout.cuts, { right: false, left: false, bottom: true, top: false });
    assert.equal(layout.openings.length, 3);
    assert.deepEqual(layout.regions.map(r => r.kind).sort(), ['outdoors', 'outdoors', 'room']);
    const open = HX.detail(panel.input);
    assert.ok(open.psi > 0 && open.settled && open.factor > 0.3 && open.factor < 0.6, `ψ ${open.psi}, factor ${open.factor}`); // prettier-ignore
    // the hall can be named on its own, and with the door drawn the result is nearly the same
    layout = read([pier, splayed, plain], [room, hall]);
    const { flanks, psi } = HX.detail(panel.input);
    assert.equal(flanks.length, 1, 'only the plain wall is between a room and outdoors');
    read([pier, splayed, plain, ...door], [room, hall]);
    assert.equal(panel.message, null);
    near(HX.detail(panel.input).psi / psi, 1, 0.35, 'with a door');
    // a door shuts off the hall, whatever the airs were called before that
    assert.equal(read([splayed, plain], [], { cuts: { bottom: true } }).regions.length, 3);

    // windows drawn from the edge of the drawing to the pier and on to the splayed wall, and the jambs of the door: the walls go on
    // in them, so only the doorway is closed. No band runs from a splay across the room or the open air
    const diagonal = (from, to, half) => [[from, -half], [to, -half], [to, half], [from, half]].map(([s, t]) => [733 + (s - t) * Math.SQRT1_2, 543 + (s + t) * Math.SQRT1_2]), // prettier-ignore
      windowsOf = pane => [
        frame(567, 456, 627, 516),
        poly(pane, [[100, 474], [567, 474], [567, 498], [100, 498]]), // prettier-ignore
        poly('Door frame', diagonal(0, 60, 30)),
        poly(pane, diagonal(60, 594, 12)),
        poly('Door frame', diagonal(594, 654, 30)),
      ],
      // glass that is left out like a frame, and glass that counts as a material
      cases = ['Door frame', 'Glass'].flatMap(pane => [[], [door[0], door[2]]].flatMap(jambs => [[room], [room, hall]].map(rooms => [pane, jambs, rooms]))); // prettier-ignore
    for (const [pane, jambs, rooms] of cases) {
      layout = read([pier, splayed, plain, ...windowsOf(pane), ...jambs], rooms);
      assert.equal(panel.message, null);
      const boxes = layout.openings.map(points => [0, 1].map(axis => points.filter((_, n) => n % 2 === axis)).map(list => [Math.min(...list), Math.max(...list)])), // prettier-ignore
        // but for the 3 mm beside a frame
        wide = boxes.filter(([x]) => x[1] - x[0] > 100),
        inDoorway = wide.filter(([x]) => x[0] > 1800 && x[1] < 2700),
        inWindow = wide.filter(([x, y]) => x[1] < 627 && y[0] > -517 && y[1] < -455);
      assert.equal(inDoorway.length, 1);
      assert.equal(inDoorway.length + inWindow.length, wide.length, `a band beside the walls: ${JSON.stringify(wide)}`);
      assert.deepEqual([...new Set(layout.regions.map(r => r.kind))].sort(), ['outdoors', 'room']);
    }

    // each wall alone, and a hairline gap between two pieces of one
    for (const wall of [pier, splayed, plain]) {
      assert.equal(read([wall], []).regions.length, 2);
      assert.match(panel.message.title, /room/);
    }
    const piece = (y, Y) => poly('Brick', [[0, y], [300, y], [300, Y], [0, Y]]), // prettier-ignore
      whole = read([piece(0, 3000)], [[400, 500]]);
    assert.equal(whole.openings.length, 0);
    const { factor } = HX.detail(panel.input);
    assert.equal(read([piece(0, 1499), piece(1500, 3000)], [[400, 500]]).regions.length, 2);
    near(HX.detail(panel.input).factor, factor, 0.002, 'a gap of 1 mm in a wall');

    // a porch beside a hall: a stepped wall, a doorway of 750 mm in it and the wall beyond, which goes on past the side below. Whichever
    // side is said to end there, the door keeps the porch apart from the outdoor air
    const porch = [
        poly('Brick', [[0, 350], [1400, 350], [1400, 450], [617, 450], [617, 650], [0, 650]]), // prettier-ignore
        poly('Brick', [[1298, 0], [1398, 0], [1398, 350], [1298, 350]]), // prettier-ignore
        poly('Brick', [[317, 1400], [617, 1400], [617, 2063], [317, 2063]]), // prettier-ignore
      ],
      atDoor = points => points.some((v, n) => n % 2 && v < -1390 && v > -1420) && points.some((v, n) => n % 2 && v > -660 && v < -630); // prettier-ignore
    for (const ending of [null, 'bottom', 'left', 'right', 'top']) {
      layout = read(porch, [[950, 1000], [650, 175]], { cuts: ending ? { [ending]: false } : {} }); // prettier-ignore
      assert.equal(panel.message, null, `${ending} ends: ${panel.message?.title}`);
      assert.ok(layout.openings.some(atDoor), `${ending} ends: the door is not closed`);
      const kindAt = (x, y) => layout.regions.find(r => HX.isInRegion(r, [x, -y]))?.kind;
      assert.deepEqual([kindAt(950, 1000), kindAt(650, 175), kindAt(150, 1000)], ['room', 'room', 'outdoors'], `${ending} ends`); // prettier-ignore
    }

    // doors that basilcad tells of: one between porch and outdoors, and two that the edge of the detail cuts through. Each closes its
    // opening, whichever rooms are marked, and the drawing goes on as far as a door that is cut does. Also in a wall at an angle
    const brick = [
        poly('Brick', [[617, 350], [1400, 350], [1400, 450], [617, 450]]),
        poly('Brick', [[1298, 0], [1398, 0], [1398, 350], [1298, 350]]), // prettier-ignore
        poly('Brick', [[317, 1400], [617, 1400], [617, 2063], [317, 2063]]), // prettier-ignore
        poly('Brick', [[0, 350], [617, 350], [617, 650], [0, 650]]), // prettier-ignore
      ],
      hosted = (line, corners) => ({ line: down(line), points: down(corners) }),
      doors = [
        hosted([[467, 650], [467, 1400]], [[317, 650], [617, 650], [617, 1400], [317, 1400]]), // prettier-ignore
        hosted([[-1000, 500], [0, 500]], [[-633, 350], [0, 350], [0, 650], [-633, 650]]), // prettier-ignore
        hosted([[1400, 400], [2226, 400]], [[1400, 350], [1682, 350], [1682, 450], [1400, 450]]), // prettier-ignore
      ],
      places = [[200, 100], [1600, 100], [0, 1500], [1200, 1500]], // prettier-ignore
      turned = (list, angle) => list.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]); // prettier-ignore
    for (const angle of [0, 0.3])
      for (const rooms of [[0], [0, 1, 3], [3]]) {
        const turnedShapes = brick.map(shape => ({ ...shape, points: turned(shape.points, angle) })),
          openings = doors.map(({ line, points }) => ({ line: turned(line, angle), points: turned(points, angle) })),
          drawing = { format: 'basil-drawing', version: 10, layers: [], types: [{ name: 'Brick' }], objects: turnedShapes, openings }, // prettier-ignore
          spots = turned(down(places), angle);
        app.openInPanel({ id: 'doors', drawing, detail: { plan: true, airs: rooms.map(n => ({ at: spots[n], kind: 'room' })), cuts: { left: true, right: true, top: true, bottom: true } } }); // prettier-ignore
        app.readForPanel(drawing);
        const { regions, box } = panel.layout,
          found = spots.map(at => regions.findIndex(r => HX.isInRegion(r, at)));
        assert.equal(panel.message, null, panel.message?.title);
        assert.equal(new Set(found).size, 4, `the doors leave ${new Set(found).size} spaces at ${angle}`);
        assert.deepEqual(found.map(n => regions[n].kind), spots.map((_, n) => (rooms.includes(n) ? 'room' : 'outdoors'))); // prettier-ignore
        if (!angle) assert.deepEqual([box[0], box[1]].map(Math.round), [-633, 1682]);
        assert.ok(HX.detail(panel.input).factor > 0);
      }
    // a wall with a cavity deeper than the band: it is closed at the door as well, so the wall keeps its U-value and
    // the surface beside the door its temperature, also in a detail whose airs were named before openings were closed. Whether the door
    // is cut by the edge of the detail or not, with the cavity in the middle of the wall or near a face, and at an angle
    const leaf = (x, X, y, Y) => poly('Brick', [[x, y], [X, y], [X, Y], [x, Y]]); // prettier-ignore
    // A cavity of up to 300 mm is one at any angle, and the wall has the U-value of a level one
    const levelU = {},
      cavities = [[0, 100, 175], [0.3, 100, 175], [0, 40, 190], [0.3, 40, 190], [0, 40, 250], [0.3, 40, 250], [0.78, 40, 250]]; // prettier-ignore
    for (const [angle, y, Y] of cavities)
      for (const isCut of [false, true])
        for (const roomAt of [
          [2500, -100],
          [2500, 400],
        ]) {
          const leaves = [[0, y], [Y, 300]].flatMap(([p, q]) => [leaf(1700, 3300, p, q), ...(isCut ? [] : [leaf(-800, 800, p, q)])]), // prettier-ignore
              from = isCut ? 1200 : 800,
              hole = hosted([[800, 150], [1700, 150]], [[from, 0], [1700, 0], [1700, 300], [from, 300]]), // prettier-ignore
              turnedHole = { line: turned(hole.line, angle), points: turned(hole.points, angle) },
              // the far ends are cut upright, as by the edge of a detail
              cutUpright = ([x, y]) => (x === 3300 || x === -800 ? [x + y * Math.tan(angle), y] : [x, y]),
              objects = leaves.map(shape => ({ ...shape, points: turned(shape.points.map(cutUpright), angle) })),
              drawingWith = more => ({ format: 'basil-drawing', version: 10, layers: [], types: [{ name: 'Brick' }], objects, ...more }), // prettier-ignore
              detail = { plan: true, airs: [{ at: turned(down([roomAt]), angle)[0], kind: 'room' }], cuts: { left: true, right: true } }, // prettier-ignore
              resultOf = (drawing, openings = true) => {
                app.openInPanel({ id: 'cavity', drawing, detail: { ...structuredClone(detail), openings } });
                app.readForPanel(drawing);
                assert.equal(panel.message, null, panel.message?.title);
                return HX.detail(panel.input);
              },
              told = resultOf(drawingWith({ openings: [turnedHole] })),
              toldOlder = resultOf(drawingWith({ openings: [turnedHole] }), false),
              // the same wall without a door
              unbroken = resultOf(drawingWith({ objects: [[0, y], [Y, 300]].map(([p, q]) => { const shape = leaf(-800, 3300, p, q); return { ...shape, points: turned(shape.points.map(cutUpright), angle) }; }) })); // prettier-ignore
          assert.ok(told.flanks.length > 0);
          levelU[Y - y] ??= unbroken.flanks[0].U;
          // a doorway that nobody told of or drew: the cavity is closed at the door only, and the doorway is no part of the wall
          if (!isCut) {
            const untold = resultOf(drawingWith({}));
            assert.equal(untold.flanks.length, 2);
            for (const { U } of untold.flanks) near(U, unbroken.flanks[0].U, 0.03, `U beside an undrawn doorway, cavity ${y} to ${Y}, at ${angle}`); // prettier-ignore
            assert.ok(
              Math.abs(untold.psi) < 0.3,
              `ψ of an undrawn doorway ${untold.psi}, cavity ${y} to ${Y}, at ${angle}`,
            );
          }
          near(unbroken.flanks[0].U / levelU[Y - y], 1, 0.015, `U of a wall with a cavity of ${Y - y} mm at ${angle}`);
          assert.ok(unbroken.flanks[0].layers.every(({ ventilated }) => !ventilated));
          near(told.factor, toldOlder.factor, 0.002, `factor beside a door, cavity ${y} to ${Y}, cut ${isCut}, at ${angle}`); // prettier-ignore
          for (const { U } of [...told.flanks, ...toldOlder.flanks]) near(U, unbroken.flanks[0].U, 0.012, `U beside a door, cavity ${y} to ${Y}, cut ${isCut}, at ${angle}`); // prettier-ignore
        }
    // a window that is drawn in its opening stays as it is: the band is hidden behind it
    const sash = frame(100, 0, 900, 40),
      drawnIn = { format: 'basil-drawing', version: 10, layers: [], types: [], objects: [poly('Brick', [[0, 0], [100, 0], [100, 300], [0, 300]]), sash], openings: [hosted([[100, 150], [900, 150]], [[100, 0], [900, 0], [900, 300], [100, 300]])] }; // prettier-ignore
    app.openInPanel({ id: 'window', drawing: drawnIn, detail: {} });
    app.readForPanel(drawnIn);
    assert.deepEqual([...new Set(panel.shapes.at(-1).points.filter((_, n) => n % 2).map(Math.round))].sort((p, q) => p - q), [-40, 0]); // prettier-ignore
    // what is damaged is left out
    for (const openings of [
      'x',
      [
        null,
        {},
        { line: [[0, 0]], points: [] },
        {
          line: [
            [0, 0],
            [0, 0],
          ],
          points: [
            [0, 0],
            [1, 0],
            [1, 1],
          ],
        },
      ],
    ]) {
      // prettier-ignore
      app.readForPanel({ ...drawnIn, openings });
      assert.equal(panel.shapes.length, 2);
    }

    // names that were given before openings were closed keep their meaning
    const drawnWindows = [frame(0, 486, 627, 507), poly('Door frame', [[837, 438], [1302, 900], [1092, 1110], [627, 648]])], // prettier-ignore
      airs = [{ at: [2300, -2600], kind: 'room' }],
      all = [pier, splayed, plain, ...drawnWindows];
    assert.equal(read(all, [], { airs }).regions.length, 2);
    assert.equal(read(all, [], { airs, openings: true }).regions.length, 3);
  },
  'the moisture check reads the build-up beside a detail'() {
    const { panel } = app,
      // a build-up as closed shapes: walls upright with the room on the right, roofs with the room below, floors with it above
      drawn = (id, kind) => {
        const { layers } = app.newDesign(id),
          objects = [];
        let x = 0;
        for (const { id: of, d } of layers) {
          const { name, mem, air } = app.MATERIALS[of],
            [from, to] = kind === 'roof' ? [-x - d, -x] : [x, x + d];
          if (!mem && !air) objects.push({ id: objects.length + 1, kind: 'rect', type: name, start: kind === 'wall' ? [from, -1000] : [-1000, from], end: kind === 'wall' ? [to, 1000] : [1000, to] }); // prettier-ignore
          x += d;
        }
        const types = [...new Set(objects.map(o => o.type))].map(name => ({ name }));
        return { layers, drawing: { format: 'basil-drawing', version: 10, types, layers: [], objects } };
      },
      read = (id, kind, detail = {}) => {
        const { layers, drawing } = drawn(id, kind);
        app.openInPanel({ id, drawing, detail });
        app.readForPanel(drawing);
        const { regions } = panel.layout,
          depth = ({ at: [x, y] }) => (kind === 'wall' ? x : kind === 'roof' ? -y : y),
          inner = Math.max(...regions.map(depth)),
          widths = layers.filter(l => l.airChanges).map(l => l.d);
        for (const region of regions) {
          const [a, b, c, d] = region.rectangles[0];
          if (depth(region) === inner) app.setAir(region, 'room');
          else if (widths.includes(Math.round(kind === 'wall' ? c - a : d - b))) app.setAir(region, 'outdoors');
        }
        app.readForPanel(drawing);
        assert.equal(panel.message, null, id);
        const parts = app.plainParts();
        assert.equal(parts.length, 1, id);
        assert.equal(parts[0].sides.length, 2, id);
        return { ...parts[0], expected: layers };
      };
    const withoutSheets = layers => layers.filter(l => !app.MATERIALS[l.id].mem).map(({ id, d, airChanges = 0 }) => [id, d, airChanges]); // prettier-ignore
    for (const [id, kind, element] of [
      ['w_new_full', 'wall', 'wall'],
      ['w_cav_block', 'wall', 'wall'],
      ['w_tf_brick', 'wall', 'wall'],
      ['w_rs_block', 'wall', 'wall'],
      ['f_warm_sp', 'roof', 'flat'],
      ['s_soffit', 'floor', 'susp'],
    ]) {
      const { design, expected } = read(id, kind);
      assert.equal(design.element, element, id);
      assert.deepEqual(withoutSheets(design.layers), withoutSheets(expected), id);
    }

    // with the same membranes and conditions the simulation gives the same
    const name = id => app.MATERIALS[id].name,
      membranes = {
        [`wall|cavity|${name('osb')}`]: 'brm',
        [`wall|${name('mw35')}|${name('gyp')}`]: 'vcl_pe',
        [`wall|${name('osb')}|${name('gyp')}`]: 'nothing',
      },
      { design } = read('w_tf_brick', 'wall', { membranes, room: 'high' }),
      same = app.newDesign('w_tf_brick');
    assert.equal(Object.keys(panel.detail.membranes).length, 2);
    same.layers.forEach(layer => delete layer.bridged);
    same.frameShare = 0;
    app.changeSetting(same, 'conditions.room', 'high');
    assert.deepEqual(design.layers, same.layers);
    assert.deepEqual({ ...app.engineInput(design), azimuth: 0 }, { ...app.engineInput(same), azimuth: 0 });
    // studs and joists: the same U-value and the same simulation as the build-up with them
    const wool = name('mw35'),
      studded = read('w_tf_brick', 'wall', { membranes, studs: { wall: { layer: wool }, roof: { layer: 5 } } }),
      framed = app.newDesign('w_tf_brick');
    assert.deepEqual(panel.detail.studs.map(({ kind, shapes }) => [kind, shapes]), [['wall', null]]); // prettier-ignore
    assert.deepEqual(studded.design.layers, framed.layers);
    assert.deepEqual({ ...app.engineInput(studded.design), azimuth: 0 }, { ...app.engineInput(framed), azimuth: 0 });
    // a change that would help can be made here if it is a membrane or a condition, and else only in the drawing
    const { conditions } = studded.design,
      changed = change => {
        const design = structuredClone(studded.design);
        change(design);
        return app.fixForDetail(design, studded.design, studded);
      },
      inner = `wall|${wool}|${name('gyp')}`;
    const swapped = changed(design => (design.layers.find(l => l.id === 'vcl_pe').id = 'vcl_hv'));
    assert.equal(swapped.membranes[inner], 'vcl_hv');
    assert.deepEqual(swapped.conditions, {});
    assert.equal(changed(({ layers }) => layers.splice(layers.findIndex(l => l.id === 'vcl_pe'), 1)).membranes[inner], null); // prettier-ignore
    assert.deepEqual(changed(design => (design.conditions.airtightness = conditions.airtightness - 1)).conditions, { airtightness: conditions.airtightness - 1 }); // prettier-ignore
    assert.equal(
      changed(design => (design.layers[0].d += 10)),
      null,
    );
    assert.equal(
      changed(design => (design.conditions.weakSpot = 0.99)),
      null,
    );
    const flanksU = () => HX.detail(panel.input).flanks.map(f => f.U),
      { unbridgedU, plainU } = HX.steady(app.engineInput(framed));
    for (const U of flanksU()) near(U, unbridgedU, 0.002, 'U-value with studs');
    app.changeStuds(panel.detail, 0, 'material', 'steel');
    app.readForPanel(drawn('w_tf_brick', 'wall').drawing);
    for (const U of flanksU()) assert.ok(U > unbridgedU * 1.2, `U with steel ${U}`);
    app.changeStuds(panel.detail, 0, 'width', '');
    assert.equal(panel.detail.studs[0].width, 50);
    app.chooseStuds(panel.detail, 0, '');
    app.readForPanel(drawn('w_tf_brick', 'wall').drawing);
    for (const U of flanksU()) near(U, plainU, 0.002, 'U-value without studs');

    // across still air, alone or with the insulation beside it, in timber and in steel
    for (const [id, crossed, keys] of [
      ['w_cav_block', ['air'], 'Closed gap'],
      ['w_tf_pir', ['pir_f', 'air'], `${name('pir_f')} + Closed gap`],
    ])
      for (const stud of ['timber', 'steel']) {
        read(id, 'wall', { studs: { wall: { layer: keys, material: stud } } });
        const { design: own } = app.plainParts()[0],
          bridged = own.layers.filter(l => l.bridged).map(l => l.id),
          flow = app.engineInput(own),
          { unbridgedU: U, plainU: without } = HX.steady(flow);
        assert.deepEqual(bridged, crossed, id);
        assert.equal(own.stud.material, stud);
        assert.ok(Math.abs(U - without) > 0.003, `${id} ${stud} ${U}`);
        assert.equal(U > without, stud === 'steel' || id === 'w_tf_pir', `${id} ${stud}`);
        for (const found of flanksU()) near(found, U, 0.004, `${id} with ${stud} across the air`);
      }
    assert.deepEqual(HX.detail(panel.input).gaps.length, 1);
    // the depth is measured from the room, so low studs may stand in the air alone
    app.changeStuds(panel.detail, 0, 'depth', '45');
    assert.deepEqual(app.plainParts()[0].design.layers.filter(l => l.d === 20 || l.d === 25 || l.d === 30).map(l => [l.id, l.d, !!l.bridged]), [['pir_f', 30, false], ['pir_f', 20, true], ['air', 25, true]]); // prettier-ignore
    // and the distance from the cold side, which leaves a rest of a layer on both sides. Split air keeps its resistance
    const pieces = () =>
      app
        .plainParts()[0]
        .design.layers.filter(l => ['pir_f', 'air'].includes(l.id) && !l.airChanges)
        .map(l => [l.id, l.d, !!l.bridged]);
    app.changeStuds(panel.detail, 0, 'cold', '20');
    assert.deepEqual(pieces(), [['pir_f', 20, false], ['pir_f', 30, true], ['air', 15, true], ['air', 10, false]]); // prettier-ignore
    const { plainU: split } = HX.steady(app.engineInput(app.plainParts()[0].design));
    app.changeStuds(panel.detail, 0, 'depth', '');
    assert.deepEqual(pieces(), [['pir_f', 20, false], ['pir_f', 30, true], ['air', 25, true]]); // prettier-ignore
    near(split, HX.steady(app.engineInput(app.plainParts()[0].design)).plainU, 1e-9, 'U with split air');
    // studs that no longer fit move out, and 0 is flush with the cold side
    app.changeStuds(panel.detail, 0, 'depth', '65');
    assert.equal(panel.detail.studs[0].cold, 10);
    app.changeStuds(panel.detail, 0, 'depth', '30');
    app.changeStuds(panel.detail, 0, 'cold', '0');
    assert.deepEqual(pieces(), [['pir_f', 30, true], ['pir_f', 20, false], ['air', 25, false]]); // prettier-ignore
    assert.deepEqual(app.cleanDetail(panel.detail).studs, panel.detail.studs);

    // a wall that a floor cuts in two counts once, and all its pieces and gaps get the studs
    const part = (type, a, b, c, d) => ({ kind: 'rect', type, start: [a, b], end: [c, d] }),
      cut = {
        ...{ format: 'basil-drawing', version: 10, layers: [] },
        types: ['Brick', 'Insulation', 'Plasterboard', 'Slab'].map(type => ({ name: type })),
        objects: [
          part('Brick', 0, -1000, 215, 1000),
          ...[[-1000, -75], [75, 1000]].flatMap(([a, b]) => [part('Insulation', 215, a, 265, b), part('Plasterboard', 315, a, 328, b)]), // prettier-ignore
          part('Slab', 107, -75, 1300, 75),
        ],
      },
      airs = [-500, 500].map(y => ({ at: [800, y], kind: 'room' }));
    app.openInPanel({ id: 'cut', drawing: cut, detail: { airs, studs: { wall: { layer: `${wool} + Closed gap` } } } });
    app.readForPanel(cut);
    assert.deepEqual(app.plainParts().map(p => p.sides.length), [2]); // prettier-ignore
    assert.equal(panel.input.stillAir.length, 2);
    assert.equal(panel.input.shapes.filter(shape => shape.k > 0.036 && shape.k < 0.07).length, 2);
    // which was said for all walls. Once the studs of one piece are changed, each has its own
    const studsNow = () => app.plainParts().map(({ sides, studs }) => [sides.join(), studs?.spacing ?? null]);
    const again = change => {
      change(panel.detail);
      panel.detail = app.cleanDetail(JSON.parse(JSON.stringify(panel.detail))); // as basilcad keeps it
      app.readForPanel(cut);
    };
    cut.objects.forEach((object, n) => (object.id = n + 1));
    app.readForPanel(cut);
    const [first, second] = panel.layout.elements.map(({ side }) => side);
    again(detail => app.changeStuds(detail, 0, 'spacing', '400'));
    assert.deepEqual(studsNow(), [[first, 400], [second, 600]]); // prettier-ignore
    again(detail => app.changeStuds(detail, 0, 'share', '30'));
    const [more, less] = HX.detail(panel.input).flanks.map(({ U }) => U);
    assert.ok(more > less * 1.03, `U ${more} and ${less}`);
    assert.equal(new Set(panel.input.shapes.filter(({ k }) => k > 0.036 && k < 0.1).map(({ k }) => k)).size, 2); // prettier-ignore
    // taking them out of one leaves the other, and new ones start with the sizes of the other
    again(detail => app.chooseStuds(detail, 0, ''));
    assert.deepEqual(studsNow(), [[first, null], [second, 600]]); // prettier-ignore
    assert.equal(panel.input.stillAir.length, 1);
    assert.equal(panel.input.shapes.filter(({ k }) => k > 0.036 && k < 0.07).length, 1);
    again(detail => app.changeStuds(detail, 1, 'spacing', '450'));
    again(detail => app.chooseStuds(detail, 0, `${wool} + Closed gap`));
    assert.deepEqual(studsNow(), [[`${first},${second}`, 450]]);
    again(detail => app.changeStuds(detail, 1, 'spacing', '300'));
    assert.deepEqual(studsNow(), [[first, 450], [second, 300]]); // prettier-ignore
    // insulation that runs past the floor is one object
    const whole = structuredClone(cut);
    whole.objects = whole.objects.filter(({ id }) => id !== 4);
    Object.assign(
      whole.objects.find(({ id }) => id === 2),
      { start: [215, -1000], end: [265, 1000] },
    );
    app.openInPanel({ id: 'whole', drawing: whole, detail: { airs } });
    app.readForPanel(whole);
    app.chooseStuds(panel.detail, 0, wool);
    assert.deepEqual(studsNow().map(([sides]) => sides.split(',').length), [2]); // prettier-ignore
    // two walls that both go on downwards can be told apart
    const pair = structuredClone(cut);
    pair.objects = [part('Insulation', 0, -1000, 100, 500), part('Insulation', 2000, -1000, 2100, 500), part('Slab', 0, 500, 2100, 700)].map((object, n) => ({ ...object, id: n + 1 })); // prettier-ignore
    app.openInPanel({ id: 'pair', drawing: pair, detail: { airs: [{ at: [1000, 0], kind: 'room' }] } });
    app.readForPanel(pair);
    app.chooseStuds(panel.detail, 0, wool); // the right one: elements are read from there
    app.readForPanel(pair);
    const both = app.plainParts().filter(({ kind }) => kind === 'wall');
    assert.equal(both.length, 2);
    assert.deepEqual(both.map(({ studs }) => !!studs), [false, true]); // prettier-ignore
    assert.deepEqual(both.map(({ spots }) => [spots[0].n, spots[0].of]), [[1, 2], [2, 2]]); // prettier-ignore

    {
      // membranes drawn as lines: a polyline round the corner of the room, by its type
      const line = (id, type, ...points) => ({ id, kind: 'poly', type, points }),
        withLines = (...lines) => {
          const { drawing } = drawn('w_tf_brick', 'wall');
          read('w_tf_brick', 'wall');
          app.readForPanel({ ...drawing, objects: [...drawing.objects, ...lines] });
          return app.plainParts();
        },
        { drawing: frame } = drawn('w_tf_brick', 'wall'),
        wool35 = frame.objects.find(o => o.type === name('mw35')),
        inner = wool35.end[0],
        [plain] = withLines(),
        sheets = part => part.design.layers.filter(l => app.MATERIALS[l.id].mem).map(l => l.id);
      assert.deepEqual(sheets(plain), []);
      const [lined] = withLines(line(90, name('vcl_foil'), [inner + 4, -1000], [inner + 4, 1000], [-300, 1000]));
      assert.deepEqual(lined.sheets, { [lined.drawn.length - 1]: { id: 'vcl_foil', ids: [90] } });
      assert.deepEqual(sheets(lined), ['vcl_foil']);
      // sealed airtight, which is kept for the joint
      const joint = lined.drawn.length - 1,
        { key } = app.sealableJoints(lined)[joint],
        next = app.clone(lined.design);
      next.layers.find(l => l.id === 'vcl_foil').sealed = 1;
      const sealing = app.fixForDetail(next, lined.design, lined);

      assert.deepEqual(sealing.sealed, { [key]: true });
      panel.detail = app.cleanDetail({ ...panel.detail, sealed: [key, 5] });
      const [tight] = app.plainParts();
      assert.equal(tight.design.layers.find(l => l.id === 'vcl_foil').sealed, 1);
      assert.deepEqual(app.sealableJoints(tight), { [joint]: { key, sealed: true } });
      assert.equal(lined.design.layers.findIndex(l => l.id === 'vcl_foil'), lined.design.layers.findIndex(l => l.id === 'gyp') - 1); // prettier-ignore
      assert.equal(lined.origins.length, lined.design.layers.length);
      // on both outer faces, and from plain words
      const [faced] = withLines(line(91, 'VCL', [inner + 13, -900], [inner + 13, 900]), line(92, 'Breather membrane', [0, -1000], [0, 1000])); // prettier-ignore
      assert.deepEqual([sheets(faced), faced.design.layers[0].id, faced.design.layers.at(-1).id], [['brm', 'vcl_pe'], 'brm', 'vcl_pe']); // prettier-ignore
      // on one half only, so the two sides are not alike
      const halves = withLines(line(93, 'VCL', [inner, 0], [inner, 1000]));
      assert.deepEqual(Object.fromEntries(halves.map(p => [p.sides.join(), sheets(p)])), {
        bottom: [],
        top: ['vcl_pe'],
      });
      // in the middle of a layer, too short, or no membrane
      const [none] = withLines(line(94, 'VCL', [inner - 50, -1000], [inner - 50, 1000]), line(95, 'VCL', [inner, 0], [inner, 200]), line(96, 'Hidden edge', [inner, -1000], [inner, 1000])); // prettier-ignore
      assert.deepEqual([sheets(none), app.linesElsewhere([none])], [[], [{ typeName: 'VCL', membrane: 'vcl_pe', ids: [94, 95] }]]); // prettier-ignore
      // a drawn one is changed in the drawing, others here
      const change = (part, edit) => {
        const next = app.clone(part.design);
        edit(next.layers);
        return app.fixForDetail(next, part.design, part);
      };
      assert.equal(
        change(lined, layers => (layers.find(l => l.id === 'vcl_foil').id = 'vcl_smart')),
        null,
      );
      assert.deepEqual(Object.values(change(lined, layers => layers.splice(layers.findIndex(l => l.id === 'osb'), 0, { id: 'brm', d: 0 })).membranes), ['brm']); // prettier-ignore
      // in a ceiling too, and in the room on the other side
      const ceiling = drawn('l_cold_br', 'roof').drawing,
        board = ceiling.objects.at(-1);
      read('l_cold_br', 'roof');
      app.readForPanel({ ...ceiling, objects: [...ceiling.objects, line(97, 'VCL', [-1000, board.end[1]], [1000, board.end[1]])] }); // prettier-ignore
      assert.deepEqual(
        Object.values(app.plainParts()[0].sheets).map(s => s.id),
        ['vcl_pe'],
      );
      assert.equal(app.plainParts()[0].design.layers.at(-2).id, 'vcl_pe');
    }
    // joists of a cold loft are lower than its insulation
    read('l_cold_br', 'roof');
    app.chooseStuds(panel.detail, 0, name('mw44'));
    const joists = () =>
      app
        .plainParts()[0]
        .design.layers.filter(l => l.id === 'mw44')
        .map(l => [l.d, !!l.bridged]);
    assert.deepEqual(joists(), [[170, false], [100, true]]); // prettier-ignore
    app.changeStuds(panel.detail, 0, 'depth', '400');
    assert.deepEqual(joists(), [[270, true]]);
    app.changeStuds(panel.detail, 0, 'depth', '150');
    app.changeStuds(panel.detail, 0, 'share', '8');
    assert.deepEqual([joists()[1], app.plainParts()[0].design.frameShare], [[150, true], 0.08]);
    read('w_tf_brick', 'wall');
    // the coldest surface of the detail is followed too
    panel.result = { factor: 0.618 };
    assert.equal(app.plainParts()[0].design.conditions.weakSpot, 0.61);

    // only λ is known: the moisture values are those of a like material. Without a sheet a flat roof gets one
    const box = (type, a, b, c, d) => ({ kind: 'rect', type, start: [a, b], end: [c, d] }),
      types = ['Cork slabs, λ 0.041', 'Deck, λ 2'].map(type => ({ name: type })),
      own = {
        ...{ format: 'basil-drawing', version: 10, types, layers: [] },
        objects: [box(types[0].name, -1000, 200, 1000, 300), box(types[1].name, -1000, 0, 1000, 200)],
      },
      roofOf = detail => {
        app.openInPanel({ id: 'own', drawing: own, detail });
        app.readForPanel(own);
        app.setAir(panel.layout.regions.find(({ at }) => at[1] < 0), 'room'); // prettier-ignore
        app.readForPanel(own);
        return app.plainParts()[0];
      },
      flat = roofOf({ roof: 'flat' }),
      loft = roofOf({ roof: 'shed' });
    assert.deepEqual([flat.design.element, flat.design.layers[0].id, flat.needsSheet], ['flat', 'epdm', true]);
    assert.equal(flat.layers[0].like, name('cork'));
    const cork = flat.design.materials[flat.layers[0].id];
    assert.deepEqual([cork.k, cork.mu], [0.041, app.MATERIALS.cork.mu]);
    assert.deepEqual([loft.design.element, loft.design.layers[3].d], ['loft', 1000]);
    for (const { design: each } of [flat, loft])
      assert.ok(app.analysisOf(each, app.engineInput(each), HX.assess(app.engineInput(each))).judgement.headline);
  },
};
runChecks(CHECKS, process.argv[2]);
