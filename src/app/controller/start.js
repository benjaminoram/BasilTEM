// ---------- form fields ----------
function readFile(input, use) {
  const [file] = input.files;
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => use(reader.result);
  reader.readAsText(file);
}
const FILE_INPUTS = {
  'weather-file': text => {
    try {
      state.weatherFile = HX.parseEPW(text);
      commit(design => (design.conditions.useWeatherFile = true));
    } catch (error) {
      notify(error.message, 6000);
    }
  },
  'import-file': importText,
};
function changeAddedInsulation(draft, property, value) {
  if (property === 'where') return chooseAddedInsulation(draft, value);
  const { added } = draft;
  added[property] = property === 'thickness' ? toNumber(value, added.thickness, ...ADDED_THICKNESS) : value;
  applyConstruction(draft);
}
document.addEventListener('change', ({ target }) => {
  const { setting, layer, added, value: index } = target.dataset,
    inDialog = state.setup && $('setup').contains(target);
  if (target.id === 'drawing-file') target.files[0] && takeDrawing(readDrawingFile(target.files[0]));
  else if (target.dataset.panel) changeInPanel(target);
  else if (target.dataset.drawn) chooseDrawnMaterial(+target.dataset.drawn, target.value);
  else if (FILE_INPUTS[target.id]) readFile(target, FILE_INPUTS[target.id]);
  else if (added) inSetup(draft => changeAddedInsulation(draft, added, target.value));
  else if (setting && inDialog) inSetup(draft => changeSetting(draft.design, setting, target.value));
  else if (LABELS.includes(setting)) changeLabel(setting, target.value);
  else if (target.dataset.junction) changeJunction(target.dataset.junction, target.value);
  else if (target.dataset.option) setOptionThickness(+target.dataset.option, target.value);
  else if (target.id === 'set-name') renameSet(target.value);
  else if (target.dataset.studs) commit(design => placeStuds(design, target.dataset.studs, target.value));
  else if (setting) commit(design => changeSetting(design, setting, target.value));
  else if (layer) {
    const value = target.type === 'checkbox' ? target.checked : target.value;
    commit(design => changeLayer(design, +index, layer, value));
  }
});

// Search boxes and type lists, by data-search. Only the list below them is drawn again, so that typing is not disturbed.
const SEARCHES = {
  library: { holder: () => state.library, list: libraryList },
  picker: { holder: () => state.picker, list: pickerList },
  setup: { holder: () => state.setup, list: () => setupList(state.setup) },
  panel: { holder: () => panel.picking, list: () => panelPickList() },
};
function search(name, query, typing) {
  const { holder, list } = SEARCHES[name],
    other = $(`${name}-${typing ? 'type' : 'search'}`);
  holder().query = query;
  if (other) other.value = typing ? '' : query;
  $(`${name}-list`).outerHTML = list();
}
document.addEventListener('input', ({ target }) => {
  const { search: name, mould } = target.dataset;
  if (target.id === 'pasted-drawing') state.drawingImport.pasted = target.value;
  if (name) search(name, target.value, target.type === 'search');
  if (mould) {
    state.mouldCalculator[mould] = +target.value;
    render();
  }
  if (['film-day', 'stud-day'].includes(target.id)) {
    state.filmDay = +target.value;
    drawDay();
  }
});

// ---------- buttons and keys ----------
document.addEventListener('click', ({ target }) => {
  const pressed = target.closest('[data-action]');
  if (pressed) ACTIONS[pressed.dataset.action](pressed.dataset.value);
});
$('setup').addEventListener('cancel', event => {
  event.preventDefault();
  closeSetup();
});
// Until the caution notice is accepted, nothing but its button closes it.
$('caution').addEventListener('cancel', event => {
  if (!cautionAccepted()) event.preventDefault();
});
$('caution').addEventListener('close', () => {
  if (!cautionAccepted()) openCaution(); // some browsers close a dialog at the second Escape whatever the page says
});
$('caution').addEventListener('click', ({ target }) => {
  if (target === $('caution') && cautionAccepted()) $('caution').close();
});
$('switcher').addEventListener('click', ({ target }) => {
  if (target === $('switcher')) $('switcher').close();
});
$('welcome').addEventListener('click', ({ target }) => {
  if (target.closest('button')) $('welcome').hidden = true;
});
document.addEventListener('keydown', event => {
  const isUndo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z',
    isTyping = /INPUT|TEXTAREA/.test(event.target.tagName);
  if (!isUndo || isTyping || state.setup) return;
  event.preventDefault();
  if (IN_PANEL) tellBasilcad({ step: event.shiftKey ? 'redo' : 'undo' });
  else if (event.shiftKey) redo();
  else undo();
});
addEventListener('hashchange', () => {
  if (IN_PANEL) return;
  if (takeLinkedDrawing() || takeLinkedBuildUp()) return;
  showPage(location.hash.slice(1));
  scrollTo(0, Math.min(scrollY, document.querySelector('header').offsetHeight)); // to the top of the page, under the tabs
});
// A readout goes once its chart scrolls, or something else is touched. A finger sends no pointerleave when a chart is replaced under it.
addEventListener('scroll', dropTip, { capture: true, passive: true });
addEventListener('pointercancel', dropTip);
addEventListener('pointerdown', ({ target }) => !tipOwner?.contains(target) && dropTip());
matchMedia('(max-width: 760px)').addEventListener('change', render); // charts of palettes in the dock are drawn when they open

// ---------- redraw when the width or the theme changes ----------
let drawnWidth = 0;
new ResizeObserver(() => {
  const width = $('main').clientWidth;
  if (Math.abs(width - drawnWidth) <= 2) return;
  drawnWidth = width;
  drawCharts();
}).observe($('main'));
new MutationObserver(drawCharts).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});

// ---------- start ----------
onChange.push(({ now, labelsOnly }) => {
  if (state.comparison.running && comparedBuildUp !== state.design.id) stopComparison();
  if (!labelsOnly && !state.stale) cancelCalculation(); // the results are there already
  render();
  calculateJunctions();
  if (state.stale && !labelsOnly) scheduleCalculation(now ? 0 : undefined);
});
function firstSet(kept) {
  const set = kept?.set || store.get('set', null),
    design = kept?.design || store.get('current', null); // from before version 14
  try {
    if (set) return cleanSet(set);
    if (design) return setAround(cleanDesign(design));
  } catch {
    // what is stored cannot be read, so start with the example
  }
  return newSet(newDesign(FIRST_CONSTRUCTION));
}
// kept: state that a Claude preview hands over when the page is replaced by a newer version
function start(kept) {
  store.copyFormerEntries();
  adoptSingleAnalyses(APP_NAME);
  const isUsed = kept?.set || kept?.design || store.get('set', null) || store.get('current', null),
    isFirstVisit = !isUsed && !store.get('seen', 0);
  state.set = firstSet(kept);
  state.palettes.folded = store.get('folded', {});
  const isLinked = takeLinkedDrawing() || takeLinkedBuildUp();
  if (!isLinked) showPage(location.hash.slice(1));
  scheduleCalculation(0);
  if (isFirstVisit) {
    store.set('seen', 1);
    $('welcome').hidden = isLinked;
  }
  $('show-caution').hidden = !store.get('cautionAccepted', 0);
  if (!cautionAccepted()) openCaution();
  window.claude?.hot?.snapshot?.(() => ({ set: state.set }));

  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
  SKY.start(
    [document.querySelector('header'), document.querySelector('nav')],
    !!store.get('sky', reducedMotion ? 0 : 1),
  );
  drawSkyButton();
}
if (IN_PANEL) startPanel();
else if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start(window.claude?.hot?.data);
