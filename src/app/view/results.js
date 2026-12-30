// ---------- results page: the section is the drawing, with palettes round it ----------
const STATUS_WORDS = { ok: 'Pass', warn: 'Needs attention', fail: 'High risk' };
const figure = (value, text) => `<div><b>${value}</b><span>${text}</span></div>`;
const isLoadedWeather = design => design.conditions.useWeatherFile && !!state.weatherFile;

function placeSummary(design) {
  const c = design.conditions,
    element = ELEMENT(design),
    climate = climateOf(design),
    weather = isLoadedWeather(design)
      ? [`${element.name} in ${state.weatherFile.name} (your weather file)`]
      : [`${element.name} in ${climate.name}, ${climate.country}`, DESIGN_YEARS[c.designYear].name];
  return [
    ...weather,
    !element.outside && 'Facing ' + ORIENTATIONS[c.orientation].name.toLowerCase(),
    isOutdoorWall(design) && DRIVING_RAIN[c.drivingRain].name,
    ROOMS[c.room].name + (isHighLoad(design) ? ', with a high moisture load' : ''),
  ]
    .filter(Boolean)
    .map(text => text + '.')
    .join(' ');
}
function resultBody({ design, result, judgement: j }) {
  const surface = result.positions.find(p => p.kind === 'surface'),
    waiting = isChecking(),
    { cases } = state,
    shown = shownCase(),
    isWorst = shown === worstCase(cases),
    tested =
      cases.length > 1
        ? `<p class="tested">${isWorst ? `Worst of ${cases.length} conditions tested` : 'Not the worst of the conditions tested'}: ${escapeHtml(caseName(shown))}.</p>`
        : '';
  return `<div class="st">${icon(j.status)}${STATUS_WORDS[j.status]}${waiting ? ' so far' : ''}</div>
    <p class="headline">${escapeHtml(j.headline)}</p>${tested}<p class="detail">${escapeHtml(j.detail)}${waiting ? ` The ${studName(design)}s are still being checked, so this can change.` : ''}</p>
    <div class="kpi">${figure(formatNumber(j.mouldIndex, 1), 'Mould index, 0 to 6')}${figure(formatNumber(result.U, 2), 'U-value, W/m²K')}${
      j.timberMoisture == null
        ? figure(formatNumber(Math.max(...finalYear(surface.RH))) + '%', 'Peak humidity, room surface')
        : figure(formatNumber(j.timberMoisture) + '%', 'Wettest timber, by mass')
    }${figure(result.years, 'Years, hour by hour')}</div>`;
}
function layersBody(design) {
  let number = 0;
  const rows = design.layers.map((l, i) => {
    const m = material(l.id, design),
      picked = state.pickedLayer === i,
      sample = m.mem ? '<i class="membrane"></i>' : `<i style="background:${materialColour(m)}"></i>`,
      size = m.mem ? (typeof m.sd === 'number' ? `sd ${formatNumber(m.sd, m.sd < 1 ? 2 : 0)} m` : 'variable sd') : `${formatNumber(l.d, l.d % 1 ? 1 : 0)} mm`, // prettier-ignore
      facts = m.mem ? 'Membrane' : m.air ? 'Air layer' : `λ ${m.k} W/mK, μ ${vapourText(m.mu)}`;
    return `<li><button data-action="pickLayer" data-value="${i}" aria-pressed="${picked}"><b>${m.mem ? '' : ++number}</b>${sample}<span>${escapeHtml(m.name)}${l.airChanges ? ', ventilated' : ''}${picked ? `<small>${facts}</small>` : ''}</span><em>${size}</em></button></li>`;
  });
  return `<div class="end">${endNames(design)[0]}</div><ol class="layer-list">${fromTop(design, rows).join('')}</ol><div class="end">${endNames(design)[1]}</div>`;
}
const checkList = checks =>
  checks
    .map(
      c =>
        `<div>${icon(c.status)}<div><h3>${escapeHtml(c.title)}</h3><b>${escapeHtml(c.value)}</b></div><p>${escapeHtml(c.text)}</p></div>`,
    )
    .join('');

const humidityKey = () =>
  `<div class="row" style="font-size:14px;margin-bottom:8px;gap:8px">40%<span style="width:130px;height:12px;border-radius:3px;background:linear-gradient(90deg,${humidityColours().join()})"></span>100%</div>`;
