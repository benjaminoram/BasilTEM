// ---------- saved and exported sets and analyses ----------
const METHOD = 'BS EN 15026:2023',
  SCHEMA = 'basilwet.hygrothermal/2'; // version 1 used short keys in "input". Both can be imported
const SET_SCHEMA = 'basilwet.set/1'; // its buildUps are analyses in the schema above
const STATUSES = ['ok', 'warn', 'fail'];

const savedSets = () => store.get('sets', []);
const savedSet = id => savedSets().find(record => record.id === id);
const isCurrent = () => !!state.cases && !state.stale && !isChecking();

// Main figures, for the lists of build-ups and for other programs
function resultSummary({ result, judgement }) {
  const bridgeLosses = BRIDGES.flatMap(bridge => {
    const effect = effectOf(bridge, result);
    return effect ? [[bridge.recordKey, +effect.added.toFixed(3)]] : [];
  });
  return {
    over: judgement.status,
    head: judgement.headline,
    mould: +judgement.mouldIndex.toFixed(2),
    U: +result.U.toFixed(3),
    ...Object.fromEntries(bridgeLosses),
    wood: judgement.timberMoisture == null ? null : +judgement.timberMoisture.toFixed(1),
    cond: Math.round(result.monthly.peak * 1000),
    years: result.years,
  };
}
function layerSummary(layer, design) {
  const m = material(layer.id, design),
    properties = m.mem ? { sd: m.sd } : { lambda: m.k, mu: m.mu, density: m.rho };
  return {
    material: m.name,
    id: layer.id,
    thickness: m.mem ? 0 : layer.d,
    ...properties,
    ...(layer.airChanges ? { ventilation: layer.airChanges } : {}),
  };
}
const recordOf = ({ design, result }, app) => ({
  schema: SCHEMA,
  id: design.id,
  ...labelsOf(design),
  saved: new Date().toISOString(),
  method: METHOD,
  app,
  input: design,
  result,
  layers: design.layers.map(layer => layerSummary(layer, design)),
});
const setRecordOf = ({ id, name, buildUps, junctions }, app) => ({
  schema: SET_SCHEMA,
  id,
  name,
  saved: new Date().toISOString(),
  app,
  buildUps: buildUps.map(buildUp => recordOf(buildUp, app)),
  junctions: (junctions ?? []).map(junctionRecord),
});
// Puts records of sets in the saved list, in place of any with the same id. False if the browser refuses.
function saveSets(records) {
  const list = savedSets();
  for (const record of records) {
    const i = list.findIndex(saved => saved.id === record.id);
    if (i < 0) list.unshift(record);
    else list[i] = record;
  }
  return store.set('sets', list);
}
function saveOpenSet(app) {
  if (!saveSets([setRecordOf(state.set, app)])) return false;
  state.set.unsaved = false;
  store.set('set', state.set);
  return true;
}
const deleteSaved = id =>
  store.set(
    'sets',
    savedSets().filter(saved => saved.id !== id),
  );
// Keeps the main figures of the worst case once a calculation is done. A set that was saved before then gets them too.
function keepResult() {
  if (!isCurrent()) return;
  const result = resultSummary(worstCase(state.cases).analysis),
    { set, design } = state;
  currentBuildUp().result = result;
  store.set('set', set);
  if (set.unsaved) return;
  const list = savedSets(),
    saved = list.find(record => record.id === set.id)?.buildUps.find(b => b.id === design.id);
  if (!saved || JSON.stringify(saved.result) === JSON.stringify(result)) return;
  saved.result = result;
  store.set('sets', list);
}

// ---------- import ----------
function cleanResult(r) {
  if (!r) return null;
  return {
    over: STATUSES.includes(r.over) ? r.over : 'info',
    head: String(r.head || '').slice(0, 200),
    mould: toNumber(r.mould, 0, 0, 6),
    U: toNumber(r.U, 0, 0, 20),
    wood: r.wood == null ? null : toNumber(r.wood, 0, 0, 500),
    cond: toNumber(r.cond, 0, 0, 1e6),
    years: toNumber(r.years, 0, 0, 100),
  };
}
// A build-up from the record of an analysis, from an open set, or from a bare design
const cleanBuildUp = data => ({
  design: cleanDesign(data?.design || data?.input || data),
  result: cleanResult(data?.result),
});
function withOwnIds(buildUps) {
  const all = [];
  for (const { design, result } of buildUps) all.push({ design: withOwnId(design, all), result });
  return all;
}
function cleanSet(data) {
  if (!Array.isArray(data?.buildUps) || !data.buildUps.length) throw Error('This is not a set exported from this app.');
  if (data.buildUps.length > MAX_BUILD_UPS) throw Error(`A set can hold up to ${MAX_BUILD_UPS} build-ups.`);
  const buildUps = withOwnIds(data.buildUps.map(cleanBuildUp));
  return {
    ...setOf(buildUps, data.name),
    ...(/^[\w-]{4,40}$/.test(data.id) ? { id: data.id } : {}),
    current: Math.trunc(toNumber(data.current, 0, 0, buildUps.length - 1)),
    unsaved: !!data.unsaved,
    junctions: cleanJunctions(data.junctions),
  };
}
// Saves every set in the text and returns them. Analyses outside a set are put together in a new one.
function importSets(text, app) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error('The text is not complete. Copy the whole export and try again.');
  }
  const items = [data].flat(),
    singles = items.filter(item => !item?.buildUps),
    sets = items.filter(item => item?.buildUps).map(item => ({ ...cleanSet(item), unsaved: false }));
  if (singles.length) {
    const buildUps = singles.map(cleanBuildUp),
      name = buildUps.length === 1 ? buildUps[0].design.name : 'Imported build-ups';
    sets.push(cleanSet({ buildUps, name }));
  }
  if (!sets.length) throw Error('This is not an analysis exported from this app.');
  for (const [i, set] of sets.entries()) {
    const isTaken = savedSet(set.id) || set.id === state.set.id || sets.slice(0, i).some(other => other.id === set.id);
    if (isTaken) Object.assign(set, { id: newId(), name: cleanSetName(set.name.slice(0, 68) + ' (imported)') });
  }
  if (!saveSets(sets.map(set => setRecordOf(set, app))))
    throw Error('This browser blocked saving, or its storage is full.');
  return sets;
}

// ---------- what versions before 14 stored ----------
// They saved single analyses, which become one set.
function adoptSingleAnalyses(app) {
  if (store.get('sets', null)) return;
  const buildUps = store.get('saved', []).flatMap(record => {
    try {
      return [cleanBuildUp(record)];
    } catch {
      return []; // it could not be opened before either
    }
  });
  if (buildUps.length) saveSets([setRecordOf(setOf(withOwnIds(buildUps), 'Earlier analyses'), app)]);
}
// Opens a design that was in use, inside the set that holds its saved version if there is one
function setAround(design) {
  const record = savedSets().find(({ buildUps }) => buildUps.some(b => b.id === design.id));
  if (!record) return { ...newSet(design), unsaved: true };
  const set = cleanSet(record);
  set.current = set.buildUps.findIndex(b => b.design.id === design.id);
  set.unsaved = JSON.stringify(set.buildUps[set.current].design) !== JSON.stringify(design);
  if (set.unsaved) set.buildUps[set.current] = { design, result: null };
  return set;
}
