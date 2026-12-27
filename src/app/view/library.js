// ---------- lists of constructions and materials ----------
// Shared by the library page, the picker dialog and the guided setup.
const plainText = text =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .trim();
// Every word must occur, in any order, with or without a plural s
function hasWords(text, query) {
  const searched = plainText(text);
  return plainText(query)
    .split(' ')
    .every(word => searched.includes(word.length > 3 ? word.replace(/s$/, '') : word));
}
// The full name of a type lists that type only
function matchesQuery(c, query) {
  const wanted = plainText(query),
    group = plainText(c.group);
  if (CONSTRUCTIONS.some(other => plainText(other.group) === wanted)) return group === wanted;
  return hasWords(`${c.name} ${c.group} ${c.note}`, query);
}

const cardGroups = (list, groupOf, card) =>
  groupBy(list, groupOf)
    .map(
      ([group, items]) =>
        `<h3 class="grp">${escapeHtml(group)}</h3><div class="cards">${items.map(card).join('')}</div>`,
    )
    .join('');
const card = ({ action, value, title, text, pressed = false, picture = '' }) =>
  `<button class="card" data-action="${action}" data-value="${value}" aria-pressed="${pressed}">${picture}<b>${escapeHtml(title)}</b><small>${escapeHtml(text)}</small></button>`;
function constructionCards(list, query, action, chosen) {
  const found = list.filter(c => matchesQuery(c, query));
  if (!found.length) return '<p>No match. Try a simpler word such as brick, timber or steel.</p>';
  return cardGroups(
    found,
    c => c.group,
    c =>
      card({
        action,
        value: c.id,
        title: c.name,
        text: c.note,
        pressed: c.id === chosen,
        picture: smallSection(newDesign(c.id)),
      }),
  );
}
// Search box and, for constructions, a list of their types. The list below it has the id `${id}-list`.
function searchFields({ id, label = 'Search', query, placeholder, constructions, style = '' }) {
  const box = `<input id="${id}-search" type="search" data-search="${id}" value="${escapeHtml(query)}" placeholder="${placeholder}">`,
    wrap = content => `<div class="f" style="margin:16px 0;${style}">${content}</div>`,
    search = wrap(`<label for="${id}-search">${label}</label>${box}`);
  if (!constructions) return search;
  const groups = groupBy(constructions, c => c.group).map(([group]) => [group, group]),
    chosen = groups.find(([group]) => plainText(group) === plainText(query)),
    types = selectBox(`${id}-type`, `data-search="${id}"`, [['', 'All types'], ...groups], chosen?.[0]);
  return search + wrap(`<label for="${id}-type">Type of construction</label>${types}`);
}
const listOf = (id, content) => `<div id="${id}-list">${content}</div>`;

// ---------- library page ----------
const tableHead = names =>
  `<thead><tr>${names.map(name => `<th${name.startsWith('#') ? ' class="n"' : ''}>${name.replace('#', '')}</th>`).join('')}</tr></thead>`; // # marks a column of numbers
const numberCells = values => values.map(v => `<td class="n">${v}</td>`).join('');

const MATERIAL_COLUMNS = [
  'Material',
  '#ρ kg/m³',
  '#λ W/mK',
  '#c J/kgK',
  '#μ dry',
  '#μ wet',
  '#w80 kg/m³',
  '#wf kg/m³',
  '#A kg/m²√s',
  'Mould class',
  'Source',
];
const variableSd = sd => sd.map(([humidity, metres]) => `${metres} m at ${humidity * 100}%`).join(', ');
const sdText = m => (typeof m.sd === 'number' ? `${m.sd} m` : variableSd(m.sd));
function materialRow(m) {
  const name = `<td>${escapeHtml(m.name)}</td>`,
    wide = text => `<td colspan="8">${text}</td>`,
    source = `<td>${m.src || 'Yours'}</td>`,
    mouldClass = `<td>${MOULD_CLASSES[m.sens].name}</td>`,
    resistance = mu => (mu >= 1e6 ? '∞' : mu);
  if (m.mem) return `<tr>${name}${wide('sd ' + sdText(m))}${mouldClass}${source}</tr>`;
  if (m.air)
    return `<tr>${name}${wide('Thermal resistance from BS EN ISO 6946 by thickness and heat flow direction')}<td></td><td>I</td></tr>`;
  const numbers = [m.rho, m.k, m.c, resistance(m.mu), resistance(m.muw), m.w80, m.wf, m.A];
  return `<tr>${name}${numberCells(numbers)}${mouldClass}${source}</tr>`;
}
const allMaterials = design => [...Object.values(design.materials), ...Object.values(MATERIALS)];
function materialTable(query) {
  const found = allMaterials(state.design).filter(m => hasWords(`${m.name} ${m.cat}`, query)),
    rows = groupBy(found, m => m.cat).map(
      ([group, items]) =>
        `<tr><td colspan="${MATERIAL_COLUMNS.length}"><b>${escapeHtml(group)}</b></td></tr>${items.map(materialRow).join('')}`,
    );
  return `<p class="note">I: from the tables of BS EN ISO 10456. M: masonry design values in the style of BS EN 1745. P: typical product literature. Moisture storage and water absorption (w80, wf, A) are typical published values. Replace them with tested data for a real project.</p>${button('Add your own material', 'newMaterial')}<div class="scroll"><table>${tableHead(MATERIAL_COLUMNS)}<tbody>${rows.join('')}</tbody></table></div>`;
}