const chartKey = items => `<div class="key">${items.map(([colour, text]) => swatch(colour, text)).join('')}</div>`;
function chartViews({ design, input, result }) {
  const dry = result.monthly.peak * 1000 < 1,
    faces = groundFaces(result, design),
    say = text => `<p class="chart-note">${text}</p>`,
    positions = `<div class="key">${shownPositions()
      .map(
        ({ position, index }, i) =>
          `<button data-action="selectPosition" data-value="${index}" aria-pressed="${index === state.position}"><i style="background:var(--${SERIES_COLOURS[i]})"></i>${escapeHtml(placeTitle(position, design))}, ${formatNumber(position.maxFinalYear, 1)}</button>`,
      )
      .join('')}</div>`,
    meanings = MOULD_INDEX.map((text, i) => `<tr><td class="n" style="width:40px">${i}</td><td>${text}</td></tr>`);
  return {
    mould: ['Mould', say('VTT mould index at each position. Choose one to follow it through the charts.') + positions + `<div id="chart-mould"></div><details><summary>What the index numbers mean</summary><table>${meanings.join('')}</table></details>`], // prettier-ignore
    growth: [
      'Growth zone',
      `<p class="chart-note" id="chart-growth-text"></p>${positions}<div id="chart-growth"></div>`,
    ],
    humidity: ['Humidity', say(`${topAndBottom(design)} Tap a date to show it in the drawing.`) + humidityKey() + '<div id="chart-humidity"></div>'], // prettier-ignore
    water: ['Water', say('Water held in the construction. A level or falling yearly cycle is healthy.') + '<div id="chart-water"></div>'], // prettier-ignore
    ...(result.timber.length && {
      timber: ['Timber', say('Wettest 10 mm of the timber, by mass.') + chartKey(result.timber.map((t, i) => [SERIES_COLOURS[i], escapeHtml(capitalise(timberName(t, design)))])) + '<div id="chart-timber"></div>'], // prettier-ignore
    }),
    ...(faces.length && {
      ground: ['Ground', say('Temperature, °C, and humidity, %, where the building meets the soil, and at the next face towards the room.') + chartKey(faces.map((face, i) => [SERIES_COLOURS[i], escapeHtml(placeTitle(face, design))])) + '<div id="chart-ground-temperature"></div><div id="chart-ground-humidity"></div>'], // prettier-ignore
    }),
    air: ['Air', say('Air humidity in the final year.') + chartKey([['s2', 'Room'], ['s1', input.outside === 'ground' ? 'Ground' : 'Outside']]) + '<div id="chart-air"></div>'], // prettier-ignore
    dew: ['Dew point', say(dry ? 'No interstitial condensation in any month by BS EN ISO 13788.' : 'Condensed water held inside the construction at the end of each month, g/m².') + (dry ? '' : '<div id="chart-condensation"></div>')], // prettier-ignore
  };
}
function chartsBody(analysis) {
  const views = chartViews(analysis);
  if (!views[state.palettes.chart]) state.palettes.chart = 'mould';
  const tabs = Object.entries(views).map(
    ([key, [name]]) => `<button role="tab" data-action="showChart" data-value="${key}" aria-selected="${key === state.palettes.chart}">${name}</button>`, // prettier-ignore
  );
  return `<div class="tabbar" role="tablist" aria-label="Charts">${tabs.join('')}</div><div class="tabpane" role="tabpanel">${views[state.palettes.chart][1]}</div>`;
}
// Panel that offers to simulate changes to the design
function fixesPanel() {
  const { fixes, analysis } = state,
    { judgement, design, result, input } = analysis,
    plain = result.studs ? judge(withoutStuds(result), design, input) : judgement,
    passes = judgement.status === 'ok',
    cases = state.cases.length > 1 ? ' This is tested in the conditions shown.' : '';
  if (!fixes)
    return (
      heading(
        passes ? 'Could it be better still?' : 'What would help',
        'Runs the full simulation on several changes to this build-up and ranks them.' + cases,
      ) + button('Test improvements', 'testFixes', { primary: !passes })
    );
  if (fixes === 'running') return heading('What would help', 'Testing each change…');
  const cells = a =>
    `<td class="n">${formatNumber(a.judgement.mouldIndex, 1)}</td><td class="n">${formatNumber(a.result.U, 2)}</td><td>${icon(a.judgement.status)}</td>`;
  const rows = fixes.map(
    (fix, i) =>
      `<tr><td><b>${escapeHtml(fix.title)}</b><br><span class="note">${escapeHtml(fix.why)}</span></td>${cells(fix.analysis)}<td>${button('Use this', 'applyFix', { value: i })}</td></tr>`,
  );
  return `${heading('What would help', `Each change was simulated on its own against the current design. Best first.${cases}${input.studs ? ` This compares the area between the ${studName(design)}s. Use a change to check along them too.` : ''}`)}
  <div class="scroll"><table>
    <thead><tr><th>Change</th><th class="n">Mould index</th><th class="n">U-value</th><th>Result</th><th></th></tr></thead>
    <tbody><tr><td><b>Current design</b></td>${cells({ judgement: plain, result })}<td></td></tr>${rows.join('')}</tbody>
  </table></div>`;
}

const drawingPanel = analysis => {
  const { design } = analysis,
    view = (name, text) => button(text, 'showDrawing', { value: name, pressed: state.drawing === name });
  return `<div class="drawing" id="drawing"><h2>${escapeHtml(design.name)}</h2><p>${escapeHtml([placeLabel(design), placeSummary(design)].filter(Boolean).join('. '))}</p>${casesTable()}
    <div class="views" role="group" aria-label="What the drawing shows">${view('months', 'Twelve months')}${view('day', 'Day by day')}</div>
    ${state.drawing === 'months' ? monthsFigure(analysis) : sectionFigure(analysis)}</div>`;
};
function resultsPage() {
  const { analysis } = state;
  if (!analysis) return '<p class="waiting">Running the first calculation…</p>';
  const { design } = analysis,
    studs = studPanel(analysis),
    stack = chimneyPanel(analysis),
    edit = `<a class="tool" href="#build" title="Edit the layers" aria-label="Edit the layers">${symbol('M4 20l1-4.500L16 4.500l3.5 3.500L8.5 19z')}</a>`,
    ids = ['layers', 'checks', 'charts', 'fixes', studs && 'studs', stack && 'chimney'].filter(Boolean);
  if (!ids.includes(state.palettes.open)) state.palettes.open = null;
  return `<div class="workspace${state.palettes.open ? ' has-out' : ''}">
    <div class="column left">${palette('layers', layersBody(design), { tools: edit })}${palette('fixes', `<div id="fixes">${fixesPanel()}</div>`)}</div>
    <div class="column middle">${drawingPanel(analysis)}${palette('charts', chartsBody(analysis))}${studs && palette('studs', studs, { title: `Along the ${studName(design)}s` })}${stack && palette('chimney', stack)}</div>
    <div class="column right">${palette('result', resultBody(analysis))}${palette('checks', `<div class="chk">${checkList(analysis.judgement.checks)}</div>`)}</div>
  </div>${dock(ids)}`;
}
