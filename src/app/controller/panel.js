// ---------- the live panel in basilcad ----------
// Messages, all with the window that holds this one:
//   here   { kind: 'basiltem-live', id, drawing, detail, selected, lines, theme, wants }   after each edit. Without drawing only the
//          rest changed. drawing.openings: doors and windows of its walls, see panel-openings.js. selected: ids of the closed shapes that are selected, lines: of the open lines
//   back   { kind: 'basiltem-panel', ready: true }          this page listens now
//          { kind: 'basiltem-panel', id, detail }           to keep in the drawing
//          { kind: 'basiltem-panel', id, material, shapes } { name, fill, note }: a material for the shapes with these ids
//          { kind: 'basiltem-panel', id, membrane, lines }  { name, colour }: a membrane for the open lines with these ids
//          { kind: 'basiltem-panel', id, select }           ids of the shapes to select
//          { kind: 'basiltem-panel', id, report }           the picture and the tables, if wants came with the drawing: panel-report.js
//          { kind: 'basiltem-panel', id, step }             'undo' or 'redo', from the keyboard
// basilcad before its build 579 says basilwet-live and basilwet-panel. It is answered in its own words, and until the first
// message tells which one it is, this page says that it is ready in both.
// Any page may hold the panel: it reads nothing that is stored here and gives back only what comes from the drawing.
const IN_PANEL = location.hash === '#panel' && parent !== window;
const PANEL_KINDS = { 'basiltem-live': 'basiltem-panel', 'basilwet-live': 'basilwet-panel' }; // what is heard: how it is answered
let holderOrigin = null,
  answerKind = 'basiltem-panel',
  stopPanelRun = () => {},
  panelRun = 0;

const MOST_SELECTED = 2000,
  MEMBRANE_COLOUR = '#2563c9'; // of the lines
const tellBasilcad = message => parent.postMessage({ kind: answerKind, id: panel.id, ...message }, holderOrigin ?? '*'); // prettier-ignore

