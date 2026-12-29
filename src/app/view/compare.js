// ---------- page that compares materials for one layer ----------
function optionName({ id, d, airChanges }, design) {
  if (id === NO_LAYER) return 'Without this layer';
  const m = material(id, design);
  return `${m.name}${m.mem ? '' : `, ${formatNumber(d, d % 1 ? 1 : 0)} mm`}${airChanges ? ', ventilated' : ''}`;
}
const optionSample = ({ id }, design) =>
  `<span class="sw"${id === NO_LAYER ? '' : ` style="background:${materialColour(material(id, design))}"`}></span>`;

function layerChoice(design, chosen) {
  const layers = design.layers.map(({ id, d }, i) => {
    const m = material(id, design),
      size = m.mem ? '' : ` <small>${formatNumber(d, d % 1 ? 1 : 0)} mm</small>`;
    return `<button data-action="compareLayer" data-value="${i}" aria-pressed="${i === chosen}"><span class="sw" style="background:${materialColour(m)}"></span><span>${i + 1}. ${escapeHtml(shortName(id, design))}${size}</span></button>`;
  });
  return `<div class="side">${endNames(design)[0]}</div><div class="row swap">${fromTop(design, layers).join('')}</div><div class="side">${endNames(design)[1]}</div>`;
}
function optionRow(option, index, design, isFull) {
  const m = option.id === NO_LAYER ? null : material(option.id, design),
    isCurrent = index < 0,
    name = escapeHtml(m ? m.name : 'Without this layer');
  let facts = 'The layers beside it touch each other';
  if (m) facts = m.mem ? `sd ${escapeHtml(sdText(m))}` : m.air ? 'Air layer' : `λ ${m.k} W/mK, μ ${vapourText(m.mu)}`;
  let thickness = '';
  if (m && hasThickness(m))
    thickness = isCurrent
      ? `<span>${formatNumber(option.d, option.d % 1 ? 1 : 0)} mm</span>`
      : withUnit(
          `<input type="number" inputmode="decimal" id="option-${index}-thickness" min="${LAYER_LIMITS.d[0]}" max="${LAYER_LIMITS.d[1]}" step="any" value="${option.d}" data-option="${index}" aria-label="Thickness of ${name}">`,
          'mm',
        );
  const repeat = m && hasThickness(m) ? button('+ Thickness', 'repeatOption', { value: index, label: `Try ${m.name} at another thickness`, disabled: isFull }) : '', // prettier-ignore
    remove = isCurrent ? '' : button('✕', 'removeOption', { value: index, label: `Remove ${m ? m.name : 'Without this layer'}` }); // prettier-ignore
  return `<div class="option">${optionSample(option, design)}<div class="nm">${isCurrent ? '<em>In the build-up now</em>' : ''}${name}<small>${facts}</small></div><div class="thk">${thickness}</div><div class="ops">${repeat}${remove}</div></div>`;
}
function optionsPanel(design) {
  const { layer, now: current, options } = comparisonOf(design),
    isFull = options.length >= MAX_OPTIONS,
    now = material(current.id, design),
    usual = usualOptions(design, layer),
    rows = [current, ...options].map((o, i) => optionRow(o, i - 1, design, isFull)),
    canLeaveOut = design.layers.length > 1 && !options.some(o => o.id === NO_LAYER),
    matching =
      options.length && canMatch(now)
        ? `<div class="row"><span class="note">Set every thickness:</span>${button('Same as now', 'matchThickness', { value: 'thickness' })}${button('To insulate as well as now', 'matchThickness', { value: 'resistance' })}</div>`
        : '';
  return `<h3 class="grp">Layer to swap</h3>${layerChoice(design, layer)}
    <h3 class="grp">What to try in its place</h3>
    ${rows.join('')}
    <div class="row" style="margin-top:12px">${button('Choose materials', 'pickOptions', { primary: !options.length, disabled: isFull })}${usual.length && !options.length ? button('Add the usual ones', 'addUsualOptions') : ''}${canLeaveOut ? button('Leave the layer out', 'addOption', { value: NO_LAYER, disabled: isFull }) : ''}</div>
    ${matching && `<div style="margin-top:10px">${matching}</div>`}
    ${isFull ? `<p class="note" style="margin-top:10px">${MAX_OPTIONS} is the most that can be compared at once. Remove one to add another.</p>` : ''}`;
}

