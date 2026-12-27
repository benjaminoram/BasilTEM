// ---------- parts of the page ----------
const $ = id => document.getElementById(id);
const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const row = (...cells) => `<div class="row">${cells.join('')}</div>`;
const heading = (title, text = '') => `<div class="head"><h2>${title}</h2>${text && `<p>${text}</p>`}</div>`;

const STATUS_ICONS = {
  ok: ['Pass', '✓'],
  warn: ['Caution', '!'],
  fail: ['Fail', '✕'],
  info: ['Information', 'i'],
};
const icon = status =>
  `<span class="ic ${status}" role="img" aria-label="${STATUS_ICONS[status][0]}">${STATUS_ICONS[status][1]}</span>`;

// Button that runs one of the ACTIONS in the controller
function button(text, action, { value, primary, link, disabled, label, pressed, id } = {}) {
  const className = primary ? 'pri' : link ? 'lnk' : '',
    attributes = [
      id && `id="${id}"`,
      className && `class="${className}"`,
      value != null && `data-value="${escapeHtml(value)}"`,
      label && `aria-label="${escapeHtml(label)}"`,
      pressed != null && `aria-pressed="${pressed}"`,
      disabled && 'disabled',
    ];
  return `<button data-action="${action}" ${attributes.filter(Boolean).join(' ')}>${text}</button>`;
}
// Note in a tinted box
const note = ({ title, text, warning }) => `<div class="why${warning ? ' w' : ''}"><b>${title}</b>${text}</div>`;

// ---------- form fields ----------
const field = (id, label, control, help = '') =>
  `<div class="f"><label for="${id}">${label}</label>${control}${help && `<small>${help}</small>`}</div>`;
const withUnit = (input, unit) => (unit ? `<div class="unit">${input}<span>${unit}</span></div>` : input);
// options: [[value, text], ...]
const optionTags = (options, value) =>
  options
    .map(([v, text]) => {
      const selected = String(v) === String(value ?? '') ? ' selected' : '';
      return `<option value="${escapeHtml(v)}"${selected}>${escapeHtml(text)}</option>`;
    })
    .join('');
const selectBox = (id, attributes, options, value) =>
  `<select id="${id}" ${attributes}>${optionTags(options, value)}</select>`;
