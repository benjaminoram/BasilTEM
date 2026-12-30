// ---------- what the buttons do ----------
function showPage(name) {
  state.page = Object.hasOwn(PAGES, name) ? name : 'results';
  if (location.hash !== '#' + state.page) {
    try {
      history.replaceState(null, '', '#' + state.page);
    } catch {
      location.hash = state.page;
    }
  }
  render();
  calculateJunctions();
  $('nav').querySelector('[aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function showResultsFromTop() {
  showPage('results');
  scrollTo(0, 0);
}
function openPicker(picker) {
  state.picker = { query: '', ...picker };
  drawPicker();
  $('picker').showModal();
}
function closePicker() {
  if ($('picker').open) $('picker').close();
}

// Puts the material picked in the dialog into its layer, or into a new layer
function putMaterial(design, { layer, insertAt }, id) {
  if (layer != null) setLayerMaterial(design, layer, id);
  else if (insertAt != null) insertLayer(design, insertAt, id);
}

function save() {
  const saved = saveOpenSet(APP_NAME);
  if (saved) showSavedTick();
  notify(saved ? 'Set saved in this browser' : 'This browser blocked saving. Use Export instead');
  if (state.page === 'saved') render();
  return saved;
}
function saveCopy() {
  rememberForUndo();
  Object.assign(state.set, {
    id: newId(),
    name: cleanSetName(state.set.name.replace(/ \(copy\)$/, '').slice(0, 72) + ' (copy)'),
  });
  save();
}
// Runs an action that closes the open set, once the user has decided about unsaved changes
function leaveSet(action) {
  if (!state.set.unsaved) return action();
  state.afterLeaving = action;
  drawLeaving();
  $('leaving').showModal();
}
function goOnLeaving() {
  $('leaving').close();
  state.afterLeaving();
}
const closeSwitcher = () => $('switcher').close();
function openSavedSet(id) {
  const record = savedSet(id);
  if (!record) return;
  try {
    openSet(cleanSet(record));
    showResultsFromTop();
  } catch (error) {
    notify('This set cannot be opened: ' + error.message, 6000);
  }
}
function importText(text) {
  try {
    const sets = importSets(text, APP_NAME),
      [first] = sets,
      message =
        sets.length === 1 ? `Imported “${first.name}”.` : `${sets.length} sets imported, “${first.name}” first.`;
    render();
    $('import-message').textContent = message + ' It is in the saved sets.';
    leaveSet(() => {
      openSet(first);
      $('import-message').textContent = message + ' It is open now.';
    });
  } catch (error) {
    $('import-message').textContent = error.message;
  }
}
// To the names and layers of a build-up that was just added
function showNewBuildUp() {
  showPage('build');
  scrollTo(0, 0);
}

const PLAY_INTERVAL = 110; // ms for each drawing of the year
function togglePlay() {
  if (state.playing) {
    clearInterval(state.playing);
    state.playing = 0;
  } else
    state.playing = setInterval(() => {
      if (!['results', 'build'].includes(state.page) || !state.analysis) return togglePlay();
      state.filmDay = (state.filmDay + 1) % state.analysis.result.film.length;
      drawDay();
    }, PLAY_INTERVAL);
  for (const id of ['play', 'stud-play']) if ($(id)) $(id).textContent = state.playing ? 'Pause' : 'Play year';
}

// Runs a change on the draft of the guided setup and draws the step again
function inSetup(change) {
  change(state.setup);
  drawSetup();
}
function setupNext() {
  const draft = state.setup,
    name = SETUP_STEPS[draft.step];
  if (name === 'check') {
    closeSetup();
    if (isUntouched()) replaceDesign(draft.design, { now: true });
    else addBuildUp(draft.design);
    return showResultsFromTop();
  }
  if (name === 'goal' || name === 'element') dropOtherConstruction(draft);
  draft.step++;
  drawSetup();
}
function closeSetup() {
  state.setup = null;
  $('setup').close();
}

// By the data-action of the button. The argument is its data-value.
const ACTIONS = {
  // header
  openSetup() {
    state.setup = startSetup(state.design, nextShortName());
    drawSetup();
    $('setup').showModal();
  },
  undo,
  redo,
  save,
  openSwitcher() {
    drawSwitcher();
    $('switcher').showModal();
  },
  closeSwitcher,
  showBuildUp(index) {
    closeSwitcher();
    showBuildUp(+index);
  },
  showSets() {
    closeSwitcher();
    showPage('saved');
    scrollTo(0, 0);
  },
  toggleSky() {
    SKY.run(!SKY.on);
    store.set('sky', SKY.on ? 1 : 0);
    drawSkyButton();
    notify(SKY.on ? 'Weather playing' : 'Weather paused. Tap Basil to play', 2000);
  },
  showCaution: openCaution,
  acceptCaution() {
    const isFirst = !cautionAccepted(),
      from = $('caution').getBoundingClientRect();
    $('show-caution').hidden = false;
    store.set('cautionAccepted', 1);
    $('caution').close();
    if (!isFirst) return;
    scrollTo(0, 0);
    flyToIcon(from);
  },

  // results
  ...PALETTE_ACTIONS,
  ...COMPARE_ACTIONS,
  ...JUNCTION_ACTIONS,
  ...PANEL_ACTIONS,
  togglePlay,
  chooseCase(id) {
    const y = scrollY;
    if (state.fixes === 'running' && !isChecking()) showBusy();
    chooseCase(id);
    render();
    $('drawing').querySelector(`[data-value="${id}"]`).focus({ preventScroll: true });
    scrollTo(0, y);
  },
  showDrawing(name) {
    if (state.playing) togglePlay();
    state.drawing = name;
    render();
    $('drawing').querySelector(`[data-action=showDrawing][data-value=${name}]`).focus({ preventScroll: true });
  },
  // The large drawing, on the day of the month nearest to condensation
  showMonth(month) {
    const { film, startMonth, positions } = state.analysis.result,
      counted = positions.filter(p => !p.info),
      dampest = ({ day }) => Math.max(...counted.map(p => finalYear(p.RH)[day])),
      days = film.map((f, index) => ({ index, f })).filter(({ f }) => monthOfDay(startMonth, f.day) === +month);
    state.filmDay = days.reduce((a, b) => (dampest(b.f) > dampest(a.f) ? b : a)).index;
    ACTIONS.showDrawing('day');
  },
  selectPosition(index) {
    const y = scrollY;
    choosePosition(+index);
    render();
    scrollTo(0, y);
  },
  testFixes,
  applyFix(index) {
    const design = clone(state.design);
    state.fixes[index].apply(design);
    replaceDesign(design, { now: true });
    scrollTo(0, 0);
  },

  // build-up and library
  pickConstruction: () => openPicker({ kind: 'construction' }),
  pickBracketWall: () => openPicker({ kind: 'construction', query: 'Rainscreen on helping hand brackets' }),
  pickMaterial: index => openPicker({ kind: 'material', layer: +index }),
  addLayer: index => openPicker({ kind: 'material', insertAt: +index + 1 }),
  closePicker,
  showBracketSettings() {
    closePicker();
    $('bracket-type').scrollIntoView({ block: 'center' });
    $('bracket-type').focus({ preventScroll: true });
  },
  moveLayerOut: index => commit(design => swapLayers(design, +index, +index - 1)),
  moveLayerIn: index => commit(design => swapLayers(design, +index, +index + 1)),
  swapLayers(index) {
    closePicker();
    commit(design => swapLayers(design, state.picker.layer, +index));
  },
  removeLayer: index => commit(design => design.layers.splice(+index, 1)),
  reverseLayers: () => commit(design => design.layers.reverse()),
  addSoil: () => commit(addSoil),
  setMaterial(id) {
    closePicker();
    commit(design => putMaterial(design, state.picker, id));
  },
  useConstruction(id) {
    closePicker();
    commit(design => putConstruction(design, id));
    showResultsFromTop();
  },
  newMaterial() {
    if (!$('picker').open) state.picker = { kind: 'material', query: '' }; // from the library: no layer to change
    drawMaterialForm();
    if (!$('picker').open) $('picker').showModal();
  },
  createMaterial() {
    const own = cleanMaterial({ ...readMaterialForm(), id: 'u_' + newId() });
    closePicker();
    commit(design => {
      design.materials[own.id] = own;
      putMaterial(design, state.picker, own.id);
    });
    if (state.picker.kind === 'option') COMPARE_ACTIONS.addOption(own.id);
  },
  showLibrary(section) {
    state.library.section = section;
    render();
  },
  dropWeatherFile: () => commit(design => (design.conditions.useWeatherFile = false)),

  // sets and files
  openBuildUp(index) {
    showBuildUp(+index);
    showResultsFromTop();
  },
  addBuildUp() {
    closeSwitcher();
    openPicker({ kind: 'construction', action: 'addConstruction' });
  },
  addConstruction(id) {
    closePicker();
    addConstruction(id);
    showNewBuildUp();
  },
  duplicateBuildUp(index) {
    closeSwitcher();
    duplicateBuildUp(+index);
    showNewBuildUp();
  },
  removeBuildUp(index) {
    removeBuildUp(+index);
    notify('Removed from the set. Undo brings it back');
  },
  copyFromSaved(ids) {
    const [setId, buildUpId] = ids.split(' '),
      { design } = cleanBuildUp(savedSet(setId).buildUps.find(b => b.id === buildUpId));
    addBuildUp(design);
    notify('Added to the open set');
  },
  newSet: () => leaveSet(() => openPicker({ kind: 'construction', action: 'startSet' })),
  startSet(id) {
    const design = { ...clone(state.design), id: newId(), location: '', shortName: '' };
    closePicker();
    putConstruction(design, id);
    openSet({ ...newSet(design), unsaved: true });
    showNewBuildUp();
  },
  openSet(id) {
    closeSwitcher();
    leaveSet(() => openSavedSet(id));
  },
  leaveSaved() {
    if (save()) goOnLeaving();
    else $('leaving').close();
  },
  leaveUnsaved: goOnLeaving,
  cancelLeaving: () => $('leaving').close(),
  saveCopy,
  askDelete(id) {
    state.askedToDelete = id;
    render();
  },
  confirmDelete(id) {
    deleteSaved(id);
    if (id === state.set.id) state.set.unsaved = true;
    store.set('set', state.set);
    state.askedToDelete = null;
    render();
  },
  importText: () => importText($('import-text').value),
  exportSet: () => downloadJson(fileName(state.set, '.json'), setRecordOf(state.set, APP_NAME)),
  exportAll: () => downloadJson('basiltem-sets.json', savedSets()),
  exportJson: () => downloadJson(fileName(state.design, '.json'), currentRecord()),
  exportCsv: () => download(fileName(state.analysis.design, '.csv'), dailyCsv(state.analysis), 'text/csv'),
  exportReport: () =>
    download(fileName(state.analysis.design, '-report.html'), reportFile(state.analysis), 'text/html'),
  async copyExport() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(currentRecord()));
      notify('Export text copied');
    } catch {
      notify('This browser blocked copying');
    }
  },
  runBenchmark,
  checkGrid,

  // guided setup
  setupGoal: goal => inSetup(draft => chooseGoal(draft, goal, state.design)),
  setupElement: element => inSetup(draft => chooseElement(draft, element)),
  setupConstruction(id) {
    inSetup(draft => chooseConstruction(draft, id));
    if (isExistingWall(state.setup)) $('setup').querySelector('.mid').scrollTop = 0; // to the added insulation
  },
  setupStep: name => inSetup(draft => (draft.step = SETUP_STEPS.indexOf(name))),
  setupBack: () => inSetup(draft => draft.step--),
  setupNext,
  setupCancel: closeSetup,
};
