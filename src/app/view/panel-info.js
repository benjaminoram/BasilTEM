// ---------- explanations of the figures in the live panel ----------
// A button beside a figure and its text, which the browser opens and closes (popover). The text stands apart from the button, so that it does not
// take the style of the figures
const INFO_SYMBOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/></svg>'; // prettier-ignore
const infoButton = (id, name) =>
  `<button class="info" popovertarget="info-${id}" aria-label="About ${escapeHtml(name)}">${INFO_SYMBOL}</button>`;
const infoText = (id, title, paragraphs) =>
  `<div class="about" id="info-${id}" popover><h4>${title}</h4>${paragraphs.filter(Boolean).map(text => `<p>${text}</p>`).join('')}</div>`; // prettier-ignore

function aboutFigures(result, psiChange) {
  const { psi, climate } = result,
    { status, title, text } = judgeJunction(result),
    month = MONTHS[climate.month];
  return [
    infoText('psi', 'ψ: extra heat loss at the junction', [
      'The heat that is lost here on top of what the plain walls, roofs and floors beside it lose, for each metre of the junction. Lower is better. It can be below zero, because the plain areas are measured inside the room.',
      psi === null
        ? 'It is not known for this drawing. “About this result” on the Heat tab says why.'
        : `${formatNumber(psi, 3)} W/mK means ${formatNumber(psi.toFixed(3) * 20, 1)} W for each metre when the room is 20 °C warmer than outside.`,
      psiChange && `The small ${psiChange} is the change from your edits to the drawing. “Compare from here” on the Heat tab starts it again.`, // prettier-ignore
    ]),
    infoText('factor', 'Temperature factor', [
      'How warm the coldest room surface stays: 0 is as cold as outside, 1 is as warm as the room. Higher is better. It depends on the construction and not on the weather, so it is the figure to compare options with.',
      `${icon(status)} <b>${title}.</b> ${text}`,
      'The mark at the left of the figures is this verdict.',
    ]),
    infoText('coldest', 'Coldest surface', [
      `The temperature of the coldest spot on the room surfaces in ${month}, the coldest month, with ${formatNumber(climate.outside, 1)} °C outside and ${formatNumber(climate.inside, 1)} °C in the room on average. A ring marks the spot in the picture on the Heat tab.`,
      'The colder a surface, the damper the air against it. Mould can start at 80% humidity there, before any water condenses.',
    ]),
  ].join('');
}
const aboutU = (id, kind, U, studs) =>
  infoText(id, `U-value of this ${kind}`, [
    'The heat that passes through each square metre, for each degree between the room and outside. Lower is better.',
    `${formatNumber(U, 2)} W/m²K means ${formatNumber(U.toFixed(2) * 20, 1)} W for each square metre when the room is 20 °C warmer than outside.`,
    `It is for the plain ${kind} with the layers listed here${studs ? `, the ${STUD_NAMES[kind].toLowerCase()} included` : ''}. The extra loss at the junction is in ψ.`,
  ]);

// Below its figure, or above it in the lower half of the palette
const INFO_WIDTH = 300; // px, as in app.css
function placeInfo(pressed) {
  const { left } = pressed.getBoundingClientRect(),
    { top, bottom } = pressed.parentElement.getBoundingClientRect(),
    { style } = $(pressed.getAttribute('popovertarget')),
    isAbove = top + bottom > innerHeight,
    room = isAbove ? top : innerHeight - bottom;
  style.left = clamp(left - INFO_WIDTH / 2, 8, Math.max(8, innerWidth - INFO_WIDTH - 8)) + 'px';
  style.top = isAbove ? 'auto' : bottom + 6 + 'px';
  style.bottom = isAbove ? innerHeight - top + 6 + 'px' : 'auto';
  style.maxHeight = room - 14 + 'px';
}
const closeInfo = () => document.querySelector('.about:popover-open')?.hidePopover();