function startPanel() {
  state.page = 'panel';
  state.set = newSet(newDesign(PANEL_WALL));
  const main = document.createElement('main');
  main.id = 'panel';
  main.innerHTML = `<div id="panel-head"></div><div id="panel-scroll"><div id="panel-body"><p class="waiting">Waiting for the drawing…</p></div><p class="note version">BasilTEM v${$('version-number').textContent}</p></div>`;
  document.body.prepend(main);
  addEventListener('message', ({ source, origin, data }) => {
    if (source !== parent || !Object.hasOwn(PANEL_KINDS, String(data?.kind))) return;
    answerKind = PANEL_KINDS[data.kind];
    holderOrigin = origin === 'null' ? '*' : origin;
    takeLiveDrawing(data);
  });
  main.addEventListener('click', ({ target }) => {
    const pressed = target.closest('.info');
    if (pressed) placeInfo(pressed);
  });
  addEventListener('blur', closeInfo); // a press in basilcad
  $('panel-scroll').addEventListener('scroll', closeInfo, { passive: true });
  let width = 0;
  new ResizeObserver(() => {
    if (Math.abs(main.clientWidth - width) <= 2) return;
    width = main.clientWidth;
    drawPanelMap();
    if (panel.tab === 'moisture') drawMonths();
  }).observe(main);
  for (const kind of Object.values(PANEL_KINDS)) tellBasilcad({ kind, ready: true });
}
function takeLiveDrawing({ id, drawing, detail, selected, lines, theme, wants }) {
  const asked = drawing ? wantReport(wants) : null;
  if (['light', 'dark'].includes(theme) && document.documentElement.dataset.theme !== theme) {
    document.documentElement.dataset.theme = theme;
    drawPanelMap();
    if (panel.tab === 'moisture') drawMonths();
  }
  if (drawing) {
    if (id !== panel.id || !!panel.junction !== !!notesOf(drawing)?.set) {
      if (id === panel.id) stopMoisture(); // nothing goes back to that one
      stopCalculation();
      openInPanel({ id, drawing, detail });
    } else if (panel.detail) panel.detail = cleanDetail(detail); // undo in basilcad brings an earlier one back
    panel.drawing = drawing;
  }
  panel.selected = Array.isArray(selected) ? selected.slice(0, MOST_SELECTED) : [];
  panel.selectedLines = Array.isArray(lines) ? lines.slice(0, MOST_SELECTED) : [];
  if (drawing) updatePanel().then(() => tellReport(asked));
  else {
    followSelection();
    showPanel();
  }
}
// What is calculated for one drawing must not arrive in another
function stopCalculation() {
  panelRun++;
  stopPanelRun();
  $('panel').classList.remove('busy-now');
}
// Reads the drawing again and calculates it if anything that counts has changed
async function updatePanel() {
  readForPanel(panel.drawing);
  followSelection();
  if (panel.isNew && panel.layout?.problem) panel.tab = 'heat'; // the room has to be tapped in the picture
  panel.isNew = false;
  const { input } = panel,
    key = JSON.stringify([panel.id, input]);
  if (input && key === panel.calculatedKey && panel.result) {
    panel.first ??= { psi: panel.result.psi, factor: panel.result.factor };
    return showPanel();
  }
  const number = ++panelRun;
  stopPanelRun();
  panel.calculatedKey = '';
  if (!input) return showPanel();
  if (panel.tab !== 'heat') showPanel(); // the picture belongs to the result
  $('panel').classList.add('busy-now');
  try {
    const [result] = await runJob(panel.junction ? 'junctions' : 'detail', [input], undefined, stop => (stopPanelRun = stop)); // prettier-ignore
    if (number !== panelRun) return;
    panel.calculatedKey = key;
    panel.result = result;
    panel.first ??= { psi: result.psi, factor: result.factor };
  } catch (error) {
    if (number !== panelRun) return;
    panel.message = { title: 'This drawing cannot be calculated yet', text: error.message };
  }
  $('panel').classList.remove('busy-now');
  showPanel();
}
function changeDetail(change) {
  change(panel.detail);
  panel.first = null; // the comparison is for edits of the drawing
  tellBasilcad({ detail: panel.detail });
  return updatePanel();
}
function showPanel() {
  drawPanel();
  if (panel.tab === 'build') linkBuildUps();
}

