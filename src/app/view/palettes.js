// ---------- palettes: panels round the drawing, as in basilcad ----------
// On a phone they are tabs of a dock at the bottom edge, and one at a time slides out.
const symbol = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
// By id: title, short name in the dock of a phone, symbol
const PALETTES = {
  result: ['Result', 'Result', 'M12 3l9.5 17h-19zM12 10v4M12 17v.1'],
  layers: ['Layers', 'Layers', 'M12 3l9 4.5-9 4.5-9-4.500zM3 12l9 4.5 9-4.500M3 16.500L12 21l9-4.5'],
  checks: ['Checks', 'Checks', 'M4 6l2 2 3-4M4 13l2 2 3-4M4 20l2 1 3-4M13 6h7M13 13h7M13 19h7'],
  charts: ['Charts', 'Charts', 'M3 3v18h18M7 15l4-5 3 3 6-7'],
  fixes: [
    'What would help',
    'Improve',
    'M14 6a4.5 4.5 0 0 1 6-1l-3 3 2 2 3-3a4.5 4.5 0 0 1-6 6L8 21l-3-3 8-8a4.5 4.5 0 0 1 1-4z',
  ],
  studs: ['Along the studs', 'Studs', 'M4 4h16v16H4zM9 4v16M15 4v16'],
  chimney: ['Around the chimney stack', 'Chimney', 'M7 21V8h10v13M5 8h14V5H5zM10 5V2M14 5V2'],
};
const isPhone = () => matchMedia('(max-width: 760px)').matches;

function palette(id, body, { title = PALETTES[id][0], tools = '' } = {}) {
  const at = state.palettes.moved[id],
    classes = ['palette', state.palettes.folded[id] && 'folded', at && 'moved', state.palettes.open === id && 'out']
      .filter(Boolean)
      .join(' ');
  return `<div class="${classes}" id="palette-${id}" data-palette="${id}"${at ? ` style="transform:translate(${at.join('px,')}px)"` : ''}>
    <div class="titlebar"><h2><button data-action="foldPalette" data-value="${id}" aria-expanded="${!state.palettes.folded[id]}"><i class="grip"></i><span class="symbol">${symbol(PALETTES[id][2])}</span>${title}<span class="chevron">${symbol('M6 9l6 6 6-6')}</span></button></h2>${tools}</div>
    <div class="palette-body">${body}</div></div>`;
}
// The palettes as tabs along the bottom of a phone, as basilcad parks its palettes at an edge
function dock(ids) {
  return `<div id="dock" role="toolbar" aria-label="Palettes">${ids.map(id => `<button data-action="dockPalette" data-value="${id}" aria-pressed="${state.palettes.open === id}"><span class="symbol">${symbol(PALETTES[id][2])}</span>${PALETTES[id][1]}</button>`).join('')}</div>`;
}
