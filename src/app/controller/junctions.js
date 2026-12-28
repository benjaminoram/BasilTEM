// ---------- calculating the junctions ----------
let junctionRun = 0; // a newer number means that the junctions have changed since
let stopJunctionRun = () => {};
const JUNCTION_PAGES = ['junctions', 'report'];

// Works out every junction whose result is missing, the one on the page first, and then the changes that could help it
async function calculateJunctions() {
  const number = ++junctionRun;
  stopJunctionRun();
  if (!JUNCTION_PAGES.includes(state.page) || !currentJunction()) return;
  const chosen = junctionContext(currentJunction()),
    others = junctionsOf(state.set).map(junctionContext),
    variants = state.page === 'junctions' ? fixesOf(chosen).map(fix => fix.context) : [],
    missing = new Map(
      [chosen, ...others, ...variants].map(context => [junctionKey(context), context]).filter(([key]) => !junctionResults.has(key)), // prettier-ignore
    ),
    isLatest = () => number === junctionRun,
    show = () => isLatest() && JUNCTION_PAGES.includes(state.page) && showJunctionResults();
  // one after the other, so that the first results show at once and one that fails does not hold up the rest
  for (const [key, context] of missing) {
    try {
      const [result] = await runJob('junctions', [junctionInput(context)], undefined, stop => (stopJunctionRun = stop));
      keepJunctionResult(key, result);
    } catch (error) {
      if (isLatest()) keepJunctionResult(key, { error: error.message });
    }
    if (!isLatest()) return;
    show();
  }
}
// Only the results are drawn again, because the user may be typing in a field
function showJunctionResults() {
  if (state.page === 'report') return void ($('report-junctions').innerHTML = junctionReport());
  dropTip();
  $('junction-list').innerHTML = junctionTable();
  $('junction-result').innerHTML = junctionResultPanel();
  drawJunction();
}

const JUNCTION_ACTIONS = {
  pickJunction: () => openPicker({ kind: 'junction' }),
  addJunction(type) {
    closePicker();
    addJunctions([type]);
    $('junction-detail').scrollIntoView({ block: 'start' });
  },
  addUsualJunctions: () => addJunctions(usualJunctions()),
  showJunction(index) {
    state.junction = +index;
    render();
    calculateJunctions();
    $('junction-detail').scrollIntoView({ block: 'start' });
  },
  duplicateJunction(index) {
    changeJunctions(list => {
      const copy = { ...clone(list[index]), id: newId() };
      copy.name = `${junctionName(copy)} (copy)`.slice(0, MAX_JUNCTION_NAME);
      list.splice(+index + 1, 0, copy);
      state.junction = +index + 1;
    });
  },
  removeJunction(index) {
    changeJunctions(list => list.splice(+index, 1));
    notify('Junction removed. Undo brings it back');
  },
  useJunctionFix(index) {
    const { change } = fixesOf(junctionContext(currentJunction()))[index];
    changeJunctions(() => Object.assign(currentJunction().options, change));
  },
  usualJunctionSettings: () => changeJunctions(() => (currentJunction().options = {})),
  showJunctionView(view) {
    state.junctionView = view;
    showJunctionResults();
    $('junction-result')
      .querySelector(`[data-action=showJunctionView][data-value=${view}]`)
      .focus({ preventScroll: true });
  },
  // The hourly simulation of the wall follows mould at this temperature factor
  checkJunctionMould() {
    const context = junctionContext(currentJunction()),
      { factor } = junctionResult(context),
      index = state.set.buildUps.findIndex(b => 'set:' + b.design.id === context.wallRef);
    if (index < 0) return;
    showBuildUp(index);
    commit(design => changeSetting(design, 'conditions.weakSpot', Math.floor(factor * 100) / 100), { now: true });
    showResultsFromTop();
    notify('The hourly check now follows mould at this junction. Undo takes it back', 5000);
  },
};
