// ---------- comparing materials for one layer ----------
const MAX_WORKERS = 3; // calculations side by side. More would run a phone out of memory
const workerCount = () => clamp((navigator.hardwareConcurrency || 2) - 1, 1, MAX_WORKERS);
let comparisonNumber = 0; // a newer number ends the run before it
let comparedBuildUp = null; // id of the build-up whose comparison was started last
const comparisonStops = new Set(); // end the calculations that are running

function showComparison() {
  if (state.page !== 'compare' || !$('comparison')) return;
  dropTip();
  $('comparison').innerHTML = comparisonResults();
  drawComparisonChart();
}
function stopComparison() {
  comparisonNumber++;
  comparisonStops.forEach(stop => stop());
  comparisonStops.clear();
  state.comparison.running = false;
}
// The next thing to calculate for the comparison as it is now: the plain area of every version first, then along the studs
function nextTask(design, busy) {
  const versions = versionsOf(design).filter(v => !busy.has(v.key)),
    plain = versions.find(v => !resultOf(v));
  if (plain) return { ...plain, kind: 'plain' };
  const studs = versions.find(v => resultOf(v).studs === 'waiting');
  return studs && { ...studs, kind: 'studs' };
}
// The results of the design in use are there already in most cases
function takeCurrentResult(versions) {
  const [current] = versions,
    { analysis, stale, studs } = state;
  if (stale || studs || !analysis || resultOf(current) || calculationKey(analysis.design) !== current.key) return;
  calculated.results.set(current.key, { analysis, studs: null });
}
const runComparisonJob = (kind, input, onProgress) =>
  runJob(kind, [input], onProgress, stop => comparisonStops.add(stop));
async function calculateVersion({ design, key, kind }, results, onProgress) {
  try {
    if (kind === 'plain') {
      if (!canCalculate(design)) throw Error('it needs a layer that is not a membrane');
      const input = engineInput(design, state.weatherFile),
        [result] = await runComparisonJob('side', input, onProgress);
      results.set(key, { analysis: analysisOf(design, input, result), studs: input.studs ? 'waiting' : null });
    } else {
      const { input, result } = results.get(key).analysis,
        [studs] = await runComparisonJob('side studs', { ...input, years: result.years }, onProgress);
      results.set(key, { analysis: analysisOf(design, input, withStuds(result, studs)), studs: null });
    }
  } catch (error) {
    if (kind === 'plain') results.set(key, { error: error.message });
    else results.get(key).studs = 'failed';
  }
}
async function runComparison() {
  stopComparison();
  const number = ++comparisonNumber,
    { id } = state.design,
    busy = new Map(), // share done of what is being calculated, by key
    isWanted = () => number === comparisonNumber && state.design.id === id;
  comparedBuildUp = id;
  Object.assign(state.comparison, { running: true, progress: 'Starting…' });
  takeCurrentResult(versionsOf(state.design));
  dropUnusedResults(versionsOf(state.design));
  const { results } = calculated;

  function showProgress() {
    if (!isWanted()) return;
    const versions = versionsOf(state.design),
      outcomes = versions.map(resultOf),
      plainDone = outcomes.filter(Boolean).length,
      share = [...busy.values()].reduce((a, b) => a + b, 0),
      withStudChecks = outcomes.filter(o => o?.analysis?.input.studs),
      studsDone = withStudChecks.filter(o => o.studs !== 'waiting').length;
    state.comparison.progress =
      plainDone < versions.length
        ? `Calculating ${versions.length} versions, ${percent((plainDone + share) / versions.length)}`
        : `Checking along the studs, ${percent((studsDone + share) / withStudChecks.length)}`;
    const line = $('comparison')?.querySelector('.row span');
    if (line) line.textContent = state.comparison.progress;
  }
  async function work() {
    for (let task; isWanted() && (task = nextTask(state.design, busy));) {
      const { key } = task;
      busy.set(key, 0);
      showProgress();
      await calculateVersion(task, results, share => {
        busy.set(key, share);
        showProgress();
      });
      busy.delete(key);
      if (isWanted()) showComparison();
    }
  }
  showComparison();
  await Promise.all(Array.from({ length: workerCount() }, work));
  if (number !== comparisonNumber) return;
  state.comparison.running = false;
  showComparison();
}

const editComparison = change => {
  changeComparison(state.design, change);
  render();
};
const COMPARE_ACTIONS = {
  compareLayer: index => editComparison(() => newComparison(state.design, +index)),
  compareFrom(index) {
    closePicker();
    const { design } = state;
    if (comparisonOf(design).layer !== +index) changeComparison(design, () => newComparison(design, +index));
    showPage('compare');
    scrollTo(0, 0);
  },
  pickOptions: () => openPicker({ kind: 'option', chosen: [] }),
  toggleOption(id) {
    const { chosen } = state.picker,
      { scrollTop } = $('picker').querySelector('.mid'),
      room = MAX_OPTIONS - comparisonOf(state.design).options.length;
    if (chosen.includes(id)) chosen.splice(chosen.indexOf(id), 1);
    else if (chosen.length < room) chosen.push(id);
    else notify(`Up to ${MAX_OPTIONS} can be compared at once`);
    drawPicker();
    $('picker').querySelector('.mid').scrollTop = scrollTop;
  },
  addPicked() {
    closePicker();
    editComparison(comparison => addOptions(comparison, state.design, state.picker.chosen));
  },
  addOption: id => editComparison(comparison => addOptions(comparison, state.design, [id])),
  addUsualOptions: () =>
    editComparison(comparison => addOptions(comparison, state.design, usualOptions(state.design, comparison.layer))),
  repeatOption(index) {
    editComparison(comparison => repeatOption(comparison, +index));
    $(`option-${+index + 1}-thickness`)?.select();
  },
  removeOption: index => editComparison(({ options }) => void options.splice(+index, 1)),
  matchThickness: by => editComparison(comparison => matchThickness(comparison, state.design, by)),
  runComparison,
  stopComparison() {
    stopComparison();
    showComparison();
  },
  showComparisonChart(key) {
    state.comparison.chart = key;
    showComparison();
  },
  useOption(index) {
    const { design } = state,
      { layer, options } = comparisonOf(design);
    replaceDesign(withOption(design, layer, options[index]), { now: true });
    notify('The build-up now uses this. Undo brings the other back');
  },
  addOptionToSet(index) {
    const { design } = state,
      { layer, options } = comparisonOf(design),
      name = `${design.name}, ${lowerFirst(optionName(options[index], design))}`,
      version = { ...withOption(design, layer, options[index]), id: newId(), shortName: nextShortName(), name: name.slice(0, SETTINGS.name.maxLength) }, // prettier-ignore
      outcome = resultOf(versionsOf(design)[+index + 1]);
    appendBuildUp(version, outcome?.analysis && !outcome.studs ? resultSummary(outcome.analysis) : null);
    notify('Added to the set. The menu at the top opens it');
  },
};
function setOptionThickness(index, value) {
  editComparison(({ options }) => {
    options[index].d = toNumber(value, options[index].d, ...LAYER_LIMITS.d);
  });
}
