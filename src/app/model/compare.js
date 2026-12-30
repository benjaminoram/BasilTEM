// ---------- comparing materials for one layer ----------
// Several versions of the design in use, each with something else in one layer.
// A comparison: { layer, now, options }
//   layer     position of the layer that is swapped
//   now       what the design has there: { id, d, airChanges }
//   options   others like it to try in its place
const NO_LAYER = 'none'; // id of the option that leaves the layer out
const MAX_OPTIONS = 7; // with the current one, as many as there are colours for the chart
const MAX_COMPARISONS = 20; // kept in the browser, one for each build-up
const THICKNESS_STEP = 5; // mm, to which matched thicknesses are rounded up
const hasThickness = m => !m.mem;

const optionOf = ({ id, d, airChanges }) => ({ id, d, ...(airChanges ? { airChanges } : {}) });
const sameOption = (a, b) => a.id === b.id && a.d === b.d && (a.airChanges || 0) === (b.airChanges || 0);

function cleanOption(option, design) {
  if (option?.id === NO_LAYER) return { id: NO_LAYER, d: 0 };
  if (!Object.hasOwn(MATERIALS, option?.id) && !Object.hasOwn(design.materials, option?.id)) return null;
  const m = material(option.id, design),
    d = m.mem ? 0 : toNumber(option.d, typicalThickness(m), ...LAYER_LIMITS.d);
  return optionOf({ id: option.id, d, airChanges: m.air ? toNumber(option.airChanges, 0, ...LAYER_LIMITS.airChanges) : 0 }); // prettier-ignore
}
// The insulation is what people swap most
const usualLayer = design => {
  const insulation = mainInsulation(design);
  if (insulation >= 0) return insulation;
  const thickness = design.layers.map(l => (material(l.id, design).soil ? 0 : l.d));
  return Math.max(0, thickness.indexOf(Math.max(...thickness)));
};
const newComparison = (design, layer = usualLayer(design)) => ({
  layer,
  now: optionOf(design.layers[layer]),
  options: [],
});
// The comparison of a design as it is now. Its layers may have changed since the comparison was stored.
function comparisonOf(design) {
  const kept = store.get('comparisons', {})[design.id];
  if (!Array.isArray(kept?.options)) return newComparison(design);
  const { layers } = design,
    before = cleanOption(kept.now, design),
    options = kept.options.map(o => cleanOption(o, design)).filter(Boolean).slice(0, MAX_OPTIONS), // prettier-ignore
    now = layers[kept.layer] && optionOf(layers[kept.layer]),
    used = now ? options.findIndex(o => sameOption(o, now)) : -1;
  // an option is in the design now, or was taken out again by an undo: it changes places with what was there
  if (used >= 0 && before && !sameOption(before, now)) options[used] = before;
  if (used >= 0 || now?.id === kept.now?.id) return { layer: kept.layer, now, options };
  const layer = layers.findIndex(l => l.id === kept.now?.id); // the layer has moved
  return layer < 0 ? newComparison(design) : { layer, now: optionOf(layers[layer]), options };
}
function storeComparison(design, comparison) {
  const others = Object.entries(store.get('comparisons', {})).filter(([id]) => id !== design.id);
  store.set('comparisons', Object.fromEntries([...others, [design.id, comparison]].slice(-MAX_COMPARISONS)));
}
function changeComparison(design, change) {
  const comparison = comparisonOf(design);
  storeComparison(design, change(comparison) ?? comparison);
}

