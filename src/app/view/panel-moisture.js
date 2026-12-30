// ---------- Moisture, in the live panel ----------
const PART_NAMES = { wall: 'Wall', floor: 'Floor over a vented void or open air', flat: 'Flat roof', pitch: 'Pitched roof', loft: 'Ceiling below a cold loft' }; // prettier-ignore
const partName = part =>
  part.kind === 'design'
    ? escapeHtml(part.name)
    : part.between
      ? `${capitalise(part.kind)} between ${part.between === 'room' ? 'two rooms' : 'open air'}`
      : (part.void ? `Floor over ${VOID_AIRS[part.void.air].part}${part.void.isAssumed ? ' (assumed)' : ''}` : PART_NAMES[part.element]) + tiltText(part); // prettier-ignore
// The slope of a part, if it has one
const tiltText = ({ kind, tilt }) =>
  kind === 'wall' ? (tilt < 90 ? `, ${90 - tilt}° off upright` : '') : tilt > 0 ? `, ${tilt}°` : '';
// “left and right”, or “bottom, no. 2 from the left” if there are more of its kind on that side
function sidesText(spots) {
  const texts = [...new Set(spots.map(({ side }) => side))].map(side => {
    const numbers = spots.filter(spot => spot.side === side).map(({ n }) => n),
      from = isBeside(side) ? 'top' : 'left';
    return SIDE_NAMES[side].toLowerCase() + (isWholeSide(spots, side) ? '' : `, no. ${numbers.join(' and ')} from the ${from}`); // prettier-ignore
  });
  return texts.length ? ` <small>${texts.join(' and ')}</small>` : '';
}

// No pass while the void below a floor is only taken as ventilated
const statusOfPart = (part, { analysis }) => {
  const { status } = analysis.judgement;
  return status === 'ok' && part.void?.isAssumed ? 'info' : status;
};
// What there is to show: { status of the worst part, isOld, canRun, checked: [{ part, cases }] }
function moistureOf(parts) {
  const { moisture, message, result } = panel,
    checked = parts.flatMap(part => {
      const cases = moisture?.parts?.find(([worst]) => worst.of === partKey(part));
      return cases ? [{ part, cases }] : [];
    }),
    statuses = (moisture?.parts ?? []).map(([worst]) => worst.analysis.judgement.status),
    isAssumed = checked.some(({ part, cases }) => statusOfPart(part, cases[0]) === 'info'),
    worstStatus = statuses.length ? statuses.reduce((a, b) => (SEVERITY[b] > SEVERITY[a] ? b : a)) : null;
  return {
    checked,
    status: worstStatus === 'ok' && isAssumed ? 'info' : worstStatus,
    isOld: !!moisture?.parts && (!!message || moisture.key !== moistureKey(parts)),
    canRun: !!result && !message && parts.length > 0,
  };
}
// The part and the condition on the tab: those the user chose, or else the worst
function shownMoisture({ checked }) {
  const worst = byRisk(checked.map(({ cases }) => cases[0]))[0],
    shown = checked.find(({ part }) => partKey(part) === panel.part) ?? checked.find(({ cases }) => cases[0] === worst);
  return shown && { ...shown, shownCase: shown.cases.find(c => c.id === panel.caseShown) ?? shown.cases[0] };
}
// How the void below a floor is ventilated
function voidQuestion(parts) {
  const part = parts.find(own => own.void);
  if (!part) return '';
  const { air, isAssumed } = part.void,
    pressed = key => !isAssumed && key === air,
    text = isAssumed ? 'Not chosen yet, so the check assumes a ventilated void. A pass counts only if that is right.' : VOID_AIRS[air].hint; // prettier-ignore
  return `<h3 id="panel-void">Is the void under the floor ventilated?</h3><div class="switch" role="group" aria-labelledby="panel-void">${Object.entries(VOID_AIRS).map(([key, { name }]) => button(name, 'panelVoid', { value: key, pressed: pressed(key) })).join('')}</div>
  <p class="note">${text}${air === 'vented' ? '' : ' A membrane or concrete over the soil counts if it is drawn, or added under Build-up.'}</p>
  ${air === 'vented' || part.studs ? '' : `<p class="note">Mould on the joists is not checked yet, and they are more sensitive than insulation. ${button('Add joists', 'panelJoists', { value: `[${part.elements}]`, link: true })}</p>`}`; // prettier-ignore
}
function panelMoisture(parts, moisture) {
  const { isOld, canRun, checked } = moisture,
    run = panel.moisture,
    shown = shownMoisture(moisture),
    start = run?.running
      ? `<p class="run"><span id="panel-progress">Simulating…</span>${button('Stop', 'panelStopMoisture', { link: true })}</p>`
      : !shown || isOld || run?.error
        ? `<p class="run">${button(shown ? 'Check again' : 'Check moisture', 'panelMoisture', { disabled: !canRun, primary: true })}</p>`
        : '';
  return `${parts.length || !panel.result ? '' : '<p class="note">No plain wall, roof or floor goes on beyond this drawing.</p>'}
  ${run?.error ? note({ warning: true, title: 'The moisture check stopped', text: escapeHtml(run.error) }) : ''}
  ${isOld ? '<p class="note">The drawing or its settings have changed since this check.</p>' : ''}
  ${voidQuestion(parts)}
  ${start}
  ${shown ? '' : '<p class="note">This simulates the plain walls, roofs and floors beside the detail hour by hour for several years, and mould on the coldest surface.</p>'}
  ${checked.length > 1 ? `<div class="parts">${checked.map(({ part, cases }) => button(`${icon(statusOfPart(part, cases[0]))}<span>${partName(part)}${sidesText(part.spots)}</span>`, 'panelPart', { value: partKey(part), pressed: part === shown.part })).join('')}</div>` : ''}
  ${shown ? `<div class="part${isOld ? ' old' : ''}">${partOutcome(shown)}</div>` : ''}`; // prettier-ignore
}
const studsText = ({ studs, analysis }) => {
  const name = studName(analysis.design);
  if (studs === 'running') return `This is between the ${name}s. The check along them follows.`;
  if (studs) return `This is between the ${name}s. The check along them was stopped.`;
  return analysis.result.studs ? `Checked along the ${name}s too.` : `Checked only between the ${name}s.`;
};
function partOutcome({ part, cases, shownCase: shown }) {
  const { judgement, result, input } = shown.analysis,
    { status, headline, detail, checks } = judgement;
  state.cases = cases; // for the graphs
  state.shownCase = shown.id;
  const isAssumed = statusOfPart(part, shown) === 'info';
  return `<p class="st">${icon(isAssumed ? 'info' : status)}${isAssumed ? 'Assumes a ventilated void' : escapeHtml(headline)}</p>
    <p>${isAssumed ? 'No moisture problem was found with a good flow of outdoor air below the floor. Without it, moisture from the soil can bring mould. Choose above how the void is ventilated.' : escapeHtml(detail)}</p>
    ${casesGrid(cases, shown)}
    <p class="note">Shown: ${caseName(shown)}.${input.studs ? ` ${studsText(shown)}` : ''}</p>
    <h3>Temperature and dew point</h3>
    ${monthsFigure(shown.analysis, panel.month)}
    <details data-kept="checks"><summary>All checks, after ${result.years} years</summary>
      ${checks.map(c => `<p class="st">${icon(c.status)}${escapeHtml(c.title)}: ${escapeHtml(c.value)}</p>`).join('')}
    </details>
    ${panelFixes(part, shown)}`; // prettier-ignore
}
// A row for each moisture load and a column for each direction
function casesGrid(cases, shown) {
  if (cases.length < 2) return '';
  const directions = [null, ...TESTED_DIRECTIONS, ...Object.keys(ORIENTATIONS)].filter((d, n, all) => all.indexOf(d) === n && cases.some(c => c.direction === d)), // prettier-ignore
    loads = Object.keys(LOAD_NAMES).filter(load => cases.some(c => c.load === load)),
    cell = c => {
      const { status } = c.analysis.judgement;
      return `<button class="${status}" data-action="panelCase" data-value="${c.id}" aria-pressed="${c === shown}" aria-label="${escapeHtml(capitalise(caseName(c)))}: ${STATUS_WORDS[status]}${c === cases[0] ? ', worst' : ''}">${icon(status)}${c === cases[0] ? '<em>Worst</em>' : ''}</button>`; // prettier-ignore
    };
  return `<div class="grid" style="--columns:${directions.length}"><span class="load">Room moisture</span>${directions.map(d => `<span>${d ? ORIENTATIONS[d].name : ''}</span>`).join('')}
    ${loads.map(load => `<span class="load">${LOAD_NAMES[load]}</span>${directions.map(d => cell(cases.find(c => c.load === load && c.direction === d))).join('')}`).join('')}</div>`; // prettier-ignore
}

