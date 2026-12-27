// ---------- state of the app ----------
const state = {
  design: null, // the design in use
  analysis: null, // last calculated { design, input, result, judgement }. Its design can be older than the one in use
  stale: true, // the design has changed since the analysis
  past: [], // earlier designs as text, for undo
  future: [], // undone designs, for redo
  studs: null, // of the analysis: null, 'running' or 'failed'. Its result is in analysis.result.studs
  weatherFile: null, // hourly year from the user's own file
  fixes: null, // null, 'running' or [{ title, why, analysis }]
  gridCheck: null, // null, 'running' or the outcome as text
  benchmark: null, // null, 'running' or a list of compared values

  page: 'results',
  playing: 0, // timer that plays the year, 0 while it is still
  filmDay: 0, // position in result.film shown in the section
  position: 0, // index of the assessed position shown in the charts
  chosenPosition: null, // the position that the user chose, to find it again after a recalculation
  askedToDelete: null, // id of the saved analysis whose delete button was pressed once
  library: { section: 'constructions', query: '' },
  mouldCalculator: { temperature: 16, humidity: 88, mouldClass: 1 },
  setup: null, // draft of the guided setup while it is open, see setup.js
  picker: null, // open library dialog: { kind: 'construction' or 'material', query, layer or insertAt }
};
const UNDO_STEPS = 60;
const onChange = []; // functions of the controller that run after every edit

function designChanged(options) {
  store.set('current', state.design);
  Object.assign(state, { fixes: null, gridCheck: null, studs: null, stale: true });
  onChange.forEach(run => run(options));
}
function rememberForUndo() {
  state.past.push(JSON.stringify(state.design));
  if (state.past.length > UNDO_STEPS) state.past.shift();
  state.future = [];
}
// Every edit goes through here. change(design) edits the design in place. options.now: recalculate without delay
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
function moveThroughHistory(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(state.design));
  state.design = JSON.parse(from.pop());
  designChanged();
}
const undo = () => moveThroughHistory(state.past, state.future);
const redo = () => moveThroughHistory(state.future, state.past);

// ---------- assessed position shown in the charts ----------
const positionKey = ({ kind, left, right }, design) =>
  [design.id, kind, design.layers[left]?.id, design.layers[right]?.id].join('|');
function choosePosition(index) {
  const { result, design } = state.analysis;
  state.position = index;
  state.chosenPosition = positionKey(result.positions[index], design);
}
// Adds the results along the studs, once they are there. The analysis stays the same object, so that work that was started
// from it carries on.
function addStuds(studs) {
  const { analysis } = state,
    { design, input, result } = analysis;
  Object.assign(analysis, analysisOf(design, input, withStuds(result, studs)));
  setAnalysis(analysis);
}
function setAnalysis(analysis) {
  const { result, design } = analysis,
    kept = result.positions.findIndex(p => positionKey(p, design) === state.chosenPosition);
  Object.assign(state, { analysis, stale: false, position: kept >= 0 ? kept : worstPosition(result) });
}
