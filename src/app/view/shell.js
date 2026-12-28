// ---------- frame around the pages ----------
const PAGES = {
  results: { name: 'Results', draw: resultsPage },
  build: { name: 'Build-up', draw: buildUpPage },
  compare: { name: 'Compare', draw: comparePage },
  junctions: { name: 'Junctions', draw: junctionsPage },
  conditions: { name: 'Conditions', draw: conditionsPage },
  library: { name: 'Library', draw: libraryPage },
  saved: { name: 'Sets', draw: setsPage },
  report: { name: 'Report and method', draw: reportPage },
};
// Draws the page again and puts the cursor back into the field that was in use.
function render() {
  dropTip(); // what it belongs to is drawn again
  const active = document.activeElement,
    fieldId = $('main').contains(active) && active.id,
    caret = active?.selectionStart,
    bodies = () => [...document.querySelectorAll('.palette-body, .tabbar')],
    scrolls = bodies().map(b => [b.scrollTop, b.scrollLeft]);
  $('nav').innerHTML = Object.entries(PAGES)
    .map(([key, { name }]) => `<a href="#${key}"${key === state.page ? ' aria-current="page"' : ''}>${name}</a>`)
    .join('');
  $('main').innerHTML = PAGES[state.page].draw();
  document.body.dataset.page = state.page;
  bodies().forEach((b, i) => scrolls[i] && ([b.scrollTop, b.scrollLeft] = scrolls[i]));
  $('current-place').textContent = placeLabel(state.design);
  $('current-name').textContent = state.design.name;
  $('current').title = fullTitle(state.design);
  $('undo').disabled = !state.past.length;
  $('redo').disabled = !state.future.length;
  const again = fieldId && $(fieldId);
  if (again) {
    again.focus({ preventScroll: true });
    try {
      if (caret != null) again.setSelectionRange(caret, caret);
    } catch {
      // number fields have no caret position
    }
  }
  drawCharts();
}
// The line at the bottom of the screen. An empty text hides it.
function showBusy(text = '') {
  $('busy').style.display = text ? 'block' : 'none';
  $('busy').textContent = text;
}
function notify(text, milliseconds = 2500) {
  showBusy(text);
  setTimeout(() => $('busy').textContent === text && showBusy(), milliseconds);
}
// Basil in the header pauses and plays the weather. He fades while it is paused.
function drawSkyButton() {
  const label = SKY.on ? 'Pause the weather background' : 'Play the weather background';
  $('sky').classList.toggle('paused', !SKY.on);
  $('sky').title = label;
  $('sky').setAttribute('aria-label', label);
}
function showSavedTick() {
  $('save').classList.add('done');
  setTimeout(() => $('save').classList.remove('done'), 1500);
}
