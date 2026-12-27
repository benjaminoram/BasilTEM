// ---------- guided setup dialog ----------
const setupFields = draft => settingFields(draft.design, 'setup-');
const warn = (title, text) => note({ title, text, warning: true });
const say = (title, text) => note({ title, text });

function goalStep({ goal }) {
  const cards = Object.entries(GOALS).map(([key, g]) =>
    card({ action: 'setupGoal', value: key, title: g.name, text: g.hint, pressed: key === goal }),
  );
  return `<div class="cards">${cards.join('')}</div>${say('You can’t break anything', 'Every step has a sensible default. If you are unsure, keep it and change it later.')}`;
}
function elementStep({ goal, design }) {
  const cards = Object.entries(ELEMENTS).map(([key, e]) =>
    card({ action: 'setupElement', value: key, title: e.name, text: e.hint, pressed: key === design.element }),
  );
  const help = say(
    'Where is the mould?',
    'In a corner or behind furniture: choose the external wall. On a top-floor ceiling: choose the ceiling below a cold loft or the flat roof. Low on a ground-floor wall may be rising damp or a leak, which this tool does not model.',
  );
  return `<div class="cards">${cards.join('')}</div>${goal === 'damp' ? help : ''}`;
}

function addedInsulationFields({ added, construction: id }) {
  const way = ADDED_INSULATION[added.where],
    cavity = hasSealedCavity(construction(id).layers),
    ways = Object.entries(ADDED_INSULATION)
      .filter(([key]) => key !== 'cavity' || cavity)
      .map(([key, { name }]) => [key, name]),
    fields = [field('added-where', 'Where', selectBox('added-where', 'data-added="where"', ways, added.where))];
  if (way.types)
    fields.push(field('added-type', 'Type', selectBox('added-type', 'data-added="type"', Object.entries(way.types), added.type))); // prettier-ignore
  if (way.thickness) {
    const [min, max] = ADDED_THICKNESS,
      input = `<input id="added-thickness" type="number" min="${min}" max="${max}" value="${added.thickness}" data-added="thickness">`;
    fields.push(field('added-thickness', 'Thickness', withUnit(input, 'mm')));
  }
  return `<h3 class="grp">Added insulation</h3>${form(...fields)}${way.advice ? note(way.advice) : ''}`;
}
const RECOGNISE_WALL =
    'Measure the wall at a door or window. About 230 to 250 mm with plaster is usually solid brick. 270 mm or more, with bricks laid end to end, is usually a cavity wall. A hollow sound inside suggests plasterboard on studs or dabs.',
  RECOGNISE_ROOF =
    'Look at the underside of the roof tiles. Black, brittle sheet is old bituminous felt. Thin, pale fabric with printing is a breather membrane.';
const RECOGNISE = { wall: RECOGNISE_WALL, loft: RECOGNISE_ROOF, pitch: RECOGNISE_ROOF };
const setupList = draft =>
  listOf('setup', constructionCards(setupConstructions(draft), draft.query, 'setupConstruction', draft.construction));
function constructionStep(draft) {
  const { design, query } = draft,
    fields = setupFields(draft),
    parts = [];
  if (isExistingWall(draft)) parts.push(addedInsulationFields(draft));
  else if (hasBridge(cladding, design))
    parts.push(`<h3 class="grp">Helping hand brackets</h3>${form(bridgeFields(cladding, fields))}`);
  if (hasStuds(design)) parts.push(`<h3 class="grp">${capitalise(studName(design))}s</h3>${form(studFields(fields))}`);
  if (crossing(windPost, design)) parts.push(`<h3 class="grp">Wind posts</h3>${form(bridgeFields(windPost, fields))}`);
  if (isRoof(design)) parts.push(`<h3 class="grp">Chimney stack</h3>${form(bridgeFields(chimney, fields))}`);
  parts.push(
    searchFields({
      id: 'setup',
      label: 'Search constructions',
      query,
      placeholder: 'brick, stone, helping hand',
      constructions: setupConstructions(draft),
    }),
    say(
      'Not sure what you have?',
      RECOGNISE[design.element] || 'Choose the nearest match. You can change every layer afterwards.',
    ),
    setupList(draft),
  );
  return parts.join('');
}

