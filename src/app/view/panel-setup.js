// ---------- Set-up, in the live panel ----------
function panelSetup(parts) {
  const { detail } = panel;
  if (!detail) return `<p>The place, the room and all other conditions of this junction belong to its build-ups. Change them in BasilTEM and send the junction to basilcad again.</p>${aboutMoisture(parts)}`; // prettier-ignore
  const design = detailDesign(detail),
    { setting } = settingFields(design, 'panel-'),
    fieldFor = (key, options) => setting('conditions.' + key, options).replace(`data-setting="conditions.${key}"`, `data-panel="${key}"`); // prettier-ignore
  return `<h3 id="panel-assessed">Drawing is assessed as…</h3><div class="switch" role="group" aria-labelledby="panel-assessed">${button('Section', 'panelPlan', { value: 'section', pressed: !detail.plan })}${button('Plan', 'panelPlan', { value: 'plan', pressed: detail.plan })}</div>
  ${fieldFor('climate', { help: '' })}${fieldFor('room', { help: '' })}
  <h3>For the moisture check</h3>
  ${fieldFor('directions', { help: '' })}${detail.directions === 'one' ? fieldFor('orientation') : ''}
  ${fieldFor('exposure')}${fieldFor('drivingRain')}${fieldFor('airtightness')}
  <details data-kept="conditions"><summary>More conditions</summary>${fieldFor('moistureLoads')}${fieldFor('coating')}</details>
  ${aboutMoisture(parts)}`; // prettier-ignore
}
function aboutMoisture(parts) {
  const own = !!panel.detail,
    weakSpot = parts[0]?.design.conditions.weakSpot;
  return `<details data-kept="moisture"><summary>What the moisture check assumes</summary>
    <p>BasilTEM simulates each plain wall, roof or floor hour by hour for several years. ${own ? '' : 'It uses the build-ups from BasilTEM, with their own conditions. Edits of the drawing change only the temperature factor.'}</p>
    ${weakSpot ? `<p>“Cold corners and junctions” is mould on the coldest surface of this detail, at factor ${formatNumber(weakSpot, 2)}.</p>` : ''}
    <p class="note">Moisture inside the junction itself is not simulated. That needs a specialist two-dimensional study.</p>
  </details>`; // prettier-ignore
}
