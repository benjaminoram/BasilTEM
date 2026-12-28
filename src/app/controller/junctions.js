// ---------- calculating the junctions ----------
let junctionRun = 0; // a newer number means that the junctions have changed since
let stopJunctionRun = () => {};
const JUNCTION_PAGES = ['junctions', 'report'];

// Works out every junction whose result is missing, the one on the page first, and then the changes that could help it
async function calculateJunctions() {
  const number = ++junctionRun;
  stopJunctionRun();
  if (!JUNCTION_PAGES.includes(state.page) || !currentJunction()) return;
  const chosen = junctionContext(currentJunction()),
    others = junctionsOf(state.set).map(junctionContext),
    variants = state.page === 'junctions' ? fixesOf(chosen).map(fix => fix.context) : [],
    missing = new Map(
      [chosen, ...others, ...variants].map(context => [junctionKey(context), context]).filter(([key]) => !junctionResults.has(key)), // prettier-ignore
    ),
    isLatest = () => number === junctionRun,
    show = () => isLatest() && JUNCTION_PAGES.includes(state.page) && showJunctionResults();
  // one after the other, so that the first results show at once and one that fails does not hold up the rest
  for (const [key, context] of missing) {
    try {
      const [result] = await runJob('junctions', [junctionInput(context)], undefined, stop => (stopJunctionRun = stop));
      keepJunctionResult(key, result);
    } catch (error) {
      if (isLatest()) keepJunctionResult(key, { error: error.message });
    }
    if (!isLatest()) return;
    show();
  }
}
// Only the results are drawn again, because the user may be typing in a field
function showJunctionResults() {
  if (state.page === 'report') return void ($('report-junctions').innerHTML = junctionReport());
  dropTip();
  $('junction-list').innerHTML = junctionTable();
  $('junction-result').innerHTML = junctionResultPanel();
  drawJunction();
}

// ---------- drawings from basilcad ----------
// The files of a zip that are asked for by name: { name: text }. basilcad's .basil files are zips
async function unzip(buffer, names) {
  const view = new DataView(buffer),
    decoder = new TextDecoder(),
    files = {};
  let end = view.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This file is damaged.');
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const [method, size, nameLength, more, comment, start] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)], // prettier-ignore
      name = decoder.decode(new Uint8Array(buffer, at + 46, nameLength));
    if (names.includes(name)) {
      const data = new Uint8Array(buffer, start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true), size); // prettier-ignore
      files[name] = method
        ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
        : decoder.decode(data);
    }
    at += 46 + nameLength + more + comment;
  }
  return files;
}
const DRAWING_IN_ZIP = 'drawing.json',
  MOST_BYTES = 30e6;
async function parseDrawingFile(file) {
  if (file.size > MOST_BYTES) throw new Error('This file is too large for a junction.');
  const buffer = await file.arrayBuffer(),
    isZip = buffer.byteLength > 22 && new DataView(buffer).getUint32(0, true) === 0x04034b50,
    text = isZip ? (await unzip(buffer, [DRAWING_IN_ZIP]))[DRAWING_IN_ZIP] : new TextDecoder().decode(buffer);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('This is not a drawing saved by basilcad. In basilcad choose File ▸ Save, or Save a copy (.json).');
  }
}
async function importDrawing(file) {
  const asked = currentJunction().id;
  try {
    const reading = readDrawing(await parseDrawingFile(file));
    if (currentJunction()?.id !== asked) return;
    state.junction = junctionForDrawing(reading);
    state.drawingImport = { junction: currentJunction().id, reading, choices: {} };
    if (!reading.unknown.length) return useDrawing();
  } catch (error) {
    state.drawingImport = { junction: asked, error: error.message };
  }
  showDrawingPart();
}
function useDrawing() {
  const { junction, reading, choices } = state.drawingImport;
  try {
    putDrawing(reading, choices);
    state.drawingImport = null;
    render();
    notify('The junction now follows your drawing. Undo takes it back', 5000);
    $('junction-detail').scrollIntoView({ block: 'start' });
  } catch (error) {
    state.drawingImport = { junction, error: error.message };
    showDrawingPart();
  }
}
function showDrawingPart() {
  render();
  calculateJunctions();
  $('junction-drawing')?.scrollIntoView({ block: 'center' });
}
function chooseDrawnMaterial(index, id) {
  const { reading, choices } = state.drawingImport;
  choices[reading.unknown[index]] = id;
  $('junction-drawing').querySelector('[data-action=useDrawing]').disabled = !reading.unknown.every(name => choices[name]); // prettier-ignore
}

const JUNCTION_ACTIONS = {
  exportDrawing() {
    const junction = currentJunction(),
      title = `${junctionName(junction)}, ${fullTitle(junctionContext(junction).wallDesign)}`,
      drawing = drawingOf(junctionContext(junction), { title, colourOf: m => (partShades(m)[0].length === 7 ? partShades(m)[0] : '#ffffff'), app: APP_NAME }); // prettier-ignore
    downloadJson(fileName({ name: junctionName(junction) }, '-basilcad.json'), drawing);
    notify('Saved. Now open the file in basilcad', 5000);
  },
  chooseDrawing: () => $('drawing-file').click(),
  useDrawing,
  removeDrawing() {
    changeJunctions(() => (currentJunction().drawing = null));
    notify('Back to the settings. Undo brings the drawing back');
  },
  pickJunction: () => openPicker({ kind: 'junction' }),
  addJunction(type) {
    closePicker();
    addJunctions([type]);
    $('junction-detail').scrollIntoView({ block: 'start' });
  },
  addUsualJunctions: () => addJunctions(usualJunctions()),
  showJunction(index) {
    state.junction = +index;
    render();
    calculateJunctions();
    $('junction-detail').scrollIntoView({ block: 'start' });
  },
  duplicateJunction(index) {
    changeJunctions(list => {
      const copy = { ...clone(list[index]), id: newId() };
      copy.name = `${junctionName(copy)} (copy)`.slice(0, MAX_JUNCTION_NAME);
      list.splice(+index + 1, 0, copy);
      state.junction = +index + 1;
    });
  },
  removeJunction(index) {
    changeJunctions(list => list.splice(+index, 1));
    notify('Junction removed. Undo brings it back');
  },
  useJunctionFix(index) {
    const { change } = fixesOf(junctionContext(currentJunction()))[index];
    changeJunctions(() => Object.assign(currentJunction().options, change));
  },
  usualJunctionSettings: () => changeJunctions(() => (currentJunction().options = {})),
  showJunctionView(view) {
    state.junctionView = view;
    showJunctionResults();
    $('junction-result')
      .querySelector(`[data-action=showJunctionView][data-value=${view}]`)
      .focus({ preventScroll: true });
  },
  // The hourly simulation of the wall follows mould at this temperature factor
  checkJunctionMould() {
    const context = junctionContext(currentJunction()),
      { factor } = junctionResult(context),
      index = state.set.buildUps.findIndex(b => 'set:' + b.design.id === context.wallRef);
    if (index < 0) return;
    showBuildUp(index);
    commit(design => changeSetting(design, 'conditions.weakSpot', Math.floor(factor * 100) / 100), { now: true });
    showResultsFromTop();
    notify('The hourly check now follows mould at this junction. Undo takes it back', 5000);
  },
};
