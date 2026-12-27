// ---------- form fields for the settings of a design ----------
// Label, help, limits and choices come from SETTINGS. The controller stores what the user enters, by data-setting.
function settingOptions(path, design, given) {
  const s = SETTINGS[path];
  if (s.choices)
    return Object.entries(s.choices).map(([key, x]) => [key, s.optionLabel?.(x, key) ?? x.name, s.groupOf?.(x)]);
  const options = given || (typeof s.options === 'function' ? s.options(design) : s.options),
    value = getPath(design, path) ?? '';
  if (!options || options.some(([v]) => v === value)) return options;
  return [...options, [value, s.ownLabel(value)]];
}
// Fields for one design. prefix keeps the ids of the guided setup apart from those of the page behind it.
function settingFields(design, prefix = '') {
  const idOf = path => prefix + path.replace(/^conditions\./, '').replace(/\./g, '-');
  const textOf = value => (typeof value === 'function' ? value(design) : value);

  function selectSetting(path, options) {
    const value = getPath(design, path),
      attributes = `data-setting="${path}"`;
    if (!options[0][2]) return selectBox(idOf(path), attributes, options, value);
    const groups = groupBy(options, option => option[2]).map(
      ([group, members]) => `<optgroup label="${escapeHtml(group)}">${optionTags(members, value)}</optgroup>`,
    );
    return `<select id="${idOf(path)}" ${attributes}>${groups.join('')}</select>`;
  }
  function numberInput(path, { id = idOf(path), value = getPath(design, path), placeholder } = {}) {
    const s = SETTINGS[path],
      scale = s.percent ? 100 : 1,
      shown = value === '' || value == null ? '' : +(value * scale).toFixed(6),
      hint = placeholder ?? textOf(s.placeholder);
    return withUnit(
      `<input type="number" inputmode="decimal" id="${id}" data-setting="${path}" value="${shown}" min="${s.min * scale}" max="${s.max * scale}" step="${s.step ? s.step * scale : 'any'}"${hint == null ? '' : ` placeholder="${hint}"`}>`,
      s.unit,
    );
  }
  const textInput = path =>
    `<input id="${idOf(path)}" data-setting="${path}" maxlength="${SETTINGS[path].maxLength}" value="${escapeHtml(getPath(design, path))}" placeholder="${escapeHtml(SETTINGS[path].placeholder)}">`;
  // label, help and options replace those of the setting
  function setting(path, { label, help, options } = {}) {
    const s = SETTINGS[path],
      list = settingOptions(path, design, options),
      input = s.maxLength ? textInput : numberInput,
      control = list ? selectSetting(path, list) : input(path);
    return field(idOf(path), label ?? s.label, control, escapeHtml(help ?? textOf(s.help) ?? ''));
  }
  return { design, idOf, setting, numberInput };
}
const form = (...fields) => `<div class="form">${fields.join('')}</div>`;

// Fields and explanation for the room climate, which depend on the kind of room
function roomClimateFields({ design, setting }) {
  const room = ROOMS[design.conditions.room],
    h = design.conditions.household,
    temperature = options => setting('conditions.roomTemperature', options);
  switch (room.mode) {
    case 'en':
      return note({
        title: 'Room climate from BS EN 15026',
        text: `20 °C when it is below 10 °C outside, rising to 25 °C on days of 20 °C. Humidity rises from ${room.lo}% at −10 °C outside to ${room.lo + 30}% at 20 °C.`,
      });
    case 'const':
      return form(temperature({ label: 'Temperature' }), setting('conditions.roomHumidity'));
    case 'class':
      return form(temperature({ help: `Moisture excess follows humidity class ${room.cls} of BS EN ISO 13788.` }));
  }
  const water = householdMoisture(h), // kg a day
    volume = h.floorArea * AIR_HEIGHT,
    excess = (water * 1000) / 24 / (h.airChanges * volume);
  return `${form(
    ...['people', 'floorArea', 'laundryLoads', 'gasCooking', 'airChanges'].map(key =>
      setting('conditions.household.' + key),
    ),
    temperature(),
  )}<p class="note">About ${formatNumber(water, 1)} litres of water a day into ${formatNumber(volume)} m³ of air, changed ${h.airChanges} times an hour. That is ${formatNumber(excess, 1)} g/m³ above outdoors in winter.</p>`;
}