function placeStep(draft) {
  const { design } = draft,
    { setting } = setupFields(draft),
    c = (key, options) => setting('conditions.' + key, options),
    wall = isOutdoorWall(design),
    climate = climateOf(design),
    yearlyRain = mean(climate.rain) * DAYS,
    notes = [];
  if (wall && yearlyRain > 1000)
    notes.push(
      warn(
        'This is a rainy place',
        `About ${formatNumber(yearlyRain)} mm a year. Absorbent brick or stone facing the wind can stay wet all winter, so be careful with inside insulation.`,
      ),
    );
  if (Math.max(...climate.temperature) > 24)
    notes.push(
      warn(
        'Hot summers here',
        'If the building is air-conditioned, vapour flows inwards. Choose “Air-conditioned building” on the next step and the warm design year here.',
      ),
    );
  if (Math.min(...climate.temperature) < -4)
    notes.push(
      say('Cold winters here', 'A continuous vapour control layer on the warm side matters most in this climate.'),
    );
  const direction = wall
    ? 'Choose the wall that gets most wind and rain if you want the worst case.'
    : 'North-facing roofs dry slowest in the northern hemisphere.';
  return (
    form(
      c('climate'),
      hasDirection(design) ? c('directions') : '',
      hasDirection(design) && design.conditions.directions === 'one' ? c('orientation', { help: direction }) : '',
      wall ? c('exposure') + c('drivingRain', { label: 'Driving rain on this wall' }) : '',
      c('designYear', { help: 'The cold design year is the safe choice for heated buildings.' }),
      c('altitude', { help: 'Optional.' }),
    ) + notes.join('')
  );
}
function roomStep(draft) {
  const fields = setupFields(draft),
    household = say(
      'Investigating a real home?',
      'Choose “My household, from daily habits”. It estimates humidity from people, washing and ventilation, so you can see which habit matters.',
    );
  return `${form(fields.setting('conditions.room'), fields.setting('conditions.moistureLoads'))}${roomClimateFields(fields)}${draft.goal === 'damp' ? household : ''}${say('Why it matters', 'Room air holds the moisture that condenses on cold surfaces. A family gives off roughly 5 to 12 litres a day.')}`;
}
const SHORT_RAIN_LEAK = [
  [0, 'None'],
  [1, '1% of driving rain, design assumption'],
  [2, '2%, poor detailing'],
];
const SHORT_START_HUMIDITY = [
  [60, 'Dry existing building'],
  [80, 'Normal'],
  [95, 'Damp, recent construction'],
  [99, 'Wet, just built or flooded'],
];
function weakSpotsStep(draft) {
  const { design } = draft,
    { setting } = setupFields(draft),
    c = (key, options) => setting('conditions.' + key, options),
    sealedFinish = ['vinyl', 'gloss'].includes(design.conditions.finish);
  return `${form(
    c('weakSpot', {
      help: 'Mould nearly always starts at corners, window reveals or behind furniture.',
      options: WEAK_SPOTS.map(w => [w.factor, w.name]),
    }),
    c('airtightness', {
      label: 'How draughty is it?',
      help: 'If unknown: older homes 10, recent homes 5.',
    }),
    c('finish', { help: '' }),
    isOutdoorWall(design)
      ? c('rainLeak', {
          help: 'Use 1% for timber walls that have no drained cavity.',
          options: SHORT_RAIN_LEAK,
        })
      : '',
    c('startHumidity', { label: 'How wet is it at the start?', options: SHORT_START_HUMIDITY }),
  )}${say('Air leaks carry more moisture than diffusion', 'Gaps at sockets, downlights and loft hatches let humid room air reach cold layers. Sealing them is often the cheapest fix.')}${sealedFinish ? warn('That finish is close to a vapour barrier', 'It stops the wall drying to the room. On old solid walls, use mineral or clay paint.') : ''}`;
}

