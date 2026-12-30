// The engine against published figures. Usage: node tests/engine.js [part of a check's name]
const assert = require('assert');
const { runChecks } = require('./check.js');
const { HX, MATERIALS, CLIMATES } = require('./load.js');

const layer = (id, d, airChanges) => ({ id, d, airChanges, m: MATERIALS[id] });
const largest = values => Math.max(...values.map(Math.abs));
const yearlySum = hourly => hourly.reduce((a, b) => a + b, 0) / 1000; // Wh to kWh

const CHECKS = {
  'BS EN 15026 Annex B benchmark'() {
    const values = HX.benchmark(),
      off = values.filter(v => !v.ok);
    assert.equal(values.length, 48);
    assert.deepEqual(off, []);
    const moisture = largest(values.filter(v => v.quantity === 'w').map(v => v.value / v.reference - 1));
    return `48 of 48 values, moisture within ${(moisture * 100).toFixed(2)}%`;
  },
  'generated weather keeps the monthly averages'() {
    const limits = { T: 0.01, p: 0.01, v: 0.001, ghi: 0.001, rain: 0.001 }; // K, then shares
    for (const c of CLIMATES) {
      const weather = HX.makeWeather(c, {}),
        months = Object.fromEntries(Object.keys(limits).map(k => [k, HX.monthlyMeans(weather[k])]));
      for (const key in limits) assert.ok(weather[key].every(Number.isFinite), `${c.name}: ${key} is not a number`);
      for (let m = 0; m < 12; m++) {
        const close = (key, difference) =>
          assert.ok(Math.abs(difference) <= limits[key], `${c.name}, month ${m + 1}: ${key} is off by ${difference}`);
        close('T', months.T[m] - c.temperature[m]);
        close('p', months.p[m] / c.vapourPressure[m] - 1);
        close('v', months.v[m] / c.wind[m] - 1);
        if (c.sun[m] > 5) close('ghi', months.ghi[m] / c.sun[m] - 1);
        if (c.rain[m] > 0.3) close('rain', (months.rain[m] * 24) / c.rain[m] - 1);
      }
    }
  },
  'sun on walls in London'() {
    const weather = HX.makeWeather(
        CLIMATES.find(c => c.name === 'London'),
        {},
      ),
      on = azimuth => yearlySum(HX.planeSun(weather, 90, azimuth)),
      [south, west, north, east] = [0, 90, 180, -90].map(on);
    assert.ok(south > west && south > east && west > 1.2 * north && east > 1.2 * north);
    assert.ok(south > 600 && south < 1000, `south wall ${south} kWh/m2`);
    return `south ${south.toFixed()}, north ${north.toFixed()} kWh/m² a year`;
  },
  // 150 mm concrete, 0.032 wool, plasterboard on dabs, 2 brackets per m2 at 0.036 W/K
  'bracket heat loss against the URSA rainscreen tables'() {
    const published = { 100: 0.35, 120: 0.31, 140: 0.28, 160: 0.25, 180: 0.23, 200: 0.22 };
    for (const [thickness, U] of Object.entries(published)) {
      const wall = HX.steady({
        flow: 'side',
        layers: [
          layer('fcb', 8),
          layer('air', 50, 50),
          layer('mw32', +thickness),
          layer('conc', 150),
          layer('air', 15),
          layer('gyp', 12.5),
        ],
        bridges: [{ id: 'bracket', kind: 'point', perArea: 2, loss: 0.036 }],
      });
      assert.ok(Math.abs(wall.U - U) <= 0.01, `${thickness} mm: ${wall.U.toFixed(3)}, published ${U}`);
    }
  },
  // 9.5 W/m within 0.1, and the warm surface at 16.8 degrees
  'two-dimensional solver against BS EN ISO 10211 test case 2'() {
    const mm = 1e-3,
      ys = HX.gridLines([0, 6 * mm, 11 * mm, 12.5 * mm, 46 * mm, 47.5 * mm]),
      xs = HX.gridLines([0, 1.5 * mm, 15 * mm, 0.05, 0.5]);
    const conductivity = (i, j) => {
      const x = (xs[i] + xs[i + 1]) / 2 / mm,
        y = (ys[j] + ys[j + 1]) / 2 / mm;
      if (y < 6) return 1.15; // concrete
      if (y > 46) return 230; // aluminium
      if (y < 11 && x < 15) return 0.12; // wood
      if (y > 11 && y < 12.5 && x < 15) return 230;
      if (y > 12.5 && x < 1.5) return 230;
      return 0.029; // insulation
    };
    const { flow, fmin } = HX.solveSection(xs, ys, conductivity, 0.06, 0.11);
    assert.ok(Math.abs(flow * 20 - 9.5) <= 0.1, `${flow * 20} W/m`);
    assert.ok(Math.abs(fmin * 20 - 16.8) <= 0.1, `${fmin * 20} degrees`);
    return `${(flow * 20).toFixed(2)} W/m, ${(fmin * 20).toFixed(2)} °C`;
  },
  // 0.540 W within 1%, and the warmest outer surface at 0.805 degrees within 0.005
  'three-dimensional solver against BS EN ISO 10211 test case 4'() {
    const [xs, ys] = [0.05, 0.025].map(half => HX.gradedLines([0, half, 0.5], 0.006)),
      zs = HX.gradedLines([0, 0.4, 0.6, 0.62], 0.006),
      [INSIDE, OUTSIDE] = [-1, -2],
      film = { side: 0.1, level: 0.1 };
    const contentOf = (i, j, k) => {
      const [x, y, z] = [xs[i] + xs[i + 1], ys[j] + ys[j + 1], zs[k] + zs[k + 1]].map(twice => twice / 2);
      if (z > 0.6) return OUTSIDE;
      if (x < 0.05 && y < 0.025) return 50; // iron bar, flush with the outer face
      return z > 0.4 ? 0.1 : INSIDE;
    };
    const solve = HX.conductionBlock(xs, ys, zs, contentOf, { [INSIDE]: film, [OUTSIDE]: film }),
      solved = solve(content => (content === INSIDE ? 1 : 0)),
      flow = solved.flowFrom(INSIDE) * 4,
      warmest = Math.max(...solved.faces.filter(f => f.content === OUTSIDE).map(f => f.surface));
    assert.ok(Math.abs(flow / 0.54 - 1) <= 0.01, `${flow} W`);
    assert.ok(Math.abs(flow + solved.flowFrom(OUTSIDE) * 4) < 1e-5, 'heat is lost on the way');
    assert.ok(Math.abs(warmest - 0.805) <= 0.005, `${warmest} degrees`);
    return `${flow.toFixed(3)} W, ${warmest.toFixed(3)} °C`;
  },
  'chimney stacks behave as they should'() {
    const loft = [layer('mw44', 270), layer('gyp', 12.5)],
      brick = { flues: 1, flueSize: 0.225, wall: 0.1, conductivity: 0.77, air: 'still', flow: 0, gap: 0 },
      stack = { ...brick, wrap: { thickness: 0, height: 0.6 }, breastHeight: 2.4, onPartyWall: false },
      effect = (changes, layers = loft, finest) => HX.stackEffect(layers, { ...stack, ...changes }, 0.1, 0.1, finest),
      plain = effect({}),
      warmer = changes => effect(changes).factor - plain.factor;
    // a stack of insulation loses less than the plain ceiling, by no more than its own area of it (0.62 m square)
    const insulating = effect({ air: 'fill', conductivity: 0.045, wall: 0.2 }, [layer('mw44', 270)]);
    assert.ok(
      insulating.loss < 0 && insulating.loss > -0.16 * 0.62 ** 2,
      `a stack of insulation loses ${insulating.loss} W/K`,
    );
    const fine = effect({}, loft, 0.009);
    assert.ok(Math.abs(fine.loss / plain.loss - 1) < 0.02, `loss depends on the grid: ${plain.loss}, ${fine.loss}`);
    assert.ok(Math.abs(fine.factor - plain.factor) < 0.015, `factor on the grid: ${plain.factor}, ${fine.factor}`);
    // cold flue: the breast far below the ceiling is a plain wall between the room and the flue
    const cold = effect({ air: 'outside' }),
      breast = 1 - 0.25 / (0.25 + 0.1 / 0.77 + 0.13);
    assert.ok(cold.factor < breast && cold.factor > breast - 0.12, `${cold.factor}, flat wall ${breast}`);
    assert.ok(cold.loss > 10 * plain.loss);
    assert.ok(warmer({ wrap: { thickness: 0.1, height: 0.6 } }) > 0.03);
    assert.ok(warmer({ air: 'room', flow: 20 }) > 0.05);
    assert.ok(warmer({ gap: 0.05 }) < -0.05);
    assert.ok(effect({ flues: 4 }).loss > 2 * plain.loss);
    return `one brick flue: ${plain.loss.toFixed(2)} W/K, factor ${plain.factor.toFixed(2)}`;
  },
  // A strip on a half-space, held at one degree with the soil beyond a gap at none, has an exact solution by conformal mapping:
  // the soil becomes a rectangle whose sides are complete elliptic integrals
  'heat flow into the ground against exact solutions'() {
    const YEARLY = (2 * Math.PI) / (365 * 86400),
      long = { half: 4, depth: 0, wall: 0.3, floorR: 1e-6, wallR: 1e-6, openR: 1e-6, k: 1.5, storage: 3e6, omega: 0 },
      elliptic = m => {
        let [a, b] = [1, Math.sqrt(1 - m * m)];
        while (Math.abs(a - b) > 1e-12) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
        return Math.PI / 2 / a;
      },
      ratio = long.half / (long.half + long.wall),
      exact = (long.k * elliptic(ratio)) / elliptic(Math.sqrt(1 - ratio ** 2)) / long.half,
      strip = HX.soilSection({ ...long, finest: 0.01 }).floor;
    assert.ok(Math.abs(strip.room[0] / exact - 1) < 0.02, `${strip.room[0]} W/m²K, not ${exact}`);
    // what leaves the room arrives in the open air
    assert.ok(Math.abs(strip.room[0] + strip.open[0]) < 1e-6);
    // the middle of a very wide floor is a half-space in one dimension: 1 / (R + 1 / √(iωkρc))
    const R = 0.4,
      wide = HX.soilSection({ ...long, half: 500, floorR: R, omega: YEARLY }).floorDeep.room,
      own = 1 / Math.sqrt(2 * YEARLY * long.k * long.storage), // real part of the resistance of the soil, and minus the other
      size = (R + own) ** 2 + own ** 2;
    assert.ok(
      Math.abs(wide[0] / ((R + own) / size) - 1) < 0.02 && Math.abs(wide[1] / (own / size) - 1) < 0.02,
      `${wide}`,
    );
    // floors of BS EN ISO 13370, whose formulas hold within some per cent: U for R = 0.1 and 4 m²K/W, and 16 m wide
    for (const [R, half, U] of [
      [0.1, 4, 0.408],
      [4, 4, 0.148],
      [0.1, 8, 0.247],
    ]) {
      const { floor } = HX.soilSection({ ...long, half, floorR: R + 0.17, openR: 0.04 });
      assert.ok(Math.abs(floor.room[0] / U - 1) < 0.05, `R ${R}: ${floor.room[0]}, ISO 13370 has ${U}`);
    }
    return `${strip.room[0].toFixed(3)} W/m²K for a strip, exactly ${exact.toFixed(3)}`;
  },
  'soil below a floor carries the heat flow of the two-dimensional ground and holds the floor damp'() {
    const { newDesign, engineInput } = require('./load.js');
    const simulated = (change = () => {}) => {
      const design = newDesign('g_lime');
      design.conditions.room = 'low';
      change(design);
      const input = engineInput(design, null, { years: 5 }),
        result = HX.assess(input),
        mean = list => list.slice(-365).reduce((a, b) => a + b, 0) / 365,
        air = HX.makeWeather(input.climate, { altitude: input.altitude, shift: input.shift }).T,
        outdoors = air.reduce((a, b) => a + b, 0) / air.length,
        [face] = result.positions;
      assert.equal(result.failedSteps, 0);
      assert.ok(result.balanceError < 0.1);
      return {
        lost: result.ground.heatLost,
        expected: HX.groundTransfer(input, 1 / result.U - HX.RSI.down).local * (mean(result.room.T) - outdoors) * 8.76,
        humidity: Math.min(...face.RH.slice(-365)),
        coldest: Math.min(...face.T.slice(-365)),
        water: result.ground.waterGained,
        U: result.U,
      };
    };
    const usual = simulated();
    assert.ok(Math.abs(usual.lost / usual.expected - 1) < 0.03, `${usual.lost} kWh/m², not ${usual.expected}`);
    const deep = simulated(design => (design.layers[0].d = 1500));
    assert.ok(Math.abs(deep.lost / usual.lost - 1) < 0.03, `${deep.lost} kWh/m² with 1.5 m of soil`);
    assert.equal(deep.U, usual.U);
    const [edge, middle] = ['cold', 'deep'].map(place => simulated(design => (design.conditions.ground.place = place)));
    for (const { lost, expected } of [edge, middle])
      assert.ok(Math.abs(lost / expected - 1) < 0.03, `${lost} kWh/m², not ${expected}`);
    assert.ok(edge.lost > usual.lost && middle.lost < usual.lost, `${edge.lost} and ${middle.lost} kWh/m²`);
    assert.ok(edge.coldest < middle.coldest - 1, `${edge.coldest} °C at the edge, ${middle.coldest} in the middle`);
    const wet = simulated(design => {
      design.conditions.ground.moisture = 'wet';
      design.layers = [design.layers[0], ...newDesign('b_none').layers.slice(1)];
    });
    assert.ok(wet.humidity > 99.5, `${wet.humidity}% against saturated soil`);
    assert.ok(usual.humidity > 95 && usual.humidity < 99.6);
    assert.ok(wet.water > usual.water);
    return `${usual.lost.toFixed(1)} kWh/m² a year, ${usual.expected.toFixed(1)} expected`;
  },
  // 75 mm phenolic in a 125 mm cavity: the maker publishes 0.13 to 0.19 W/mK for a standard angle post
  'angle posts against the maker’s range'() {
    const losses = ['block_dense', 'block_med', 'block_lwt', 'aac600'].map(block => {
      const wall = HX.steady({
        flow: 'side',
        layers: [layer('brick_f', 102), layer('air', 50), layer('pf', 75), layer(block, 100), layer('gyp', 12.5)],
        bridges: [{ id: 'post', kind: 'line', spacing: 3, shape: 'angle', conductivity: 17 }],
      });
      return wall.bridges[0].loss;
    });
    assert.ok(
      losses.every(loss => loss > 0.12 && loss < 0.2),
      losses.join(' '),
    );
    return losses.map(loss => loss.toFixed(3)).join(' ');
  },
};
runChecks(CHECKS, process.argv[2]);
