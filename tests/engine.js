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
