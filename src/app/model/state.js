// ---------- state of the app ----------
const state = {
  set: null, // the open set of build-ups, see sets.js
  // the design in use, which is the current build-up of the set
  get design() {
    return currentBuildUp().design;
  },
  set design(design) {
    currentBuildUp().design = design;
  },
  cases: null, // the conditions of the last calculation, see cases.js. Their design can be older than the one in use
  shownCase: null, // id of the case on the pages
  chosenCase: null, // id of the case that the user chose, or null for the worst
  // { design, input, result, judgement } of the case shown, or null
  get analysis() {
    return shownCase()?.analysis ?? null;
  },
  get studs() {
    return shownCase()?.studs ?? null;
  },
  stale: true, // the design has changed since the analysis
  past: [], // earlier versions of the set as text, for undo
  future: [], // undone versions, for redo
  weatherFile: null, // hourly year from the user's own file
  fixes: null, // null, 'running' or [{ title, why, apply, analysis }]
  gridCheck: null, // null, 'running' or the outcome as text
  benchmark: null, // null, 'running' or a list of compared values

  page: 'results',
  palettes: {
    folded: {}, // by id, those folded on a wide screen. Kept in the browser
    moved: {}, // by id, how far one was dragged: [x, y] in px
    open: null, // id of the one that is out of the dock on a phone
    chart: 'mould', // tab of the charts
  },
  pickedLayer: null, // index of the layer marked in the drawing
  drawing: 'months', // or 'day': what the results page shows of the section
  playing: 0, // timer that plays the year, 0 while it is still
  filmDay: 0, // position in result.film shown in the section
  position: 0, // index of the assessed position shown in the charts
  chosenPosition: null, // the position that the user chose, to find it again after a recalculation
  askedToDelete: null, // id of the saved set whose delete button was pressed once
  junction: 0, // position of the junction shown on its page
  junctionView: 'temperature', // or 'materials': what its drawing shows
  drawingImport: null, // of a file from basilcad: { junction, error } or { junction, reading, choices }, see drawings.js
  comparison: { chart: 'mould', running: false, progress: '' }, // of the page that compares materials, see compare.js
  library: { section: 'constructions', query: '' },
  mouldCalculator: { temperature: 16, humidity: 88, mouldClass: 1 },
  setup: null, // draft of the guided setup while it is open, see setup.js
  picker: null, // open library dialog: { kind: 'construction', 'material', 'option' or 'junction', query, layer or insertAt, action, chosen }
  afterLeaving: null, // what to do once the user has decided about the unsaved changes of the open set
};
const UNDO_STEPS = 60;
const onChange = []; // functions of the controller that run after every edit

// Stores the open set and draws it again.
// options.other: another build-up is shown than before. now: recalculate without delay. labelsOnly: nothing to recalculate
function showChange(options = {}) {
  store.set('set', state.set);
  if (!options.labelsOnly) {
    Object.assign(state, { fixes: null, gridCheck: null, pickedLayer: null, stale: true });
    state.cases?.forEach(c => (c.studs = null));
  }
  if (options.other) {
    const kept = keptCases();
    Object.assign(state, { cases: null, chosenCase: null });
    if (kept) setCases(kept);
  }
  onChange.forEach(run => run(options));
}
function rememberForUndo() {
  state.past.push(JSON.stringify(state.set));
  if (state.past.length > UNDO_STEPS) state.past.shift();
  state.future = [];
}
function designChanged(options) {
  state.set.unsaved = true;
  currentBuildUp().result = null;
  showChange(options);
}
// Every edit of a design goes through here. change(design) edits it in place
function commit(change, options) {
  rememberForUndo();
  change(state.design);
  designChanged(options);
}
function replaceDesign(design, options) {
  rememberForUndo();
  state.design = design;
  designChanged(options);
}
function changeLabel(label, text) {
  rememberForUndo();
  changeSetting(state.design, label, text);
  state.cases?.forEach(c => Object.assign(c.design, labelsOf(state.design)));
  state.set.unsaved = true;
  showChange({ labelsOnly: true });
}
// Each step holds the whole set, so it also brings back a set or a build-up that was left or removed
function moveThroughHistory(from, to) {
  if (!from.length) return;
  const { id } = state.design;
  keepAnalysis();
  to.push(JSON.stringify(state.set));
  state.set = JSON.parse(from.pop());
  state.set.unsaved = true;
  showChange({ other: state.design.id !== id });
}
const undo = () => moveThroughHistory(state.past, state.future);
const redo = () => moveThroughHistory(state.future, state.past);

// ---------- assessed position shown in the charts ----------
const positionKey = ({ kind, left, right }, design) =>
  [design.id, design.preset, kind, design.layers[left]?.id, design.layers[right]?.id].join('|');
function choosePosition(index) {
  const { result, design } = state.analysis;
  state.position = index;
  state.chosenPosition = positionKey(result.positions[index], design);
}
// Adds the results along the studs, once they are there. The analysis stays the same object, so that work that was started
// from it carries on.
function addStuds({ analysis }, studs) {
  const { design, input, result } = analysis;
  Object.assign(analysis, analysisOf(design, input, withStuds(result, studs)));
}
