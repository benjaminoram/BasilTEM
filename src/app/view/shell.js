// ---------- frame around the pages ----------
const PAGES = {
  results: { name: 'Results', draw: resultsPage },
  build: { name: 'Build-up', draw: buildUpPage },
  conditions: { name: 'Conditions', draw: conditionsPage },
  library: { name: 'Library', draw: libraryPage },
  saved: { name: 'Saved', draw: savedPage },
  report: { name: 'Report and method', draw: reportPage },
};
// Draws the page again and puts the cursor back into the field that was in use.
function render() {
  const active = document.activeElement,
    fieldId = $('main').contains(active) && active.id,
    caret = active?.selectionStart;
  $('nav').innerHTML = Object.entries(PAGES)
    .map(([key, { name }]) => `<a href="#${key}"${key === state.page ? ' aria-current="page"' : ''}>${name}</a>`)
    .join('');
  $('main').innerHTML = PAGES[state.page].draw();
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
function drawSkyButton() {
  const label = SKY.on ? 'Pause the weather background' : 'Play the weather background',
    path = SKY.on ? 'M5 3h3.5v14H5zM11.5 3H15v14h-3.5z' : 'M5 3l12 7-12 7z';
  $('sky').innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
  $('sky').title = label;
  $('sky').setAttribute('aria-label', label);
}
