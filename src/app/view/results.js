// ---------- results page ----------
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
    ROOMS[c.room].name,
  ]
    .filter(Boolean)
    .map(text => text + '.')
    .join(' ');
}
function verdict({ design, result, judgement: j }) {
  const surface = result.positions.find(p => p.kind === 'surface'),
    waiting = state.studs === 'running',
    advice =
      (j.status === 'ok' ? '' : ' See what would help below.') +
      (waiting ? ` The ${studName(design)}s are still being checked, so this can change.` : '');
  return `<div id="verdict"><div class="wrap">
    <div><div class="st">${icon(j.status)}${STATUS_WORDS[j.status]}${waiting ? ' so far' : ''}</div><h2>${escapeHtml(j.headline)}</h2><p>${escapeHtml(j.detail + advice)}</p></div>
    <div class="kpi">
      ${figure(formatNumber(j.mouldIndex, 1), 'Highest mould index, 0 to 6')}
      ${figure(formatNumber(result.U, 2), 'U-value, W/m²K')}
      ${
        j.timberMoisture == null
          ? figure(formatNumber(Math.max(...finalYear(surface.RH))) + '%', 'Highest humidity at the room surface')
          : figure(formatNumber(j.timberMoisture) + '%', 'Wettest timber, by mass')
      }
      ${figure(result.years, 'Years simulated, hour by hour')}
    </div>
  </div></div>`;
}
function layerList(design) {
  let number = 0;
  const items = design.layers.map(l => {
    const m = material(l.id, design),
      name = escapeHtml(m.name);
    if (m.mem) {
      const sd = typeof m.sd === 'number' ? `sd ${formatNumber(m.sd, m.sd < 1 ? 2 : 0)} m` : 'variable sd';
      return `<li><b style="background:none;color:inherit">┆</b><span>${name}</span><span>${sd}</span></li>`;
    }
    number++;
    return `<li><b>${number}</b><span>${name}${l.airChanges ? ', ventilated' : ''}</span><span>${formatNumber(l.d, l.d % 1 ? 1 : 0)} mm</span></li>`;
  });
  return `<ol class="lay">${items.join('')}</ol>`;
}
function sectionPanel({ design, result }) {
  return `<section>
    ${heading(escapeHtml(design.name), escapeHtml(placeSummary(design)))}
    <div class="pic">
      <div>
        <div class="key">${swatch('t', 'Temperature')}${swatch('d', 'Dew point (upper) and humidity (lower)')}</div>
        <div id="section-drawing"></div>
        <div class="time">${button(state.playing ? 'Pause' : 'Play year', 'togglePlay', { id: 'play' })}<input type="range" id="film-day" min="0" max="${result.film.length - 1}" value="${state.filmDay}" aria-label="Day of the year"><b id="film-day-label"></b></div>
      </div>
      <div>
        <h3>Outside to room</h3>
        ${layerList(design)}
        <p class="note" style="margin-top:10px">Where the dew point line touches the temperature line, water condenses. Above 80% humidity for weeks on end, mould can start.</p>
      </div>
    </div>
  </section>`;
}
const checkList = checks =>
  checks
    .map(
      c =>
        `<div>${icon(c.status)}<h3>${escapeHtml(c.title)}</h3><b>${escapeHtml(c.value)}</b><p>${escapeHtml(c.text)}</p></div>`,
    )
    .join('');

function mouldPanel({ design }) {
  const positions = shownPositions().map(
    ({ position, index }, i) =>
      `<button data-action="selectPosition" data-value="${index}" aria-pressed="${index === state.position}"><i style="background:var(--${SERIES_COLOURS[i]})"></i>${escapeHtml(placeTitle(position, design))}, ${formatNumber(position.maxFinalYear, 1)}</button>`,
  );
  const meanings = MOULD_INDEX.map((text, i) => `<tr><td class="n" style="width:40px">${i}</td><td>${text}</td></tr>`);
  return `<section>
    ${heading('Mould growth over time', 'VTT mould index for each assessed position. Choose a position to follow it through the charts.')}
    <div class="key">${positions.join('')}</div>
    <div id="chart-mould"></div>
    <details><summary>What the index numbers mean</summary><table>${meanings.join('')}</table></details>
  </section>`;
}
const humidityKey = () =>
  `<div class="row" style="font-size:14px;margin-bottom:8px;gap:8px">40%<span style="width:130px;height:12px;border-radius:3px;background:linear-gradient(90deg,${humidityColours().join()})"></span>100%</div>`;
