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
  if (!isCurrent()) return notify('Wait for the calculation to finish, then save');
  const saved = saveRecords([currentRecord()]);
  if (saved) showSavedTick();
  notify(saved ? 'Saved in this browser' : 'This browser blocked saving. Use Export instead');
  if (state.page === 'saved') render();
}
function saveCopy() {
  if (isCurrent()) {
    const copy = { id: newId(), name: state.design.name.replace(/ \(copy.*\)$/, '') + ' (copy)' };
    Object.assign(state.design, copy);
    Object.assign(state.analysis.design, copy);
    store.set('current', state.design);
  }
  save();
}
function openSaved(id) {
  const record = savedAnalyses().find(saved => saved.id === id);
  if (!record) return;
  try {
    replaceDesign(cleanDesign(record.input), { now: true });
    showResultsFromTop();
  } catch (error) {
    notify('This analysis cannot be opened: ' + error.message, 6000);
  }
}
function importText(text) {
  let message;
  try {
    const count = importAnalyses(text);
    message = count === 1 ? 'Imported and opened.' : count + ' analyses imported. The first one is open.';
  } catch (error) {
    message = error.message;
  }
  $('import-message').textContent = message;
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
    replaceDesign(draft.design, { now: true });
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
    state.setup = startSetup(state.design);
    drawSetup();
    $('setup').showModal();
  },
  undo,
  redo,
  save,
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
  togglePlay,
  selectPosition(index) {
    const y = scrollY;
    choosePosition(+index);
    render();
    scrollTo(0, y);
  },
  testFixes,
  applyFix(index) {
    const { id, name } = state.design;
    replaceDesign({ ...clone(state.fixes[index].design), id, name }, { now: true });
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
  moveLayerOut: index => commit(design => moveLayer(design, +index, -1)),
  moveLayerIn: index => commit(design => moveLayer(design, +index, 1)),
  removeLayer: index => commit(design => design.layers.splice(+index, 1)),
  reverseLayers: () => commit(design => design.layers.reverse()),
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
  },
  showLibrary(section) {
    state.library.section = section;
    render();
  },
  dropWeatherFile: () => commit(design => (design.conditions.useWeatherFile = false)),

  // saved analyses and files
  saveCopy,
  openSaved,
  askDelete(id) {
    state.askedToDelete = id;
    render();
  },
  confirmDelete(id) {
    deleteSaved(id);
    state.askedToDelete = null;
    render();
  },
  importText: () => importText($('import-text').value),
  exportAll: () => downloadJson('hygrothermal-analyses.json', savedAnalyses()),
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
