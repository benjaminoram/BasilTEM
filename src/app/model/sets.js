// ---------- the open set of build-ups ----------
// { id, name, current, unsaved, buildUps, junctions }. Such as all the walls of one building.
//   buildUps   list of { design, result }. result: main figures of its last calculation, or null
//   current    position of the build-up that every page shows
//   junctions  where the build-ups meet windows and each other, see junctions.js
//   unsaved    the set has changed since it was saved or opened
const UNTITLED_SET = 'Untitled set',
  MAX_SET_NAME = 80,
  MAX_BUILD_UPS = 200;
const cleanSetName = name => String(name ?? '').trim().slice(0, MAX_SET_NAME) || UNTITLED_SET; // prettier-ignore
const currentBuildUp = () => state.set.buildUps[state.set.current];
const setOf = (buildUps, name) => ({
  id: newId(),
  name: cleanSetName(name),
  current: 0,
  unsaved: false,
  buildUps,
  junctions: [],
});
const newSet = (design, name) => setOf([{ design, result: null }], name);
// True for the example that a new user sees, until something is changed or saved
const isUntouched = () => !state.set.unsaved && state.set.buildUps.length === 1 && !savedSet(state.set.id);

// ---------- finished calculations, to go back to a build-up without waiting ----------
const KEPT_ANALYSES = 6;
let finished = []; // latest first: { text of the design, weatherFile, cases }
function keepAnalysis() {
  if (!isCurrent() || state.cases.some(c => c.studs)) return;
  const text = JSON.stringify(state.design),
    others = finished.filter(kept => kept.text !== text);
  finished = [{ text, weatherFile: state.weatherFile, cases: state.cases }, ...others].slice(0, KEPT_ANALYSES);
}
function keptCases() {
  const text = JSON.stringify(state.design);
  return finished.find(kept => kept.text === text && kept.weatherFile === state.weatherFile)?.cases;
}

// ---------- changes of the set ----------
function showBuildUp(index) {
  if (index === state.set.current || !state.set.buildUps[index]) return;
  keepAnalysis();
  state.set.current = index;
  showChange({ other: true, now: true });
}
function changeSet(change) {
  rememberForUndo();
  keepAnalysis();
  change(state.set);
  state.set.unsaved = true;
  showChange({ other: true, now: true });
}
// EW1 is followed by EW2. Empty if the last short name has no number
function nextShortName() {
  const names = state.set.buildUps.map(b => b.design.shortName).filter(Boolean),
    [, prefix, digits] = names.at(-1)?.match(/^(.*?)(\d+)$/) || [];
  if (!digits) return '';
  const used = names.filter(name => name.startsWith(prefix)).map(name => +name.slice(prefix.length) || 0);
  return prefix + String(Math.max(...used) + 1).padStart(digits.length, '0');
}
const withOwnId = (design, buildUps) =>
  buildUps.some(b => b.design.id === design.id) ? { ...design, id: newId() } : design;
function addBuildUp(design) {
  changeSet(set => {
    set.buildUps.push({ design: withOwnId(design, set.buildUps), result: null });
    set.current = set.buildUps.length - 1;
  });
}
// Adds a build-up at the end and stays with the current one
function appendBuildUp(design, result) {
  rememberForUndo();
  state.set.buildUps.push({ design, result });
  state.set.unsaved = true;
  showChange({ labelsOnly: true });
}
// A new build-up in the same place and room as the current one
function addConstruction(constructionId) {
  const design = { ...clone(state.design), id: newId(), location: '', shortName: nextShortName() };
  putConstruction(design, constructionId);
  addBuildUp(design);
}
function duplicateBuildUp(index) {
  const { design, result } = clone(state.set.buildUps[index]);
  changeSet(set => {
    set.current = index + 1;
    set.buildUps.splice(index + 1, 0, { design: { ...design, id: newId(), shortName: nextShortName() }, result });
  });
}
function removeBuildUp(index) {
  if (state.set.buildUps.length < 2) return;
  changeSet(set => {
    set.buildUps.splice(index, 1);
    if (index < set.current || set.current === set.buildUps.length) set.current--;
  });
}
function renameSet(name) {
  rememberForUndo();
  state.set.name = cleanSetName(name);
  state.set.unsaved = true;
  showChange({ labelsOnly: true });
}
function openSet(set) {
  rememberForUndo();
  keepAnalysis();
  state.set = set;
  showChange({ other: true, now: true });
}
