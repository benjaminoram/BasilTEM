// ---------- calculations in the background ----------
// The engine runs in a Web Worker made from the text of its own script, so that the page stays responsive.
let workerUrl = null;
const mainStops = new Set(); // each ends a running calculation of the design in use
function stopMain() {
  mainStops.forEach(stop => stop());
  mainStops.clear();
}

// Runs inside the worker, where HX is the engine
function workerMain() {
  onmessage = ({ data: { kind, inputs } }) => {
    try {
      const share = (done, i) => postMessage({ progress: (i + done) / inputs.length }),
        run = kind.endsWith('studs')
          ? HX.assessStuds
          : ({ junctions: HX.junction, detail: HX.detail }[kind] ?? HX.assess),
        results = kind === 'benchmark' ? HX.benchmark() : inputs.map((input, i) => run(input, p => share(p, i)));
      postMessage({ results });
    } catch (error) {
      postMessage({ error: error.message });
    }
  };
}
function newWorker() {
  workerUrl ??= URL.createObjectURL(
    new Blob([`${$('engine').textContent}\n(${workerMain})()`], { type: 'text/javascript' }),
  );
  return new Worker(workerUrl);
}
const isStudJob = kind => kind.endsWith('studs');
// kind: 'main' or 'studs' for the design in use, which stopMain() ends, 'benchmark', 'side', 'side studs', 'junctions'
// or 'detail'.
// onStart gets the function that ends the calculation
function runJob(kind, inputs = [], onProgress = () => {}, onStart = () => {}) {
  let worker;
  try {
    worker = newWorker();
  } catch {
    // no workers here, such as in some previews: calculate in the page
    const run = isStudJob(kind) ? HX.assessStuds : ({ junctions: HX.junction, detail: HX.detail }[kind] ?? HX.assess);
    return new Promise(resolve => setTimeout(resolve)).then(() =>
      kind === 'benchmark' ? HX.benchmark() : inputs.map(i => run(i)),
    );
  }
  return new Promise((resolve, reject) => {
    const stop = () => {
      worker.terminate();
      mainStops.delete(stop);
    };
    onStart(stop);
    if (kind === 'main' || kind === 'studs') mainStops.add(stop);
    worker.onmessage = ({ data: { progress, results, error } }) => {
      if (progress != null) return onProgress(progress);
      stop();
      if (error) reject(Error(error));
      else resolve(results);
    };
    worker.onerror = event => {
      stop();
      reject(Error(event.message || 'The calculation could not start in this browser.'));
    };
    worker.postMessage({ kind, inputs });
  });
}
const percent = share => Math.round(share * 100) + '%';

// ---------- the design in use ----------
const TYPING_DELAY = 350; // ms without an edit before a recalculation starts
let calculationTimer = 0,
  calculationNumber = 0; // a newer number means that a running calculation is out of date
function scheduleCalculation(delay = TYPING_DELAY) {
  clearTimeout(calculationTimer);
  calculationNumber++; // a running calculation is of an earlier design
  calculationTimer = setTimeout(calculate, delay);
}
function cancelCalculation() {
  clearTimeout(calculationTimer);
  calculationNumber++;
  stopMain();
  showBusy();
}
const MOST_WORKERS = 4;
const workerCount = () => clamp((navigator.hardwareConcurrency || 2) - 1, 1, MOST_WORKERS);
// Runs one job for each case, several at a time, in the given order. run(case, report progress from 0 to 1)
async function forEachCase(cases, run, onProgress) {
  const waiting = [...cases],
    shares = new Map();
  const work = async () => {
    while (waiting.length) {
      const next = waiting.shift(),
        report = share => {
          shares.set(next, share);
          onProgress([...shares.values()].reduce((a, b) => a + b, 0) / cases.length);
        };
      await run(next, report);
      report(1);
    }
  };
  await Promise.all(Array.from({ length: Math.min(workerCount(), cases.length) }, work));
}
const ofCases = cases => (cases.length > 1 ? ` ${cases.length} conditions` : '');

async function calculate() {
  stopMain();
  const number = ++calculationNumber,
    isLatest = () => number === calculationNumber,
    design = clone(state.design);
  if (design.layers.every(l => material(l.id, design).mem)) return showBusy('Add at least one layer to calculate');
  try {
    const cases = casesOf(design),
      busy = share => isLatest() && showBusy(`Calculating${ofCases(cases)}, ${percent(share)}`);
    showBusy(`Calculating${ofCases(cases)}…`);
    await forEachCase(
      cases,
      async (c, report) => {
        const input = engineInput(c.design, state.weatherFile),
          [result] = await runJob('main', [input], report);
        c.analysis = analysisOf(c.design, input, result);
      },
      busy,
    );
    if (!isLatest()) return;
    for (const c of cases) {
      Object.assign(c.design, labelsOf(state.design)); // they can change during the calculation
      if (c.analysis.input.studs) c.studs = 'waiting';
    }
    setCases(cases);
    keepResult();
    showBusy();
    render();
    if (isChecking()) await calculateStuds(cases, isLatest);
  } catch (error) {
    if (!isLatest()) return;
    stopMain();
    calculationNumber++;
    showBusy('The calculation stopped: ' + error.message);
  }
}

