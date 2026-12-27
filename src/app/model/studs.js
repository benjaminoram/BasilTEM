// ---------- studs, rafters and joists in the insulation ----------
// Layers marked "Between studs" are crossed by the studs of design.stud: { material, width, spacing, thickness }. The engine
// simulates a section across a stud (engine/studs.js) after the plain area, and its results are added to the others.
const isStudPlace = position => position.kind.startsWith('stud');
const hasStuds = design => !!HX.studZone(layersWithMaterials(design));
const isSteelFrame = design => !!STUD_MATERIALS[design.stud.material].steel;
const FRAME_NAMES = { wall: 'stud', bwall: 'stud', pitch: 'rafter' };
// What the crossing parts are called in this element: stud, rafter or joist
const studName = design => (isSteelFrame(design) ? 'steel stud' : FRAME_NAMES[design.element] || 'joist');

function studInput(design) {
  if (!hasStuds(design)) return null;
  const { material: kind, width, spacing, thickness } = design.stud;
  return {
    m: MATERIALS[STUD_MATERIALS[kind].id],
    width,
    spacing,
    thickness: isSteelFrame(design) ? thickness : 0,
  };
}
// The results of the plain area together with those of the section, and without them
const withStuds = (result, studs) => ({
  ...result,
  studs,
  positions: [...result.positions, ...studs.places],
  timber: studs.timber ? [...result.timber, { ...studs.timber, isStud: true }] : result.timber,
});
const withoutStuds = result => ({
  ...result,
  studs: null,
  positions: result.positions.filter(p => !isStudPlace(p)),
  timber: result.timber.filter(t => !t.isStud),
});
const studSummary = design => {
  const { width, spacing, thickness } = design.stud,
    steel = isSteelFrame(design) ? ` of ${thickness} mm steel` : '';
  return `${STUD_MATERIALS[design.stud.material].name}, ${width} mm wide${steel}, ${spacing} mm apart`;
};
// Name and material id of a timber result, which is a layer or the studs
const timberName = (t, design) =>
  t.isStud ? `timber ${studName(design)}s` : shortName(design.layers[t.layer].id, design);
const timberMaterial = (t, design) =>
  t.isStud ? MATERIALS[STUD_MATERIALS[design.stud.material].id] : material(design.layers[t.layer].id, design);