const CLIMATE_COLUMNS = [
  'Place',
  '#Altitude m',
  '#January °C',
  '#July °C',
  '#Mean RH %',
  '#Wind m/s',
  '#Rain mm/yr',
  '#Sun kWh/m²yr',
];
function climateRow(c) {
  const humidity = c.vapourPressure.map((p, m) => Math.min(100, (100 * p) / HX.psatWater(c.temperature[m])));
  return `<tr><td><b>${escapeHtml(c.name)}</b>, ${escapeHtml(c.country)}</td>${numberCells([
    c.altitude,
    formatNumber(c.temperature[0], 1),
    formatNumber(c.temperature[6], 1),
    formatNumber(mean(humidity)),
    formatNumber(mean(c.wind), 1),
    formatNumber(mean(c.rain) * DAYS),
    formatNumber(mean(c.sun) * 8.76), // mean W/m2 to kWh/m2 a year
  ])}</tr>`;
}
function climateTable(query) {
  const rows = CLIMATES.filter(c => hasWords(`${c.name} ${c.country}`, query)).map(climateRow);
  return `<p class="note">Temperature, humidity and wind are 2010 to 2019 averages from each weather station (NOAA Global Surface Summary of the Day). Rain and sun are NASA POWER grid averages, which can differ from a rain gauge in hills and near coasts. Hourly weather is generated from these so that every monthly average is kept.</p><div class="scroll"><table>${tableHead(CLIMATE_COLUMNS)}<tbody>${rows.join('')}</tbody></table></div>`;
}

// Mould growth on a surface that stays at one temperature and humidity for a year
function steadyMouldGrowth({ temperature, humidity, mouldClass }) {
  const mould = { M: 0, dry: 0 },
    daysTo = {};
  for (let hour = 0; hour < 52 * 7 * 24; hour++) {
    HX.mouldStep(mould, temperature, humidity, HX.VTT[mouldClass]);
    for (const index of [GROWTH_STARTS, GROWTH_VISIBLE]) if (mould.M >= index) daysTo[index] ??= hour / 24;
  }
  return {
    daysTo,
    index: mould.M,
    neededHumidity: HX.criticalHumidity(temperature, HX.VTT[mouldClass]),
  };
}
function mouldCalculator() {
  const now = state.mouldCalculator,
    { daysTo, index, neededHumidity } = steadyMouldGrowth(now),
    time = days =>
      days == null ? 'Not within a year' : days < 21 ? `${formatNumber(days)} days` : `${formatNumber(days / 7)} weeks`;
  const slider = (key, label, min, max) =>
    field('mould-' + key, label, `<input type="range" id="mould-${key}" min="${min}" max="${max}" value="${now[key]}" data-mould="${key}">`); // prettier-ignore
  const classes = MOULD_CLASSES.map((c, i) => [i, `${c.name}: ${c.examples}`]);
  const figures = [
    [time(daysTo[GROWTH_STARTS]), 'to first microscopic growth, index 1'],
    [time(daysTo[GROWTH_VISIBLE]), 'to visible growth, index 3'],
    [formatNumber(index, 1), 'index after a year'],
    [formatNumber(neededHumidity) + '%', 'humidity needed for growth at this temperature'],
  ].map(
    ([value, text]) =>
      `<div style="border-color:var(--ink)"><b>${value}</b><span style="color:var(--mut)">${text}</span></div>`,
  );
  return `<p class="note" style="margin:14px 0">Set a steady surface temperature and humidity to see how quickly mould would grow. Humidity means the humidity right at the surface, not in the middle of the room.</p>
  ${form(
    slider('temperature', `Surface temperature: ${now.temperature} °C`, 0, 40),
    slider('humidity', `Surface humidity: ${now.humidity}%`, 60, 100),
    field(
      'mould-class',
      'Surface material',
      selectBox('mould-class', 'data-mould="mouldClass"', classes, now.mouldClass),
    ),
  )}
  <div class="kpi" style="margin-top:24px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">${figures.join('')}</div>`;
}

const LIBRARY_SECTIONS = {
  constructions: {
    title: () => `Constructions (${CONSTRUCTIONS.length})`,
    placeholder: 'brick, slate, helping hand',
    constructions: CONSTRUCTIONS,
    list: query => constructionCards(CONSTRUCTIONS, query, 'useConstruction'),
  },
  materials: {
    title: () => `Materials (${allMaterials(state.design).length})`,
    placeholder: 'wood fibre, brick',
    list: materialTable,
  },
  climates: {
    title: () => `Climates (${CLIMATES.length})`,
    placeholder: 'Oslo, France',
    list: climateTable,
  },
  mould: { title: () => 'Mould calculator', list: mouldCalculator },
};
const libraryList = () => listOf('library', LIBRARY_SECTIONS[state.library.section].list(state.library.query));
function libraryPage() {
  const { section, query } = state.library,
    { placeholder, constructions } = LIBRARY_SECTIONS[section],
    tabs = Object.entries(LIBRARY_SECTIONS).map(([key, { title }]) =>
      button(title(), 'showLibrary', { value: key, pressed: key === section, primary: key === section }),
    );
  return `<div class="wrap"><section>
    ${heading('Library')}${row(...tabs)}
    ${placeholder ? searchFields({ id: 'library', query, placeholder, constructions, style: 'max-width:420px' }) : ''}
    ${libraryList()}
  </section></div>`;
}
