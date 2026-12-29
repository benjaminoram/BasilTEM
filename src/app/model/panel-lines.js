// ---------- membranes drawn as lines, in the live panel ----------
// A line or an open polyline in basilcad whose type names a membrane is one: the full name from the library, as the panel gives
// it, or plain words such as “VCL”. It counts in the plain parts where it runs between two layers, or along a face:
//   element.sheets   { n: { id of the membrane, ids of the lines } }, n: number of the layer on its room side, or how many
//                    there are for the room surface
const LINE_REACH = 15, // mm from a line to the face that it stands for
  LINE_SHARE = 0.5; // of the length of a plain part that a membrane has to cover
// The first that fits counts
const MEMBRANE_PHRASES = [
  [/\b(variable|smart|intello)\b/, 'vcl_smart'],
  [/\b(foil|aluminium)\b.*\b(vcl|vapou?r|membranes?)\b/, 'vcl_foil'],
  [/\b(sarking|bituminous|roofing) felt\b/, 'felt1f'],
  [/\b(breather|wrap|underlay|tyvek)\b/, 'brm'],
  [/\b(dpm|dpc|damp proof)\b/, 'dpm'],
  [/\b(vcl|avcl|polythene|vapou?r (control|barrier|check)( layers?)?)\b/, 'vcl_pe'],
];
function membraneOfWords(name) {
  const text = name.trim().toLowerCase(),
    known = Object.values(MATERIALS).find(m => m.mem && m.name.toLowerCase() === text),
    words = plainWords(name);
  return known?.id ?? MEMBRANE_PHRASES.find(([pattern]) => pattern.test(words))?.[1] ?? null;
}
// Where a line runs along the depth of an element: [{ at: mm from its room surface outwards, share: of its length }]
function runsAlong(points, { across, surface, outwards, along: [from, to] }) {
  const runs = new Map();
  points.slice(1).forEach((b, n) => {
    const a = points[n],
      length = Math.min(to, Math.max(a[1 - across], b[1 - across])) - Math.max(from, Math.min(a[1 - across], b[1 - across])); // prettier-ignore
    if (Math.abs(a[across] - b[across]) >= LEVEL || !(length > 0)) return;
    const at = Math.round((a[across] - surface) * outwards);
    runs.set(at, (runs.get(at) ?? 0) + length / (to - from));
  });
  return [...runs].map(([at, share]) => ({ at, share }));
}
// The membranes of an element, from the lines { id, membrane, points }
function sheetsOfElement({ layers, place }, lines) {
  const found = {};
  // each face: the layer on its room side and its distance from the room surface
  let distance = 0;
  const faces = [{ n: layers.length, at: 0 }];
  for (let n = layers.length - 1; n >= 0; n--) faces.push({ n, at: (distance += layers[n].d) });
  for (const { id, membrane, points } of lines)
    for (const { at, share } of runsAlong(points, place)) {
      const face = faces.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
      if (Math.abs(face.at - at) > LINE_REACH) continue;
      const own = (found[face.n] ??= []),
        same = own.find(sheet => sheet.id === membrane);
      if (same) same.share += share;
      else own.push({ id: membrane, ids: [], share });
      const { ids } = own.find(sheet => sheet.id === membrane);
      if (!ids.includes(id)) ids.push(id);
    }
  return Object.fromEntries(
    Object.entries(found)
      .map(([n, own]) => [n, own.reduce((a, b) => (b.share > a.share ? b : a))])
      .filter(([, { share }]) => share >= LINE_SHARE)
      .map(([n, { id, ids }]) => [n, { id, ids }]),
  );
}
// Lines that stand for a membrane but are in no plain part: [{ typeName, membrane, ids }]
function linesElsewhere(parts) {
  const used = new Set(parts.flatMap(({ sheets = {} }) => Object.values(sheets).flatMap(({ ids }) => ids)));
  return groupBy(panel.lines.filter(({ id }) => !used.has(id)), ({ typeName }) => typeName) // prettier-ignore
    .map(([typeName, list]) => ({ typeName, membrane: list[0].membrane, ids: list.map(({ id }) => id) }));
}