function conditionsPanels() {
  return `<div class="two">
    <section>
      <div class="head"><h2>Mould growth conditions</h2><p id="chart-growth-text"></p></div>
      <div id="chart-growth"></div>
    </section>
    <section>
      ${heading('Humidity through the year', 'Outside is at the top, the room at the bottom. Tap a date to show it in the section.')}
      ${humidityKey()}
      <div id="chart-humidity"></div>
    </section>
  </div>`;
}
function timberPanel({ design, result: { timber } }) {
  if (!timber.length) return '';
  const names = timber.map(t => escapeHtml(capitalise(timberName(t, design)))),
    several = names.length > 1,
    key = `<div class="key">${names.map((name, i) => swatch(SERIES_COLOURS[i], name)).join('')}</div>`;
  return `<section>
    ${heading('Timber moisture', `Wettest 10 mm of the timber, by mass.${several ? '' : ` ${names[0]}.`}`)}
    ${several ? key : ''}
    <div id="chart-timber"></div>
  </section>`;
}
function waterPanels(analysis) {
  const { input, result } = analysis,
    dry = result.monthly.peak * 1000 < 1;
  return `<div class="two">
    <section>
      ${heading('Water held in the construction', 'A level or falling yearly cycle is healthy.')}
      <div id="chart-water"></div>
    </section>
    ${timberPanel(analysis)}
    <section>
      ${heading('Air humidity, final year')}
      <div class="key">${swatch('s2', 'Room')}${swatch('s1', input.outside === 'ground' ? 'Ground' : 'Outside')}</div>
      <div id="chart-air"></div>
    </section>
    <section>
      ${heading('Monthly dew-point check', dry ? 'No interstitial condensation in any month by BS EN ISO 13788.' : 'Condensed water held inside the construction at the end of each month, g/m².')}
      ${dry ? '' : '<div id="chart-condensation"></div>'}
    </section>
  </div>`;
}

// Panel that offers to simulate changes to the design
function fixesPanel() {
  const { fixes, analysis } = state,
    { judgement, design, result, input } = analysis,
    plain = result.studs ? judge(withoutStuds(result), design, input) : judgement,
    passes = judgement.status === 'ok';
  if (!fixes)
    return (
      heading(
        passes ? 'Could it be better still?' : 'What would help',
        'Runs the full simulation on several changes to this build-up and ranks them.',
      ) + button('Test improvements', 'testFixes', { primary: !passes })
    );
  if (fixes === 'running') return heading('What would help', 'Testing each change…');
  const cells = a =>
    `<td class="n">${formatNumber(a.judgement.mouldIndex, 1)}</td><td class="n">${formatNumber(a.result.U, 2)}</td><td>${icon(a.judgement.status)}</td>`;
  const rows = fixes.map(
    (fix, i) =>
      `<tr><td><b>${escapeHtml(fix.title)}</b><br><span class="note">${escapeHtml(fix.why)}</span></td>${cells(fix.analysis)}<td>${button('Use this', 'applyFix', { value: i })}</td></tr>`,
  );
  return `${heading('What would help', `Each change was simulated on its own against the current design. Best first.${input.studs ? ` This compares the area between the ${studName(design)}s. Use a change to check along them too.` : ''}`)}
  <div class="scroll"><table>
    <thead><tr><th>Change</th><th class="n">Mould index</th><th class="n">U-value</th><th>Result</th><th></th></tr></thead>
    <tbody><tr><td><b>Current design</b></td>${cells({ judgement: plain, result })}<td></td></tr>${rows.join('')}</tbody>
  </table></div>`;
}

function resultsPage() {
  const { analysis } = state;
  if (!analysis) return '<section class="wrap"><p>Running the first calculation…</p></section>';
  return `${verdict(analysis)}
  <div class="wrap">
    ${sectionPanel(analysis)}
    <section>${heading('Checks')}<div class="chk">${checkList(analysis.judgement.checks)}</div></section>
    <section id="fixes">${fixesPanel()}</section>
    ${studPanel(analysis)}
    ${mouldPanel(analysis)}
    ${conditionsPanels()}
    ${waterPanels(analysis)}
  </div>`;
}
