// ---------- conditions page ----------
function weatherFileField(design) {
  let help = 'Best for final design: hourly data for your exact site.';
  if (isLoadedWeather(design))
    help = `Using ${escapeHtml(state.weatherFile.name)}. ${button('Go back to the preset', 'dropWeatherFile', { link: true })}`;
  else if (design.conditions.useWeatherFile)
    help = 'This analysis used a weather file. Load it again, or the preset location is used.';
  const input = '<input type="file" id="weather-file" accept=".epw,.txt,.csv">';
  return field('weather-file', 'Your own weather file (.epw)', input, help);
}
function exposurePanel(fields) {
  const { design, setting } = fields,
    element = ELEMENT(design),
    vertical = element.tilt > 60;
  if (element.outside) return '';
  const c = path => setting('conditions.' + path);
  return `<section>
    ${heading('Exposure')}
    ${form(
      hasDirection(design) ? c('directions') : '',
      !hasDirection(design) || design.conditions.directions === 'one' ? c('orientation') : '',
      vertical ? '' : c('tilt'),
      c('colour'),
      vertical ? c('exposure') + c('drivingRain') : '',
      c('coating'),
      vertical ? c('rainLeak') : '',
    )}
  </section>`;
}
function groundPanel(fields) {
  const { design, setting } = fields;
  if (!isOnGround(design)) return '';
  if (lacksSoil(design))
    return `<section>${heading('Ground', 'This build-up has no soil in it. The ground is taken as one yearly temperature wave at 99% humidity, right against the outermost layer.')}${addSoilButton()}</section>`;
  const c = path => setting('conditions.ground.' + path);
  return `<section>
    ${heading('Ground', 'The soil is a layer of the build-up, where its type and thickness can be changed. The heat that flows round the edge of the building is calculated in two dimensions.')}
    ${form(c('place'), c('moisture'), c('depth'), c('area'), c('perimeter'))}
  </section>`;
}
const addSoilButton = () => button('Add the soil', 'addSoil');
function conditionsPage() {
  const { design } = state,
    fields = settingFields(design),
    c = path => fields.setting('conditions.' + path),
    { weakSpot } = design.conditions;
  const year = isLoadedWeather(design)
    ? field(
        'designYear',
        SETTINGS['conditions.designYear'].label,
        '<input id="designYear" value="From your weather file" disabled>',
        SETTINGS['conditions.designYear'].help,
      )
    : c('designYear');
  const ownFactor = field(
    'weakSpot-own',
    'Or type your own factor',
    fields.numberInput('conditions.weakSpot', {
      id: 'weakSpot-own',
      value: '',
      placeholder: weakSpot > 0 ? weakSpot : '',
    }),
  );
  return `<div class="wrap">
    <section>${heading('Climate and site')}${form(c('climate'), year, c('altitude'), weatherFileField(design))}</section>
    ${exposurePanel(fields)}
    ${groundPanel(fields)}
    <section>${heading('Room')}${form(c('room'), c('moistureLoads'), c('finish'))}${roomClimateFields(fields)}</section>
    <section>${heading('Weak spots')}${form(c('weakSpot'), ownFactor, c('airtightness'), c('stackHeight'))}</section>
    <section>${heading('Simulation')}${form(c('years'), c('startHumidity'), c('startMonth'))}</section>
  </div>`;
}
