// ---------- drawings of the layers ----------
// Colours of each material group in the light and dark theme, and the hatch pattern
const GROUP_STYLES = {
  Masonry: ['#e2a288', '#80432f', 'diagonal'],
  Stone: ['#cfc6b2', '#5c5545', 'blocks'],
  Concrete: ['#cdd1cf', '#4c5452', 'dots'],
  'Earth and plant': ['#d9c48a', '#6a5a2c', 'dots'],
  Ground: ['#c0a57c', '#5d4b30', 'dots'],
  'Plaster and render': ['#ebe5d6', '#565145'],
  Boards: ['#e4cfa9', '#6d5b38'],
  Timber: ['#dcae74', '#77532a', 'grain'],
  Insulation: ['#f8de84', '#776117', 'zigzag'],
  'Roofing and cladding': ['#9aa3a8', '#465056'],
  'Metal and glass': ['#8fa0a8', '#3f4e55'],
  'Floor finishes': ['#bda9c6', '#574661'],
  Air: ['#ffffff00', '#ffffff00'],
};
// [name, width, height, path, line opacity, line width, more attributes]
const HATCHES = [
  ['diagonal', 9, 9, 'M0 0V9', 0.28, 1.6, 'patternTransform="rotate(45)"'],
  ['dots', 13, 13, 'M3 3h1M9 8h2M5 11h1', 0.45, 1.6],
  ['grain', 7, 60, 'M2 0Q5 15 2 30T2 60M6 0V60', 0.25, 1],
  ['blocks', 34, 22, 'M0 0H34M0 11H34M8 0V11M25 11V22', 0.25, 1.4],
  ['zigzag', 16, 16, 'M0 0L16 8L0 16', 0.32, 1.3],
];
const HATCH_PATTERNS = `<defs>${HATCHES.map(
  ([name, width, height, path, opacity, stroke, more = '']) =>
    `<pattern id="hatch-${name}" width="${width}" height="${height}" patternUnits="userSpaceOnUse" ${more}><path d="${path}" fill="none" stroke="currentColor" stroke-opacity="${opacity}" stroke-width="${stroke}"/></pattern>`,
).join('')}</defs>`;
const groupStyle = m => GROUP_STYLES[m.cat] || GROUP_STYLES.Boards;
const materialColour = m => `light-dark(${groupStyle(m)[0]},${groupStyle(m)[1]})`;

// [from, to] of each layer across a drawing of the given width. Thin layers are widened and very thick ones shortened so
// that every layer can be seen. Membranes have no width.
const DRAWN_THICKNESS = 420; // mm, thicker layers are not drawn any wider
function layerSpans(design, width) {
  const isMembrane = l => material(l.id, design).mem,
    drawn = l => Math.min(l.d, DRAWN_THICKNESS),
    solid = design.layers.filter(l => !isMembrane(l)),
    total = solid.reduce((sum, l) => sum + drawn(l), 0) || 1,
    least = Math.min(15, (width / solid.length) * 0.6),
    free = width - least * solid.length;
  let x = 0;
  return design.layers.map(l => {
    if (isMembrane(l)) return [x, x];
    const from = x;
    x += least + (free * drawn(l)) / total;
    return [from, x];
  });
}
const membraneLine = (x, from, to, dashes) =>
  `<path d="M${x} ${from}V${to}" stroke="var(--ink)" stroke-width="3" stroke-dasharray="${dashes}"/>`;

// Small section for cards. style: CSS of the drawing
function smallSection(design, style = '') {
  const spans = layerSpans(design, 240),
    layers = design.layers.map((l, i) => {
      const m = material(l.id, design),
        [from, to] = spans[i];
      if (m.mem) return membraneLine(from, 0, 44, '7 4');
      return `<rect x="${from}" width="${to - from}" height="44" style="fill:${materialColour(m)}" stroke="var(--mut)" stroke-width=".6"/>`;
    }),
    parts = [
      drawBridge(cladding, design, { spans, y: 22, reach: 9, width: 3 }),
      drawBridge(windPost, design, { spans, y: 30, reach: 14, width: 3 }),
    ];
  return `<svg ${style && `style="${style}"`} viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true">${layers.join('')}${parts.join('')}</svg>`;
}