// ---------- results ----------
// [heading, text of the figure for { analysis }]. A column in which no version has a figure is left out
const VERSION_FIGURES = [
  ['Mould index', ({ judgement }) => formatNumber(judgement.mouldIndex, 1)],
  ['U-value, W/m²K', ({ result }) => formatNumber(result.U, 2)],
  ['Months with condensation', analysis => String(condensationOf(analysis).shown.likelyMonths)],
  ['Wettest timber', ({ judgement: { timberMoisture: t } }) => (t == null ? '' : formatNumber(t) + '%')],
  ['Total, mm', ({ design }) => formatNumber(totalThickness(design))],
];
const totalThickness = design => design.layers.reduce((sum, l) => sum + (material(l.id, design).mem ? 0 : l.d), 0);
const colourOf = version => SERIES_COLOURS[version.index + 1];

function versionRow(version, { best, warmest, design, figures }) {
  const { option, index } = version,
    outcome = resultOf(version),
    { analysis, studs, error, worst, tested } = outcome || {},
    isCurrent = index < 0,
    tags = [isCurrent && 'Now', version === best && 'Lowest risk', version === warmest && 'Lowest heat loss']
      .filter(Boolean)
      .map(text => `<span class="tag">${text}</span>`)
      .join('');
  let state = error ? 'The calculation stopped: ' + error : 'Not calculated yet';
  if (analysis) state = analysis.judgement.headline;
  if (studs === 'waiting') state += `. Still to check along the ${studName(version.design)}s`;
  if (studs === 'failed') state += `. The check along the ${studName(version.design)}s stopped`;
  const passes = tested && `passes in ${tested.passed} of ${tested.count} conditions`,
    conditions = tested?.count > 1 ? `${analysis.input.studs ? `Between the ${studName(design)}s it ${passes}` : capitalise(passes)}. Worst: ${worst}.` : ''; // prettier-ignore
  const title = `<div class="version-name">${analysis ? icon(analysis.judgement.status) : '<span class="ic none">–</span>'}<span><b>${escapeHtml(optionName(option, design))}</b> ${tags}<small>${escapeHtml(state)}</small>${conditions && `<small>${escapeHtml(conditions)}</small>`}</span></div>`,
    cells = figures.map(
      ([label, textOf]) => `<td class="n" data-label="${label}">${analysis ? textOf(analysis) || '–' : ''}</td>`,
    ),
    buttons = isCurrent
      ? ''
      : button('Use this', 'useOption', { value: index, label: `Use ${optionName(option, design)}` }) +
        button('Add to set', 'addOptionToSet', {
          value: index,
          label: `Add a build-up with ${optionName(option, design)}`,
        });
  return `<tr class="${analysis ? '' : 'empty'}" style="--series:var(--${colourOf(version)})"><td>${title}</td>${cells.join('')}<td><div class="row">${buttons}</div></td></tr>`;
}
const COMPARISON_CHARTS = {
  mould: { name: 'Mould', text: 'Mould index at the worst place in each version, day by day.' },
  humidity: { name: 'Humidity', text: 'Highest humidity at any assessed place in each version, final year.' },
};
function comparisonChart(finished) {
  const chosen = state.comparison.chart,
    tabs = Object.entries(COMPARISON_CHARTS).map(([key, { name }]) =>
      button(name, 'showComparisonChart', { value: key, pressed: key === chosen }),
    ),
    key = finished.map(v => [colourOf(v), escapeHtml(optionName(v.option, state.design))]);
  return `<h3 class="grp">Over time</h3><div class="row swap">${tabs.join('')}</div><p class="chart-note" style="margin-top:8px">${COMPARISON_CHARTS[chosen].text}</p>${chartKey(key)}<div id="chart-comparison"></div>`;
}
function comparisonResults() {
  const { design } = state,
    versions = versionsOf(design),
    { running, progress } = state.comparison;
  if (versions.length < 2)
    return '<p class="note">Add at least one material above. Each version then gets the full simulation, with everything else in this build-up as it is.</p>';
  const finished = versions.filter(v => resultOf(v)?.analysis),
    missing = versions.filter(v => !resultOf(v)),
    ranked = rankVersions(versions),
    figures = VERSION_FIGURES.filter(([, textOf]) => finished.some(v => textOf(resultOf(v).analysis))),
    isSettled = !missing.length && versions.every(v => resultOf(v).studs !== 'waiting'),
    Us = finished.map(v => resultOf(v).analysis.result.U),
    warmest = isSettled && finished.find(v => resultOf(v).analysis.result.U === Math.min(...Us)),
    // the least bad of versions that all fail is no recommendation
    best = isSettled && finished.length > 1 && resultOf(ranked[0]).analysis?.judgement.status !== 'fail' && ranked[0], // prettier-ignore
    run = running
      ? `<div class="row">${button('Stop', 'stopComparison')}<span>${escapeHtml(progress)}</span></div>`
      : missing.length || !isSettled
        ? button(finished.length ? 'Calculate the rest' : `Compare ${versions.length} versions`, 'runComparison', {
            primary: true,
          })
        : '';
  return `${run}
    ${finished.length ? `<table class="versions">${tableHead(['Version', ...figures.map(([label]) => '#' + label), ''])}<tbody>${ranked.map(v => versionRow(v, { best, warmest, design, figures })).join('')}</tbody></table>${comparisonChart(finished)}` : ''}`;
}
function testedText(design) {
  const cases = casesOf(design),
    studs = design.layers.some(l => l.bridged) && hasStuds(design);
  if (cases.length < 2) return placeSummary(cases[0].design);
  return `Each version is tested in ${cases.length} conditions, and its figures are those of the worst. Choose the climate, directions and room on the Conditions page.${studs ? ` The check along the ${studName(design)}s is slow, so it is made in the worst condition only.` : ''}`;
}
function comparePage() {
  const { design } = state;
  if (!design.layers.length)
    return `<div class="wrap"><section>${heading('Compare materials for one layer')}<p>Add a layer on the Build-up page first.</p></section></div>`;
  return `<div class="wrap">
    <section>
      ${heading('Compare materials for one layer', 'Swap one layer for several others and test each version. Your build-up only changes if you choose “Use this”.')}
      ${optionsPanel(design)}
    </section>
    <section>
      ${heading('Results', testedText(design))}
      <div id="comparison">${comparisonResults()}</div>
    </section>
  </div>`;
}
// Highest value at any assessed place, for each day
function highestOf(result, property) {
  const places = result.positions.filter(p => !p.info).map(p => p[property]);
  return Array.from(places[0], (_, day) => Math.max(...places.map(daily => daily[day])));
}
function drawComparisonChart() {
  if (!$('chart-comparison')) return;
  const finished = versionsOf(state.design).filter(v => resultOf(v)?.analysis),
    isMould = state.comparison.chart === 'mould',
    results = finished.map(v => resultOf(v).analysis.result),
    shortest = Math.min(...results.map(r => r.positions[0].M.length)), // some take more years to settle
    data = results.map(r => (isMould ? highestOf(r, 'M').slice(0, shortest) : finalYear(highestOf(r, 'RH')))),
    highest = data.flat().reduce((a, b) => Math.max(a, b), 0);
  lineChart('chart-comparison', {
    startMonth: results[0].startMonth,
    label: COMPARISON_CHARTS[state.comparison.chart].text,
    ...(isMould
      ? { low: 0, high: Math.min(6, Math.ceil(Math.max(3.4, highest + 0.3))), limit: { value: GROWTH_VISIBLE, text: 'Visible growth' } } // prettier-ignore
      : { low: 40, high: 100, unit: '%', digits: 0 }),
    series: finished.map((v, i) => ({
      name: optionName(v.option, state.design),
      colour: colourOf(v),
      data: data[i],
      width: v.index < 0 ? 3.5 : 2,
    })),
  });
}
