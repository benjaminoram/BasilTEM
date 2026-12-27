// ---------- calculations in the background ----------
// The engine runs in a Web Worker made from the text of its own script, so that the page stays responsive.
let workerUrl = null;
let stopMain = () => {}; // ends the calculation of the design in use, if one is running

// Runs inside the worker, where HX is the engine
function workerMain() {
  onmessage = ({ data: { kind, inputs } }) => {
    try {
      const share = (done, i) => postMessage({ progress: (i + done) / inputs.length }),
        run = kind.endsWith('studs') ? HX.assessStuds : HX.assess,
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
// kind: 'main' or 'studs' for the design in use, which replace the calculation before them, 'benchmark', 'side' or
// 'side studs'. onStart gets the function that ends the calculation
function runJob(kind, inputs = [], onProgress = () => {}, onStart = () => {}) {
  let worker;
  try {
    worker = newWorker();
  } catch {
    // no workers here, such as in some previews: calculate in the page
    const run = isStudJob(kind) ? HX.assessStuds : HX.assess;
    return Promise.resolve().then(() => (kind === 'benchmark' ? HX.benchmark() : inputs.map(i => run(i))));
  }
  return new Promise((resolve, reject) => {
    const stop = () => worker.terminate();
    onStart(stop);
    if (kind === 'main' || kind === 'studs') {
      stopMain();
      stopMain = stop;
    }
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
async function calculate() {
  const number = ++calculationNumber,
    isLatest = () => number === calculationNumber,
    design = clone(state.design);
  if (design.layers.every(l => material(l.id, design).mem)) return showBusy('Add at least one layer to calculate');
  try {
    const input = engineInput(design, state.weatherFile);
    showBusy('Calculating…');
    const [result] = await runJob('main', [input], p => isLatest() && showBusy('Calculating, ' + percent(p)));
    if (!isLatest()) return;
    Object.assign(design, labelsOf(state.design)); // they can change during the calculation
    setAnalysis(analysisOf(design, input, result));
    state.studs = input.studs ? 'running' : null;
    keepResult();
    showBusy();
    render();
    if (input.studs) await calculateStuds({ ...input, years: result.years }, isLatest);
  } catch (error) {
    if (isLatest()) showBusy('The calculation stopped: ' + error.message);
  }
}

// The section across a stud takes several times as long as the plain area, so it follows once those results are shown.
async function calculateStuds(input, isLatest) {
  const isWanted = () => isLatest() && state.studs === 'running',
    name = studName(state.analysis.design);
  showBusy(`Checking along the ${name}s…`);
  try {
    const [studs] = await runJob('studs', [input], p => {
      if (isWanted()) showBusy(`Checking along the ${name}s, ${percent(p)}`);
    });
    if (!isWanted()) return;
    addStuds(studs);
    state.studs = null;
  } catch (error) {
    if (!isWanted()) return;
    state.studs = 'failed';
    console.warn(error);
  }
  showBusy();
  keepResult();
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
