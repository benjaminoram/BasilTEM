// ---------- thermal bridges: helping hand brackets, wind posts and chimney stacks ----------
// Everything that the pages need to know about each kind of part that crosses the insulation. The engine has the
// physics (engine/bridges.js) and view/bridges.js has the form fields and drawings. An effect is what the engine returns:
// { id, loss, added, factor }.
const UNKNOWN_BRACKET_ADDS = 0.3; // W/m2K, BR 443 where no calculation exists

const cladding = {
  id: 'bracket',
  kind: 'point',
  recordKey: 'bracketU',
  input({ bracket: { type, density, loss } }) {
    if (type === 'none') return null;
    const each = { unk: UNKNOWN_BRACKET_ADDS / density, own: loss }[type] ?? BRACKETS[type].loss;
    return { perArea: density, loss: each };
  },
  summary: ({ bracket }) => ['Brackets', `${BRACKETS[bracket.type].name}, ${bracket.density} per m²`],
  ignored: () =>
    'The brackets are ignored because this wall has no continuous insulation for them to pass through. Choose a wall with helping hand brackets to start from one that has.',
  added: (effect, U) =>
    `${formatNumber(U - effect.added, 2)} without the brackets, which add ${formatNumber(effect.added, 2)}.`,
  check(effect, { U, plainFactor }) {
    const coldSpot =
      effect.factor == null
        ? 'The cold spot behind a bracket is not estimated for insulated frames. Ask for a 3D calculation.'
        : `The room surface behind a bracket has an estimated temperature factor of ${formatNumber(effect.factor, 2)}, against ${formatNumber(plainFactor, 2)} elsewhere.`;
    return {
      title: 'Heat lost through the helping hand brackets',
      text: `The U-value is ${formatNumber(U - effect.added, 2)} without brackets and ${formatNumber(U, 2)} with them. ${coldSpot}`,
    };
  },
  reportRow(design, effect) {
    const { type, density } = design.bracket,
      coldSpot =
        effect.factor == null
          ? ''
          : ` Temperature factor behind a bracket ${formatNumber(effect.factor, 2)}, from an axisymmetric estimate`;
    return [
      'Cladding brackets',
      `${BRACKETS[type].name}: ${formatNumber(density, 1)} per m², χ = ${formatNumber(effect.loss, 4)} W/K each. Adds ${formatNumber(effect.added, 3)} W/m²K (BR 443).${coldSpot}`,
    ];
  },
  fixes: [
    {
      title: 'Use stainless steel brackets',
      why: 'Cuts the heat lost through the cladding brackets. Check the load rating.',
      applies: (design, effect) => effect && ['alu_c', 'alu_l', 'alu_m', 'unk'].includes(design.bracket.type),
      change: design => (design.bracket.type = 'ss'),
    },
  ],
};

const windPost = {
  id: 'post',
  kind: 'line',
  recordKey: 'postU',
  input({ post: { type, steel, spacing, loss } }) {
    const { shape, calculated, loss: published } = POSTS[type];
    if (!shape) return null; // no posts, or a type that does not cross the insulation
    return {
      spacing,
      shape,
      conductivity: POST_STEELS[steel].conductivity,
      ...(calculated ? {} : { loss: type === 'own' ? loss : published }),
    };
  },
  summary: ({ post }) => [
    'Wind posts',
    POSTS[post.type].name + (POSTS[post.type].shape ? `, ${post.spacing} m apart` : ''),
  ],
  ignored: design =>
    POSTS[design.post.type].shape
      ? 'The wind posts are ignored. They count only where they cross insulation between two masonry leaves.'
      : '',
  added: effect => `The wind posts add ${formatNumber(effect.added, 2)} (ψ = ${formatNumber(effect.loss, 2)} W/mK).`,
  check: (effect, { U, plainFactor }) => ({
    title: 'Heat lost through the wind posts',
    text: `The U-value is ${formatNumber(U - effect.added, 2)} without posts and ${formatNumber(U, 2)} with them. Each metre of post loses ${formatNumber(effect.loss, 2)} W/K. The room surface behind a post has a temperature factor of ${formatNumber(effect.factor, 2)}, against ${formatNumber(plainFactor, 2)} elsewhere.`,
  }),
  reportRow(design, effect) {
    const { type, steel, spacing } = design.post,
      source = POSTS[type].calculated ? ` from a 2D calculation, ${POST_STEELS[steel].name.toLowerCase()}` : '';
    return [
      'Wind posts',
      `${POSTS[type].name}, ${spacing} m apart: ψ = ${formatNumber(effect.loss, 3)} W/mK${source}. Adds ${formatNumber(effect.added, 3)} W/m²K (BR 443). Temperature factor behind a post ${formatNumber(effect.factor, 2)}`,
    ];
  },
  fixes: [
    {
      title: 'Use thermal wind posts',
      why: 'Slotted, insulated posts cut the heat loss and warm the wall behind them. Check the load tables.',
      applies: (design, effect) => effect?.loss > 0.08,
      change: design => (design.post.type = 'therm'),
    },
  ],
};