// The section across a stud takes several times as long as the plain area, so it follows once those results are shown,
// starting with the case on the page and then the worst.
async function calculateStuds(cases, isLatest) {
  const name = studName(cases[0].design),
    busy = share =>
      isLatest() &&
      showBusy(`Checking along the ${name}s in${ofCases(cases) || ' these conditions'}, ${percent(share)}`),
    order = byRisk(cases).sort((a, b) => (b.id === state.shownCase) - (a.id === state.shownCase));
  busy(0);
  await forEachCase(
    order,
    async (c, report) => {
      if (!isLatest()) return;
      c.studs = 'running';
      const { input, result } = c.analysis;
      try {
        const [studs] = await runJob('studs', [{ ...input, years: result.years }], report);
        if (!isLatest()) return;
        addStuds(c, studs);
        c.studs = null;
      } catch (error) {
        if (!isLatest()) return;
        c.studs = 'failed';
        console.warn(error);
      }
      // the case on the page stays until all are checked, so that it does not change while it is read
      if (isChecking()) {
        if (c.id === state.shownCase) showCase(c.id);
        showStudResults();
      }
    },
    busy,
  );
  if (!isLatest()) return;
  setCases(cases);
  showBusy();
  keepResult();
  showStudResults();
}
function showStudResults() {
  // pages with fields are not drawn again, because the user may be typing by now
  if (['results', 'report'].includes(state.page)) render();
  else drawCharts();
}

// ---------- suggested changes ----------
const FIX_YEARS = [3, 5]; // fewest and most years to simulate a change
async function testFixes() {
  const { analysis } = state,
    isCurrentRun = () => state.fixes === 'running' && state.analysis === analysis,
    show = (message = '') => $('fixes') && ($('fixes').innerHTML = fixesPanel() + message);
  state.fixes = 'running';
  show();
  try {
    const options = { years: clamp(analysis.result.years, ...FIX_YEARS) },
      fixes = possibleFixes(analysis),
      inputs = fixes.map(fix => engineInput(fix.design, state.weatherFile, options)),
      results = await runJob('side', inputs, p => isCurrentRun() && showBusy('Testing changes, ' + percent(p)));
    if (!isCurrentRun()) return;
    showBusy();
    state.fixes = fixes
      .map((fix, i) => ({ ...fix, analysis: analysisOf(fix.design, inputs[i], results[i]) }))
      .sort((a, b) => a.analysis.judgement.score - b.analysis.judgement.score);
    show();
  } catch (error) {
    if (!isCurrentRun()) return;
    showBusy();
    state.fixes = null;
    show(`<p>The test stopped: ${escapeHtml(error.message)}</p>`);
  }
}

// ---------- checks on the report page ----------
async function runBenchmark() {
  state.benchmark = 'running';
  render();
  try {
    state.benchmark = await runJob('benchmark');
  } catch (error) {
    state.benchmark = null;
    notify('The benchmark stopped: ' + error.message);
  }
  render();
}
// Differences between the standard grid and a finer one
function compareGrids(standard, fine) {
  const largest = difference => Math.max(...standard.positions.map((p, i) => difference(p, fine.positions[i]))),
    index = largest((a, b) => Math.abs(a.maxFinalYear - b.maxFinalYear)),
    humidity = largest((a, b) => {
      const other = finalYear(b.RH);
      return Math.max(...finalYear(a.RH).map((rh, day) => Math.abs(rh - other[day])));
    }),
    yearlyWater = result => mean(finalYear(result.totalWater)),
    water = Math.abs(yearlyWater(standard) / yearlyWater(fine) - 1) * 100,
    verdict =
      index < 0.5 && water < 3
        ? 'The standard grid is fine enough for this design.'
        : 'The result is sensitive to the grid. Treat borderline values with care.';
  return `Compared with ${fine.cells.length} cells and half-hour steps: mould index differs by at most ${formatNumber(index, 2)}, daily humidity by at most ${formatNumber(humidity, 1)} percentage points, and total water by ${formatNumber(water, 1)}%. ${verdict}`;
}
let gridCheckNumber = 0;
async function checkGrid() {
  const number = ++gridCheckNumber,
    { design, result } = state.analysis,
    isCurrentRun = () => number === gridCheckNumber && state.gridCheck === 'running',
    years = Math.min(3, result.years);
  state.gridCheck = 'running';
  render();
  let outcome;
  try {
    const inputs = [{ years }, { years, refine: 1.8, substeps: 2 }].map(options =>
        engineInput(design, state.weatherFile, options),
      ),
      results = await runJob('side', inputs, p => isCurrentRun() && showBusy('Checking, ' + percent(p)));
    outcome = compareGrids(...results);
  } catch (error) {
    outcome = 'The check stopped: ' + error.message;
  }
  if (!isCurrentRun()) return; // the design has changed in the meantime
  showBusy();
  state.gridCheck = outcome;
  render();
}