// ---------- changes that could help ----------
function panelFixes(part, { id, analysis }) {
  const { fixes, moisture } = panel,
    isOwn = fixes?.analysis === analysis,
    title = `<h3>${analysis.judgement.status === 'ok' ? 'Could it be better still?' : 'What would help'}</h3>`,
    test = button('Test improvements', 'panelFixes', { value: `${partKey(part)}#${id}`, disabled: !!moisture?.running || moistureOf(plainParts()).isOld }); // prettier-ignore
  if (!isOwn) return `${title}<p class="note">Simulates several changes to this ${part.kind === 'design' ? 'build-up' : part.kind} and ranks them.</p><p>${test}</p>`; // prettier-ignore
  if (fixes.error) return `${title}<p class="note">The test stopped: ${escapeHtml(fixes.error)}</p><p>${test}</p>`;
  if (!fixes.list) return `${title}<p class="run"><span id="panel-fixes-progress">Testing each change…</span></p>`;
  const { studs } = analysis.input;
  return `${title}<p class="note">Each change was simulated on its own in the condition shown. Best first.${studs ? ` This compares the area between the ${studName(analysis.design)}s.` : ''}</p>
    ${fixes.list.map((fix, n) => `<div class="fix">${icon(fix.analysis.judgement.status)}<div><b>${escapeHtml(fix.title)}</b><small>${escapeHtml(fix.why)}</small><small>Mould index ${formatNumber(fix.analysis.judgement.mouldIndex, 1)}, U ${formatNumber(fix.analysis.result.U, 2)}</small></div>${fix.use ? button('Use', 'panelUseFix', { value: n }) : `<small>${part.kind === 'design' ? 'Change it in BasilTEM' : 'Change the drawing'}</small>`}</div>`).join('')}`; // prettier-ignore
}