// ---------- options ----------
// The design with an option in the layer
function withOption(design, layer, option) {
  const version = clone(design);
  if (option.id === NO_LAYER) {
    version.layers.splice(layer, 1);
    return version;
  }
  setLayerMaterial(version, layer, option.id);
  const changed = version.layers[layer];
  changed.d = option.d;
  if (option.airChanges) changed.airChanges = option.airChanges;
  else delete changed.airChanges;
  return version;
}
// A material as an option, as thick as the current layer unless it is of another kind
function materialOption(design, layer, id) {
  const version = clone(design);
  setLayerMaterial(version, layer, id);
  return optionOf(version.layers[layer]);
}
const isNewOption = (option, { now, options }) => ![now, ...options].some(o => sameOption(o, option));
function addOptions(comparison, design, ids) {
  for (const id of ids) {
    const option = id === NO_LAYER ? { id, d: 0 } : materialOption(design, comparison.layer, id);
    if (comparison.options.length < MAX_OPTIONS && isNewOption(option, comparison)) comparison.options.push(option);
  }
}
// The same material once more, a quarter thicker, for the user to set
function repeatOption(comparison, index) {
  const { options, now } = comparison,
    option = { ...(index < 0 ? now : options[index]) };
  do option.d = Math.ceil((option.d * 1.25) / THICKNESS_STEP) * THICKNESS_STEP;
  while (!isNewOption(option, comparison) && option.d < LAYER_LIMITS.d[1]);
  if (options.length < MAX_OPTIONS) options.splice(index + 1, 0, option);
}
const canMatch = m => hasThickness(m) && !m.air;
// Makes every option as thick as the current layer, or thick enough to insulate as well as it does
function matchThickness({ now, options }, design, by) {
  const resistance = now.d / material(now.id, design).k;
  for (const option of options) {
    const m = option.id === NO_LAYER ? null : material(option.id, design);
    if (!m || !canMatch(m)) continue;
    const d = by === 'resistance' ? Math.ceil((resistance * m.k) / THICKNESS_STEP - 1e-6) * THICKNESS_STEP : now.d;
    option.d = clamp(d, ...LAYER_LIMITS.d);
  }
}
// Starting points for people who do not know what to try, by the group of the material in the layer
const USUAL_OPTIONS = {
  Insulation: ['mw35', 'wf_flex', 'cel', 'pir_f', 'eps31'],
  Boards: ['gyp', 'gyp_fib', 'osb', 'mdf_v', 'cbpb'],
  'Plaster and render': ['pl_gyp', 'pl_lime', 'pl_cem', 'pl_clay'],
  Masonry: ['brick_med', 'block_dense', 'block_med', 'aac600', 'brick_perf'],
  'Membranes and coatings': [NO_LAYER, 'vcl_hv', 'vcl_pe', 'brm'],
};
const usualOptions = (design, layer) =>
  (USUAL_OPTIONS[material(design.layers[layer].id, design).cat] || []).filter(id => id !== design.layers[layer].id);

// ---------- versions and their results ----------
// The current design and each option as designs to calculate: [{ option, index, design, key }]. index -1: as it is now
function versionsOf(design) {
  if (!design.layers.length) return [];
  const { layer, now, options } = comparisonOf(design);
  return [now, ...options].map((option, i) => {
    const version = withOption(design, layer, option);
    return { option, index: i - 1, design: version, key: calculationKey(version) };
  });
}
// Equal for designs with equal results
const calculationKey = design =>
  JSON.stringify({ ...design, id: 0, preset: 0, ...Object.fromEntries(LABELS.map(label => [label, 0])) });

// Calculated versions by key: { analysis, worst, tested, studs } or { error }. Those out of use are dropped.
//   analysis   of the condition with the worst outcome
//   worst      name of that condition
//   tested     { count, passed }: how many conditions, and in how many of them there is nothing to warn about
//   studs      null, 'waiting' or 'failed'. The check along the studs is slow, so it is done in the worst condition only
let calculated = { weatherFile: null, results: new Map() };
function resultOf({ key }) {
  if (calculated.weatherFile !== state.weatherFile) calculated = { weatherFile: state.weatherFile, results: new Map() };
  return calculated.results.get(key);
}
function dropUnusedResults(versions) {
  const used = new Set(versions.map(v => v.key));
  for (const key of calculated.results.keys()) if (!used.has(key)) calculated.results.delete(key);
}
const canCalculate = design => !design.layers.every(l => material(l.id, design).mem);

// The outcome of a version from its calculated cases, see cases.js. Only the worst analysis is kept, to save memory
function outcomeOf(cases) {
  const worst = worstCase(cases);
  return {
    analysis: worst.analysis,
    worst: caseName(worst),
    tested: { count: cases.length, passed: cases.filter(c => c.analysis.judgement.status === 'ok').length },
    studs: worst.analysis.input.studs ? 'waiting' : null,
  };
}
// The same for the design in use, from results that are there already. The worst condition is chosen without the studs, as
// for the other versions
function outcomeOfCurrent() {
  if (!isCurrent()) return null;
  const plain = state.cases.map(c => {
      const { design, input, result } = c.analysis;
      return { ...c, analysis: analysisOf(design, input, result.studs ? withoutStuds(result) : result) };
    }),
    outcome = outcomeOf(plain),
    { analysis } = state.cases[plain.indexOf(worstCase(plain))];
  return analysis.result.studs ? { ...outcome, analysis, studs: null } : outcome;
}
// Versions with results first, by verdict, then by risk, then by heat loss
function rankVersions(versions) {
  const ranked = versions.map(version => {
      const analysis = resultOf(version)?.analysis;
      if (!analysis) return { version, keys: [9, 0, 0] };
      const { status, score } = analysis.judgement;
      return { version, keys: [SEVERITY[status], Math.round(score * 20), analysis.result.U] }; // smaller differences of the score mean nothing
    }),
    compare = (a, b) => a.map((key, i) => key - b[i]).find(Boolean) || 0;
  return ranked.sort((a, b) => compare(a.keys, b.keys)).map(r => r.version);
}
