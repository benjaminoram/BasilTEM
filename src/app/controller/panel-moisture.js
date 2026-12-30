// ---------- the moisture check and changes that could help, in the live panel ----------
// Simulates the plain parts in all their conditions. panel.moisture is then
//   { key, running, parts, error, stops }     parts: for each of plainParts() its cases, worst first. key: of the designs checked
// A check goes on while the drawing is edited. Its result is then shown as out of date. It also goes on while another detail
// is shown: it fills its own object, which keepPanel() holds until its detail is shown again
function stopMoisture() {
  if (!panel.moisture?.running) return;
  panel.moisture.stops.forEach(stop => stop());
  panel.moisture.running = false;
  const { key, parts } = panel.moisture;
  parts?.forEach(([worst]) => worst.studs && (worst.studs = 'failed'));
  panel.moisture = parts ? { key, parts, running: false, error: null } : null;
}
async function checkMoisture() {
  stopMoisture();
  const parts = plainParts(),
    before = panel.moisture,
    run = { key: before?.key, parts: before?.parts, running: true, error: null, stops: new Set() },
    isLatest = () => run.running, // not stopped
    isShown = () => panel.moisture === run,
    showIfOpen = () => isShown() && showPanel(),
    cases = parts.flatMap(({ design }, part) => casesOf(design).map(c => ({ ...c, part, of: partKey(parts[part]) }))),
    start = (kind, input, report) => runJob(kind, [input], report, stop => run.stops.add(stop)),
    say = text => isShown() && $('panel-progress') && ($('panel-progress').textContent = text);
  panel.moisture = run;
  panel.fixes = null;
  showPanel();
  try {
    await forEachCase(
      cases,
      async (c, report) => {
        if (!isLatest()) return;
        const input = engineInput(c.design, null),
          [result] = await start('side', input, report);
        c.analysis = analysisOf(c.design, input, result);
      },
      share => say(`Simulating${ofCases(cases)}, ${percent(share)}`),
    );
    if (!isLatest()) return;
    Object.assign(run, {
      key: moistureKey(parts),
      parts: parts.map((_, n) => byRisk(cases.filter(c => c.part === n))),
    });
    // a section across a stud takes twenty times as long, so only the worst condition of each part gets one
    const framed = run.parts.map(([worst]) => worst).filter(c => c.analysis.input.studs);
    framed.forEach(c => (c.studs = 'running'));
    if (framed.length) showIfOpen();
    await forEachCase(
      framed,
      async (c, report) => {
        if (!isLatest()) return;
        const { input, result } = c.analysis,
          [studs] = await start('side studs', { ...input, years: result.years }, report);
        if (!isLatest()) return;
        addStuds(c, studs);
        c.studs = null;
        showIfOpen();
      },
      share => say(`Checking along the studs or joists, ${percent(share)}`),
    );
    if (!isLatest()) return;
  } catch (error) {
    if (!isLatest()) return;
    run.error = error.message;
    for (const c of cases) if (c.studs === 'running') c.studs = 'failed';
  }
  run.running = false;
  run.stops.clear();
  showIfOpen();
}
// Something that only the moisture check uses. A check that was done is done again
function changeMoisture(change) {
  change(panel.detail);
  tellBasilcad({ detail: panel.detail });
  showPanel();
  if (panel.moisture && !panel.message) checkMoisture();
}

function setSealed(detail, key, isSealed) {
  detail.sealed = [...detail.sealed.filter(other => other !== key), ...(isSealed ? [key] : [])];
}
// panel.fixes: { analysis, part, list, error }. analysis: the one that the changes are compared with
async function testPanelFixes(value) {
  const [key, id] = value.split('#'),
    { part, cases } = moistureOf(plainParts()).checked.find(checked => partKey(checked.part) === key),
    { analysis } = cases.find(c => c.id === id),
    run = { analysis, part, list: null, error: null },
    isLatest = () => panel.fixes === run,
    progress = p => isLatest() && $('panel-fixes-progress') && ($('panel-fixes-progress').textContent = `Testing each change, ${percent(p)}`); // prettier-ignore
  panel.fixes = run;
  showPanel();
  try {
    const options = { years: clamp(analysis.result.years, ...FIX_YEARS) },
      fixes = possibleFixes(analysis),
      inputs = fixes.map(fix => engineInput(fix.design, null, options)),
      results = await runJob('side', inputs, progress);
    if (!isLatest()) return;
    run.list = fixes
      .map((fix, n) => ({
        title: fix.title,
        why: fix.why,
        use: fixForDetail(fix.design, analysis.design, part),
        analysis: analysisOf(fix.design, inputs[n], results[n]),
      })) // prettier-ignore
      .sort((a, b) => a.analysis.judgement.score - b.analysis.judgement.score);
  } catch (error) {
    run.error = error.message;
  }
  if (isLatest()) showPanel();
}
async function usePanelFix(index) {
  const { conditions, membranes, sealed, voidAir } = panel.fixes.list[index].use;
  await changeDetail(detail => {
    Object.assign(detail, conditions);
    if (voidAir) detail.voidAir = voidAir;
    for (const [key, id] of Object.entries(membranes)) {
      if (id) detail.membranes[key] = id;
      else delete detail.membranes[key];
    }
    for (const [key, isSealed] of Object.entries(sealed)) setSealed(detail, key, isSealed);
  });
  scrollPanel(0);
  if (!panel.message) checkMoisture();
}
