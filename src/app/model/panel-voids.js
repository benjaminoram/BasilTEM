// ---------- the void between a floor and the soil, in the live panel ----------
// The air below a suspended floor is as damp as its ventilation leaves it. With a good flow it is close to the outdoor air. Without,
// it takes up the moisture of the soil. So the user says how it is ventilated, and all but a good flow is simulated with the soil.
//   detail.voidAir   key of VOID_AIRS, or null: not said. Then still air has no ventilation, and any other void is taken as
//                    ventilated, which is no pass until the user confirms it
//   element.void     { at: number of its layer, isClosed: it is still air }, or null
//   part.void        { air: key of VOID_AIRS, isAssumed }, or null
const VOID_AIRS = {
  vented: { name: 'Ventilated', part: 'a ventilated void', airChanges: 3, hint: 'Clear air bricks on opposite sides. The void is taken as almost outdoor air.' },
  poor: { name: 'Poorly', part: 'a poorly ventilated void', airChanges: 0.3, hint: 'Few or blocked air bricks, or on one side only: 0.3 air changes an hour, simulated with the moisture from the soil.' },
  none: { name: 'Not at all', part: 'an unventilated void', airChanges: 0, hint: 'Closed all round. The moisture from the soil stays in the void.' },
}; // prettier-ignore
const isAirLayer = ({ cat, ventilated }) => ventilated || cat === 'Air';
const isSoil = layer => layer.k > 0 && !isAirLayer(layer) && !!moistureMaterial(layer).soil;

// Gives a floor its void, and the soil below that as layers of its own
function readVoid(element) {
  element.void = null;
  if (element.kind !== 'floor' || element.between) return;
  const layers = [...(element.below ?? []), ...element.layers],
    ground = layers.findIndex(isSoil),
    at = ground < 0 ? -1 : layers.findIndex((layer, n) => n > ground && isAirLayer(layer));
  if (at < 0 || at === layers.length - 1) return;
  element.layers = layers.slice(ground);
  element.void = { at: at - ground, isClosed: !layers[at].ventilated };
}
function airOfVoid(element, { voidAir }) {
  if (!element.void) return null;
  const { isClosed } = element.void;
  return { air: voidAir ?? (isClosed ? 'none' : 'vented'), isAssumed: !voidAir && !isClosed };
}
// Whether a design is a floor over a void above the soil: the number of the layer of air, or -1
const voidOfDesign = design =>
  !isOnGround(design) || isBasementWall(design) || !soilLayers(design) ? -1 : design.layers.findIndex(({ id }) => material(id, design).air); // prettier-ignore
