// ---------- the live panel in basilcad ----------
// Messages, all with the window that holds this one:
//   here   { kind: 'basilwet-live', id, drawing, detail, selected, theme }   after each edit. Without drawing only the rest changed
//   back   { kind: 'basilwet-panel', ready: true }          this page listens now
//          { kind: 'basilwet-panel', id, detail }           to keep in the drawing
//          { kind: 'basilwet-panel', id, material }         { name, fill, note }: a type for the selected shapes
//          { kind: 'basilwet-panel', id, step }             'undo' or 'redo', from the keyboard
// Any page may hold the panel: it reads nothing that is stored here and gives back only what comes from the drawing.
const IN_PANEL = location.hash === '#panel' && parent !== window;
let holderOrigin = null,
  stopPanelRun = () => {},
  panelRun = 0,
  calculatedKey = '';

const tellBasilcad = message => parent.postMessage({ kind: 'basilwet-panel', id: panel.id, ...message }, holderOrigin ?? '*'); // prettier-ignore

function startPanel() {
  state.page = 'panel';
  state.set = newSet(newDesign(PANEL_WALL));
  const main = document.createElement('main');
  main.id = 'panel';
  main.innerHTML = `<div id="panel-result"><p class="waiting">Waiting for the drawing…</p></div><div id="panel-moisture"></div><div id="panel-settings"></div><p class="note">BasilWET v${$('version-number').textContent}</p>`;
  document.body.prepend(main);
  addEventListener('message', ({ source, origin, data }) => {
    if (source !== parent || data?.kind !== 'basilwet-live') return;
    holderOrigin = origin === 'null' ? '*' : origin;
    takeLiveDrawing(data);
  });
  let width = 0;
  new ResizeObserver(() => {
    if (Math.abs(main.clientWidth - width) <= 2) return;
    width = main.clientWidth;
    drawPanelMap();
  }).observe(main);
  tellBasilcad({ ready: true });
}
function takeLiveDrawing({ id, drawing, detail, selected, theme }) {
  if (['light', 'dark'].includes(theme) && document.documentElement.dataset.theme !== theme) {
    document.documentElement.dataset.theme = theme;
    drawPanelMap();
  }
  panel.selected = Math.max(0, Math.trunc(Number(selected)) || 0);
  if (drawing) {
    if (id !== panel.id || !!panel.junction !== !!drawing[NOTES_KEY]?.set) {
      stopMoisture();
      openInPanel({ id, drawing, detail });
    } else if (panel.detail) panel.detail = cleanDetail(detail); // undo in basilcad brings an earlier one back
    panel.drawing = drawing;
    updatePanel();
  } else putHtml('panel-settings', panelSettings());
}
// Reads the drawing again and calculates it if anything that counts has changed
async function updatePanel() {
  readForPanel(panel.drawing);
  const { input } = panel,
    key = JSON.stringify([panel.id, input]);
  if (input && key === calculatedKey && panel.result) {
    panel.first ??= { psi: panel.result.psi, factor: panel.result.factor };
    return drawPanel();
  }
  const number = ++panelRun;
  stopPanelRun();
  calculatedKey = '';
  if (!input) return drawPanel();
  putHtml('panel-settings', panelSettings());
  $('panel').classList.add('busy-now');
  try {
    const [result] = await runJob(panel.junction ? 'junctions' : 'detail', [input], undefined, stop => (stopPanelRun = stop)); // prettier-ignore
    if (number !== panelRun) return;
    calculatedKey = key;
    panel.result = result;
    panel.first ??= { psi: result.psi, factor: result.factor };
  } catch (error) {
    if (number !== panelRun) return;
    panel.message = { title: 'This drawing cannot be calculated yet', text: error.message };
  }
  $('panel').classList.remove('busy-now');
  drawPanel();
}
function changeDetail(change) {
  change(panel.detail);
  panel.first = null; // the comparison is for edits of the drawing
  tellBasilcad({ detail: panel.detail });
  updatePanel();
}
// Simulates the plain parts in all their conditions. panel.moisture is then
//   { key, running, parts, error }     parts: for each of plainParts() its cases, worst first. key: of the designs checked
// A check goes on while the drawing is edited. Its result is then shown as out of date
const moistureStops = new Set();
function stopMoisture() {
  moistureStops.forEach(stop => stop());
  moistureStops.clear();
  if (!panel.moisture?.running) return;
  const { key, parts } = panel.moisture;
  parts?.forEach(([worst]) => worst.studs && (worst.studs = 'failed'));
  panel.moisture = parts ? { key, parts, running: false, error: null } : null;
}
async function checkMoisture() {
  stopMoisture();
  const parts = plainParts(),
    before = panel.moisture,
    run = { key: before?.key, parts: before?.parts, running: true, error: null },
    isLatest = () => panel.moisture === run,
    cases = parts.flatMap(({ design }, part) => casesOf(design).map(c => ({ ...c, part, of: partKey(parts[part]) }))),
    start = (kind, input, report) => runJob(kind, [input], report, stop => moistureStops.add(stop)),
    say = text => isLatest() && $('panel-progress') && ($('panel-progress').textContent = text);
  panel.moisture = run;
  drawPanel();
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
    if (framed.length) drawPanel();
    await forEachCase(
      framed,
      async (c, report) => {
        if (!isLatest()) return;
        const { input, result } = c.analysis,
          [studs] = await start('side studs', { ...input, years: result.years }, report);
        if (!isLatest()) return;
        addStuds(c, studs);
        c.studs = null;
        drawPanel();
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
  moistureStops.clear();
  drawPanel();
}
// Something that only the moisture check uses. A check that was done is done again
function changeMoisture(change) {
  change(panel.detail);
  tellBasilcad({ detail: panel.detail });
  drawPanel();
  if (panel.moisture && !panel.message) checkMoisture();
}
const PANEL_ACTIONS = {
  panelMoisture: () => checkMoisture(),
  panelStopMoisture() {
    stopMoisture();
    drawPanel();
  },
  panelView(view) {
    panel.view = view;
    drawPanel();
  },
  panelCompare() {
    panel.first = { psi: panel.result.psi, factor: panel.result.factor };
    drawPanel();
  },
  panelAir(index) {
    const region = panel.layout.regions[index];
    changeDetail(() => setAir(region, NEXT_AIR[region.kind]));
  },
  panelCut: side => changeDetail(detail => (detail.cuts[side] = !panel.layout.cuts[side])),
  panelPlan: value => changeDetail(detail => (detail.plan = value === 'plan')),
};
// The lists of the panel, by data-panel
function changeInPanel({ dataset: { panel: what, type }, value }) {
  if (what === 'type')
    return changeDetail(({ materials }) => {
      if (value) materials[type] = value;
      else delete materials[type]; // what its name says
    });
  if (what === 'membrane')
    return changeMoisture(({ membranes }) => {
      if (value) membranes[type] = value;
      else delete membranes[type];
    });
  if (what === 'studs') return changeDetail(detail => chooseStuds(detail, type, value));
  if (what === 'stud') return changeDetail(detail => changeStuds(detail, ...type.split('|'), value));
  if (what === 'roof') return changeMoisture(detail => (detail.roof = value || null));
  if (what !== 'material') return changeDetail(detail => (detail[what] = value));
  const material = materialForShape(value);
  if (!material) return;
  const name = typeNameOf(material);
  tellBasilcad({ material: { name, fill: drawingColour(material), note: { label: name, ...material } } });
  $('panel-material').value = '';
}
