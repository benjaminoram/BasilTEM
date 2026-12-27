// Simulates every construction for three years and compares the results with the stored ones.
//   node tests/constructions.js            all of them, or only the ids you name
//   node tests/constructions.js --update   stores the results of all, after a change that is meant to alter them
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const BASELINE = path.join(__dirname, 'data/constructions.json');
const TOLERANCE = 0.001; // share of the stored value
const CLOSE_TO_ZERO = 0.001; // differences below this do not count

// Conditions differ between the constructions, so that together they cover more of the engine
const VARIANTS = [
  { climate: 'Glasgow', drivingRain: 'main', rainLeak: 1 },
  { climate: 'Miami', designYear: 'warm', drivingRain: 'full' },
  {},
  { climate: 'Oslo', weakSpot: 0, room: 'household' },
];
function simulate(id) {
  const app = require('./load.js'),
    index = app.CONSTRUCTIONS.findIndex(c => c.id === id),
    design = app.newDesign(id);
  Object.assign(design.conditions, VARIANTS[(index % 7) % 4]);
  const input = app.engineInput(design, null, { years: 3 }),
    { result, judgement } = app.analysisOf(design, input, app.HX.assess(input)),
    rounded = value => (value == null ? null : +value.toPrecision(6));
  return {
    headline: judgement.headline,
    status: judgement.status,
    U: rounded(result.U),
    factor: rounded(result.plainFactor),
    bridges: result.bridges.map(b => [b.id, rounded(b.loss), rounded(b.added), rounded(b.factor)]),
    positions: result.positions.map(p => [
      app.placeName(p, design),
      rounded(p.max),
      rounded(p.maxFinalYear),
      rounded(Math.max(...p.RH.slice(-365))),
    ]),
    timber: result.timber.map(t => [t.layer, rounded(t.max), t.decayDays]),
    water: rounded(result.totalWater.at(-1)),
    condensation: rounded(result.monthly.peak * 1000),
    frostCycles: result.frostCycles,
    failedSteps: result.failedSteps,
  };
}
// Paths of the values that differ
function differences(stored, found, at = '') {
  if (typeof stored === 'number' && typeof found === 'number') {
    const allowed = Math.max(CLOSE_TO_ZERO, Math.abs(stored) * TOLERANCE);
    return Math.abs(stored - found) <= allowed ? [] : [`${at}: was ${stored}, now ${found}`];
  }
  if (stored && found && typeof stored === 'object') {
    const keys = new Set([...Object.keys(stored), ...Object.keys(found)]);
    return [...keys].flatMap(key => differences(stored[key], found[key], at ? `${at}.${key}` : key));
  }
  return stored === found ? [] : [`${at}: was ${stored}, now ${found}`];
}

async function simulateAll(ids) {
  const results = {},
    waiting = [...ids];
  const work = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(__filename, { workerData: 'simulate' }),
        next = () => (waiting.length ? worker.postMessage(waiting.shift()) : worker.terminate());
      worker.on('message', ([id, result]) => {
        results[id] = result;
        next();
      });
      worker.on('error', reject);
      worker.on('exit', resolve);
      next();
    });
  await Promise.all(Array.from({ length: Math.min(os.cpus().length, ids.length) }, work));
  return results;
}
async function main() {
  const args = process.argv.slice(2),
    update = args.includes('--update'),
    all = require('./load.js').CONSTRUCTIONS.map(c => c.id),
    named = args.filter(arg => arg !== '--update'),
    ids = update || !named.length ? all : named,
    unknown = ids.filter(id => !all.includes(id));
  if (unknown.length) throw Error('There is no construction called ' + unknown.join(', '));
  const results = await simulateAll(ids);
  if (update) {
    const lines = ids.map(id => `  ${JSON.stringify(id)}: ${JSON.stringify(results[id])}`);
    fs.writeFileSync(BASELINE, `{\n${lines.join(',\n')}\n}\n`);
    return console.log(`stored the results of ${ids.length} constructions`);
  }
  const stored = JSON.parse(fs.readFileSync(BASELINE, 'utf8')),
    removed = named.length ? [] : Object.keys(stored).filter(id => !all.includes(id));
  let changed = 0;
  for (const id of [...ids, ...removed]) {
    const list = stored[id] ? differences(stored[id], results[id]) : ['has no stored result'];
    if (!list.length) continue;
    changed++;
    console.log(`FAIL ${id}\n     ${list.slice(0, 6).join('\n     ')}`);
  }
  console.log(`${ids.length - changed} of ${ids.length} constructions give the stored results`);
  if (changed) process.exitCode = 1;
}

if (isMainThread)
  main().catch(error => {
    console.log('FAIL ' + error.message);
    process.exitCode = 1;
  });
else if (workerData === 'simulate') parentPort.on('message', id => parentPort.postMessage([id, simulate(id)]));