const isRoof = design => ELEMENT(design).flow === 'up';
const ceilingName = design => (design.element === 'loft' ? 'ceiling' : 'roof');
const NO_LOSS = 0.005; // W/K, less than this is shown as none
const chimney = {
  id: 'chimney',
  kind: 'stack',
  recordKey: 'chimneyU',
  fits: isRoof,
  input(design) {
    const c = design.chimney,
      { air, flow = 0 } = CHIMNEYS[c.type],
      metres = mm => mm / 1000;
    if (!air || !isRoof(design)) return null;
    return {
      perArea: 1 / c.roofArea,
      air,
      flow,
      flues: c.flues,
      flueSize: metres(c.flueSize),
      wall: metres(c.wall),
      conductivity: MATERIALS[c.masonry].k,
      gap: metres(c.gap),
      wrap: { thickness: design.element === 'loft' ? metres(c.wrapThickness) : 0, height: metres(c.wrapHeight) },
      breastHeight: c.breastHeight,
      onPartyWall: c.position === 'party',
    };
  },
  summary: ({ chimney: c }) => [
    'Chimney stack',
    `${CHIMNEYS[c.type].name}, ${c.flues === 1 ? 'one flue' : `${c.flues} flues`}`,
  ],
  ignored: () => '',
  added: (effect, U, { chimney: c }) =>
    effect.loss < NO_LOSS
      ? 'The chimney stack conducts no more heat than the area it takes up.'
      : `The chimney stack conducts ${formatNumber(effect.loss, 2)} W/K, which adds ${formatNumber(effect.added, 3)} over ${formatNumber(c.roofArea)} m².`,
  check(effect, { U, plainFactor }) {
    const { loss, added, airLoss, factor } = effect,
      conduction =
        loss < NO_LOSS
          ? 'The brickwork conducts no more heat than the area it takes up.'
          : `The brickwork conducts as much heat as ${formatNumber(loss / (U - added), 1)} m² of this ceiling or roof.`,
      air = airLoss
        ? ` Room air rising up the flue carries away about ${formatNumber(airLoss)} W/K more. That is ventilation, so it is not in the U-value.`
        : '';
    return {
      title: 'Heat conducted through the chimney stack',
      value: loss < NO_LOSS ? 'None' : `${formatNumber(loss, 2)} W/K`,
      text: `${conduction}${air} The coldest surface beside it has a temperature factor of ${formatNumber(factor, 2)}, against ${formatNumber(plainFactor, 2)} elsewhere.`,
    };
  },
  reportRow(design, { loss, added, factor, airLoss }) {
    const c = design.chimney,
      facts = [
        `${CHIMNEYS[c.type].name}, ${CHIMNEY_POSITIONS[c.position].name.toLowerCase()}`,
        `${c.flues} × ${c.flueSize} mm flue in ${c.wall} mm ${CHIMNEY_MASONRY[c.masonry].name.toLowerCase()} (λ ${MATERIALS[c.masonry].k} W/mK)`,
        c.type === 'outside' && `${c.breastHeight} m of chimney breast in heated rooms`,
        c.gap > 0 && `${c.gap} mm strip without insulation around it`,
        design.element === 'loft' && c.wrapThickness > 0 && `wrapped in ${c.wrapThickness} mm of insulation for ${c.wrapHeight} mm`, // prettier-ignore
      ];
    return [
      'Chimney stack',
      `${facts.filter(Boolean).join(', ')}. χ = ${formatNumber(loss, 3)} W/K from a three-dimensional steady calculation. Adds ${formatNumber(added, 4)} W/m²K over ${formatNumber(c.roofArea)} m². Temperature factor beside the stack ${formatNumber(factor, 2)}${airLoss ? `. Air leaving by the flue, ${formatNumber(airLoss, 1)} W/K, is not included` : ''}`,
    ];
  },
  fixes: [
    {
      title: 'Fit insulation tightly around the chimney stack',
      why: 'Closes the bare strip beside the brickwork. Use non-combustible insulation if the flue is in use.',
      applies: (design, effect) => effect && design.chimney.gap > 0,
      change: design => (design.chimney.gap = 0),
    },
    {
      title: 'Insulate the chimney stack in the loft',
      why: '100 mm of mineral wool, 600 mm up the stack, warms the brickwork at the ceiling. Repair any damp first.',
      applies: (design, effect) =>
        effect && design.element === 'loft' && design.chimney.type !== 'outside' && design.chimney.wrapThickness < 50,
      change: design => Object.assign(design.chimney, { wrapThickness: 100, wrapHeight: 600 }),
    },
    {
      title: 'Vent the flue to the room, not to outdoors',
      why: 'Close the outdoor air brick, cap the pot with a vented cowl and fit a small vent in the chimney breast.',
      applies: (design, effect) => effect && design.chimney.type === 'outside',
      change: design => (design.chimney.type = 'vented'),
    },
  ],
};

const BRIDGES = [cladding, windPost, chimney];
// fits: elements that can have it, all if left out
const hasBridge = (bridge, design) => design[bridge.id].type !== 'none' && (bridge.fits?.(design) ?? true);
const effectOf = (bridge, result) => result.bridges.find(effect => effect.id === bridge.id);
// Where the part crosses the insulation of this design, or null if it does not
const crossing = (bridge, design) => HX.bridgeZone(bridge.kind, layersWithMaterials(design));
const bridgeInputs = design =>
  BRIDGES.flatMap(bridge => {
    const input = bridge.input(design);
    return input ? [{ id: bridge.id, kind: bridge.kind, ...input }] : [];
  });