function checkStep(draft) {
  const { design } = draft,
    c = design.conditions,
    weakSpot = WEAK_SPOTS.find(w => w.factor === c.weakSpot)?.name || 'Own value',
    exposure = `${directionsText(design)}, ${EXPOSURES[c.exposure].name.toLowerCase()}. ${DRIVING_RAIN[c.drivingRain].name}`;
  const rows = [
    ['Element', ELEMENT(design).name, 'element'],
    ['Construction', design.name, 'construction'],
    ...BRIDGES.filter(bridge => hasBridge(bridge, design)).map(bridge => [...bridge.summary(design), 'construction']),
    ...(hasStuds(design) ? [[capitalise(studName(design)) + 's', studSummary(design), 'construction']] : []),
    ['Place', `${c.climate}, ${lowerFirst(DESIGN_YEARS[c.designYear].name)}`, 'place'],
    ...(isOutdoorWall(design) ? [['Exposure', exposure, 'place']] : []),
    ['Room', `${ROOMS[c.room].name}. ${loadsText(design)}`, 'room'],
    ['Weak spot', weakSpot, 'weakSpots'],
    ['Airtightness', AIRTIGHTNESS[c.airtightness]?.name || `q50 = ${c.airtightness}`, 'weakSpots'],
  ].map(
    ([name, value, step]) =>
      `<tr><td>${name}</td><td><b>${escapeHtml(value)}</b></td><td class="n">${button('Change', 'setupStep', { value: step, link: true })}</td></tr>`,
  );
  const signs = warningSigns(design).map(sign => note({ ...sign, warning: true })),
    clear = say('No obvious warning signs', 'The simulation will check it hour by hour over several years.');
  const { setting } = setupFields(draft),
    labels = LABELS.map(label => setting(label)),
    destination = isUntouched()
      ? ''
      : `<p class="note">It will be added to the open set, “${escapeHtml(state.set.name)}”.</p>`;
  return `${form(...labels)}${destination}<table style="margin-top:18px">${rows.join('')}</table>
  ${smallSection(design, 'height:90px;margin:18px 0 8px;border-radius:4px;overflow:hidden')}
  <div class="row note" style="justify-content:space-between"><span>Outside</span><span>Room</span></div>
  ${signs.join('') || clear}`;
}

const SETUP_VIEWS = {
  goal: { title: () => 'What do you want to do?', body: goalStep },
  element: { title: () => 'Which part of the building?', body: elementStep },
  construction: {
    title: ({ goal }) => (goal === 'new' ? 'Which construction is closest?' : 'What is it built from now?'),
    body: constructionStep,
  },
  place: { title: () => 'Where is it, and how exposed?', body: placeStep },
  room: { title: () => 'How is the room used?', body: roomStep },
  weakSpots: { title: () => 'Any weak spots?', body: weakSpotsStep },
  check: { title: () => 'Ready to calculate', body: checkStep },
};
function drawSetup() {
  const draft = state.setup,
    name = SETUP_STEPS[draft.step],
    { title, body } = SETUP_VIEWS[name],
    number = draft.step + 1,
    count = SETUP_STEPS.length,
    marks = SETUP_STEPS.map((_, i) => `<i class="${i <= draft.step ? 'on' : ''}"></i>`);
  $('setup').innerHTML = `${dialogTop(title(draft), button('Cancel', 'setupCancel'))}
  <div class="steps" role="progressbar" aria-label="Step ${number} of ${count}" aria-valuemin="1" aria-valuemax="${count}" aria-valuenow="${number}">${marks.join('')}</div>
  <div class="mid">${body(draft)}</div>
  <div class="bot">
    ${button('Back', 'setupBack', { disabled: draft.step === 0 })}<span class="note">Step ${number} of ${count}</span>
    <button class="pri" style="margin-left:auto" data-action="setupNext"${name === 'construction' && !draft.construction ? ' disabled' : ''}>${name === 'check' ? 'Calculate' : 'Next'}</button>
  </div>`;
}
