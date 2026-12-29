function showDrawing() {
  scrollTo({
    top: $('drawing').getBoundingClientRect().top + scrollY - document.querySelector('nav').offsetHeight - 8,
  });
}
// ---------- what the palettes do ----------
const PALETTE_ACTIONS = {
  foldPalette(id) {
    if (isPhone() && id !== 'result') return PALETTE_ACTIONS.dockPalette(id);
    state.palettes.folded[id] = !state.palettes.folded[id];
    store.set('folded', state.palettes.folded);
    const box = $('palette-' + id);
    box.classList.toggle('folded', state.palettes.folded[id]);
    box.querySelector('[data-action=foldPalette]').setAttribute('aria-expanded', !state.palettes.folded[id]);
    drawCharts();
  },
  dockPalette(id) {
    state.palettes.open = state.palettes.open === id ? null : id;
    for (const box of document.querySelectorAll('.palette'))
      box.classList.toggle('out', box.dataset.palette === state.palettes.open);
    for (const tab of $('dock').children) tab.setAttribute('aria-pressed', tab.dataset.value === state.palettes.open);
    document.querySelector('.workspace').classList.toggle('has-out', !!state.palettes.open);
    if (state.palettes.open) $('palette-' + id).querySelector('.palette-body').scrollTop = 0;
    if (state.palettes.open === 'layers') showDrawing();
    drawCharts();
  },
  // The page stays where it is. It may not get shorter before the new chart is drawn, or after that if the place in view would go.
  showChart(key) {
    state.palettes.chart = key;
    const body = $('palette-charts').querySelector('.palette-body'),
      [bar, pane] = body.children,
      place = () => [scrollY, body.scrollTop],
      [pageTop, bodyTop] = place(),
      height = pane.offsetHeight + 'px';
    for (const tab of bar.children) tab.setAttribute('aria-selected', tab.dataset.value === key);
    pane.style.minHeight = height;
    pane.innerHTML = chartViews(state.analysis)[key][1];
    drawCharts();
    pane.style.minHeight = '';
    if (place().join() !== [pageTop, bodyTop].join()) {
      pane.style.minHeight = height;
      scrollTo(0, pageTop);
      body.scrollTop = bodyTop;
    }
    const tab = bar.querySelector('[aria-selected=true]');
    bar.scrollLeft +=
      Math.max(0, tab.offsetLeft + tab.offsetWidth + 24 - bar.scrollLeft - bar.clientWidth) -
      Math.max(0, bar.scrollLeft - tab.offsetLeft + 24);
  },
  pickLayer(index) {
    state.pickedLayer = state.pickedLayer === +index ? null : +index;
    $('palette-layers').querySelector('.palette-body').innerHTML = layersBody(state.analysis.design);
    $('palette-layers').querySelector(`[data-value="${index}"][data-action=pickLayer]`).focus({ preventScroll: true });
    drawSection();
    drawMonths();
  },
};
// A palette is dragged by its title bar, with a mouse or pen on a wide screen
let drag = null,
  dragged = false;
document.addEventListener('pointerdown', event => {
  dragged = false;
  const bar = event.target.closest('.workspace .titlebar');
  if (!bar || event.button || event.pointerType === 'touch' || isPhone() || event.target.closest('a')) return;
  const box = bar.parentNode,
    [x, y] = state.palettes.moved[box.dataset.palette] || [0, 0];
  drag = { box, x: event.clientX - x, y: event.clientY - y, fromX: event.clientX, fromY: event.clientY };
});
document.addEventListener('pointermove', event => {
  if (!drag || (!dragged && Math.hypot(event.clientX - drag.fromX, event.clientY - drag.fromY) < 4)) return;
  dragged = true;
  const at = (state.palettes.moved[drag.box.dataset.palette] = [event.clientX - drag.x, event.clientY - drag.y]);
  drag.box.classList.add('moved');
  drag.box.style.transform = `translate(${at.join('px,')}px)`;
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => (drag = null));
document.addEventListener(
  'click',
  event => {
    if (dragged && event.target.closest('.titlebar')) event.stopPropagation();
    dragged = false;
  },
  true,
);