// ---------- buttons ----------
let scrolledTo = 0; // of the build-up, while something is chosen
const scrollPanel = top => ($('panel-scroll').scrollTop = top);
function openPicking(picking) {
  if (!panel.picking) scrolledTo = $('panel-scroll').scrollTop;
  panel.picking = picking;
  showPanel();
  scrollPanel(0);
}
function closePicking() {
  panel.picking = null;
  showPanel();
  scrollPanel(scrolledTo);
}
function changePicked(change) {
  panel.picking = null;
  const shown = changeDetail(change);
  scrollPanel(scrolledTo);
  return shown;
}
function chooseMaterial(value) {
  const { picking } = panel,
    { typeName } = picking;
  if (isForType(picking))
    return changePicked(({ materials }) => {
      if (value === materialOfWords(typeName))
        delete materials[typeName]; // what its name says
      else materials[typeName] = value;
    });
  const type = typeForChoice(value);
  if (!type) return;
  const { name, material } = type;
  tellBasilcad({ shapes: pickedIds(), material: material ? { name, fill: drawingColour(material), note: { label: name, ...material } } : { name } }); // prettier-ignore
  closePicking();
}
const PANEL_ACTIONS = {
  panelTab(tab) {
    Object.assign(panel, { tab, picking: null });
    showPanel();
    scrollPanel(0);
  },
  panelBack: () => closePicking(),
  panelPick(value) {
    const [typeName, ids, isAll] = JSON.parse(value),
      picked = pickMaterial(typeName, ids, isAll);
    openPicking(panel.picking);
    panel.selected = picked;
    tellBasilcad({ select: picked });
  },
  panelScope(value) {
    panel.picking.all = value === 'all';
    panel.selected = pickedIds();
    tellBasilcad({ select: panel.selected });
    showPanel();
  },
  panelMaterial: chooseMaterial,
  panelGap(value) {
    const regions = JSON.parse(value).map(n => panel.layout.regions[n]);
    if (!regions.length) return ACTIONS.panelTab('heat');
    const kind = regions[0].kind === 'gap' ? 'outdoors' : 'gap';
    changeDetail(() => regions.forEach(region => setAir(region, kind)));
  },
  panelAddMembrane() {
    panel.picking = panel.picking ? null : { kind: 'joint' };
    showPanel();
  },
  panelJoint(value) {
    const [key, ...between] = JSON.parse(value);
    openPicking({ kind: 'membrane', key, between });
  },
  panelLines(value) {
    const { ids, isDrawn } = JSON.parse(value);
    if (panel.tab !== 'build') PANEL_ACTIONS.panelTab('build');
    openPicking({ kind: 'line', ids });
    if (isDrawn) tellBasilcad({ select: ids });
  },
  panelLineMembrane(id) {
    const { ids } = panel.picking,
      { name } = id ? MATERIALS[id] : { name: NO_MATERIAL.none };
    tellBasilcad({ lines: ids, membrane: id ? { name, colour: MEMBRANE_COLOUR } : { name } });
    closePicking();
  },
  panelMembrane(id) {
    const { key } = panel.picking;
    panel.picking = null;
    changeMoisture(({ membranes }) => {
      if (id) membranes[key] = id;
      else delete membranes[key];
    });
    scrollPanel(scrolledTo);
  },
  panelSpace(value) {
    const ids = JSON.parse(value);
    if (panel.tab !== 'build') PANEL_ACTIONS.panelTab('build');
    openPicking({ kind: 'space', ids });
    if (!ids.every(id => panel.detail.spaces.includes(id))) changeDetail(detail => addSpaces(detail, ids));
  },
  panelNoSpace(value) {
    const ids = JSON.parse(value);
    changePicked(detail => removeSpaces(detail, ids));
  },
  panelJoists(value) {
    PANEL_ACTIONS.panelTab('build');
    PANEL_ACTIONS.panelStuds(value);
  },
  panelStuds: value => openPicking({ kind: 'studs', elements: JSON.parse(value) }),
  panelVoid: key => changeMoisture(detail => (detail.voidAir = key)),
  panelMoisture: () => checkMoisture(),
  panelStopMoisture() {
    stopMoisture();
    showPanel();
  },
  panelPart(key) {
    Object.assign(panel, { part: key, caseShown: null, month: null });
    showPanel();
  },
  panelCase(id) {
    panel.caseShown = id;
    showPanel();
  },
  panelMonth(month) {
    panel.month = panel.month === null ? +month : null;
    showPanel();
    $('months').scrollIntoView({ block: 'nearest' });
  },
  panelFixes: testPanelFixes,
  panelUseFix: usePanelFix,
  panelView(view) {
    panel.view = view;
    showPanel();
  },
  panelCompare() {
    panel.first = { psi: panel.result.psi, factor: panel.result.factor };
    showPanel();
  },
  panelAir(index) {
    const region = panel.layout.regions[index];
    changeDetail(() => setAir(region, NEXT_AIR[region.kind]));
  },
  panelCut: side => changeDetail(detail => (detail.cuts[side] = !panel.layout.cuts[side])),
  panelPlan: value => changeDetail(detail => (detail.plan = value === 'plan')),
};
// The lists of the panel, by data-panel
function changeInPanel({ dataset: { panel: what, type }, value, checked }) {
  if (what === 'sealed') return changeMoisture(detail => setSealed(detail, type, checked));
  if (what === 'studs') return changeDetail(detail => chooseStuds(detail, +type, value));
  if (what === 'stud') {
    const [n, key] = type.split('|');
    return changeDetail(detail => changeStuds(detail, +n, key, value));
  }
  if (what === 'roof') return changeMoisture(detail => (detail.roof = value || null));
  return changeDetail(detail => (detail[what] = cleanSetting('conditions.' + what, value, detail[what])));
}
