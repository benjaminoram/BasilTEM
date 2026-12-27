// ---------- saved and exported analyses ----------
const METHOD = 'BS EN 15026:2023',
  SCHEMA = 'basilwet.hygrothermal/2'; // version 1 used short keys in "input". Both can be imported
const STATUSES = ['ok', 'warn', 'fail'];

const savedAnalyses = () => store.get('saved', []);
const isCurrent = () => !!state.analysis && !state.stale && state.studs !== 'running';

// Main figures, for the list of saved analyses and for other programs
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
const recordOf = (design, app) => ({
  schema: SCHEMA,
  id: design.id,
  name: design.name,
  saved: new Date().toISOString(),
  method: METHOD,
  app,
  input: design,
  result: isCurrent() ? resultSummary(state.analysis) : null,
  layers: design.layers.map(layer => layerSummary(layer, design)),
});
// Adds records to the saved list, in place of any with the same id. False if the browser refuses.
function saveRecords(records) {
  const list = savedAnalyses();
  for (const record of records) {
    const i = list.findIndex(saved => saved.id === record.id);
    if (i < 0) list.unshift(record);
    else list[i] = record;
  }
  return store.set('saved', list);
}
const deleteSaved = id =>
  store.set(
    'saved',
    savedAnalyses().filter(saved => saved.id !== id),
  );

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
function cleanRecord(record) {
  const design = cleanDesign(record?.input || record),
    saved = new Date(record.saved);
  return {
    schema: SCHEMA,
    id: design.id,
    name: design.name,
    saved: (isNaN(saved) ? new Date() : saved).toISOString(),
    method: METHOD,
    input: design,
    result: cleanResult(record.result),
    layers: design.layers.map(layer => layerSummary(layer, design)),
  };
}
// Saves every analysis in the text and opens the first. Returns how many there were.
function importAnalyses(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error('The text is not complete. Copy the whole export and try again.');
  }
  const records = [data].flat().map(cleanRecord);
  if (!records.length) throw Error('This is not an analysis exported from this app.');
  saveRecords(records);
  replaceDesign(clone(records[0].input));
  return records.length;
}
