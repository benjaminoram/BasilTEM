// ---------- comparing materials for one layer ----------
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
const runComparisonJob = (kind, input, onProgress) =>
  runJob(kind, [input], onProgress, stop => comparisonStops.add(stop));

// Calculates what is missing, several at a time: every condition of each version first, then along the studs in the worst.
// What to do next is looked up in the comparison as it is by then, so that options can be changed in the meantime.
async function runComparison() {
  stopComparison();
  const number = ++comparisonNumber,
    { id } = state.design,
    started = new Map(), // by key, for versions without an outcome: { waiting, done, cases }
    checking = new Set(), // keys of the versions whose studs are being checked
    shares = new Map(), // part done of each running job
    running = new Set(), // promises of the running jobs
    isWanted = () => number === comparisonNumber && state.design.id === id;
  comparedBuildUp = id;
  Object.assign(state.comparison, { running: true, progress: 'Starting…' });
  dropUnusedResults(versionsOf(state.design));
  const [current] = versionsOf(state.design),
    known = !resultOf(current) && outcomeOfCurrent(),
    { results } = calculated;
  if (known) results.set(current.key, known);

  async function calculateCase(version, c, report) {
    const progress = started.get(version.key);
    try {
      if (!canCalculate(c.design)) throw Error('it needs a layer that is not a membrane');
      const input = engineInput(c.design, state.weatherFile),
        [result] = await runComparisonJob('side', input, report);
      c.analysis = analysisOf(c.design, input, result);
      progress.done++;
      if (progress.done === progress.cases.length) results.set(version.key, outcomeOf(progress.cases));
    } catch (error) {
      progress.waiting = [];
      results.set(version.key, { error: error.message });
    }
  }
  async function checkStuds({ key }, report) {
    const outcome = results.get(key),
      { design, input, result } = outcome.analysis;
    try {
      const [studs] = await runComparisonJob('side studs', { ...input, years: result.years }, report);
      results.set(key, { ...outcome, analysis: analysisOf(design, input, withStuds(result, studs)), studs: null });
    } catch (error) {
      results.set(key, { ...outcome, studs: 'failed' });
      console.warn(error);
    }
  }
  function nextJob() {
    const versions = versionsOf(state.design);
    for (const version of versions) {
      if (resultOf(version)) continue;
      if (!started.has(version.key)) {
        const cases = casesOf(version.design);
        started.set(version.key, { cases, waiting: [...cases], done: 0 });
      }
      const next = started.get(version.key).waiting.shift();
      if (next) return report => calculateCase(version, next, report);
    }
    const version = versions.find(v => resultOf(v)?.studs === 'waiting' && !checking.has(v.key));
    if (!version) return null;
    checking.add(version.key);
    return report => checkStuds(version, report);
  }
  function showProgress() {
    if (!isWanted()) return;
    const versions = versionsOf(state.design),
      share = [...shares.values()].reduce((a, b) => a + b, 0),
      each = casesOf(state.design).length,
      done = versions.reduce((sum, v) => sum + (resultOf(v) ? each : (started.get(v.key)?.done ?? 0)), 0),
      withStudChecks = versions.map(resultOf).filter(o => o?.analysis?.input.studs),
      checked = withStudChecks.filter(o => o.studs !== 'waiting').length,
      total = versions.length * each;
    state.comparison.progress =
      done < total
        ? `Calculating ${versions.length} versions${each > 1 ? ` in ${each} conditions` : ''}, ${percent(Math.min(1, (done + share) / total))}`
        : `Checking along the ${studName(state.design)}s, ${percent(Math.min(1, (checked + share) / withStudChecks.length))}`;
    const line = $('comparison')?.querySelector('.row span');
    if (line) line.textContent = state.comparison.progress;
  }
  async function start(job) {
    shares.set(job, 0);
    const finished = results.size;
    await job(share => {
      shares.set(job, share);
      showProgress();
    });
    shares.delete(job);
    if (!isWanted()) return;
    if (results.size !== finished || checking.size) showComparison();
    else showProgress();
  }

  showComparison();
  while (isWanted()) {
    const job = running.size < workerCount() && nextJob();
    if (job) {
      const promise = start(job).then(() => running.delete(promise));
      running.add(promise);
    } else if (running.size) await Promise.race(running);
    else break;
  }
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
