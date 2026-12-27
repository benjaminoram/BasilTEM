// ---------- thermal bridges: helping hand brackets and wind posts ----------
// Everything that the pages need to know about each kind of metal part that crosses the insulation. The engine has the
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
  fix: {
    title: 'Use stainless steel brackets',
    why: 'Cuts the heat lost through the cladding brackets. Check the load rating.',
    applies: (design, effect) => effect && ['alu_c', 'alu_l', 'alu_m', 'unk'].includes(design.bracket.type),
    change: design => (design.bracket.type = 'ss'),
  },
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
  fix: {
    title: 'Use thermal wind posts',
    why: 'Slotted, insulated posts cut the heat loss and warm the wall behind them. Check the load tables.',
    applies: (design, effect) => effect?.loss > 0.08,
    change: design => (design.post.type = 'therm'),
  },
};

const BRIDGES = [cladding, windPost];
const hasBridge = (bridge, design) => design[bridge.id].type !== 'none';
const effectOf = (bridge, result) => result.bridges.find(effect => effect.id === bridge.id);
// Where the part crosses the insulation of this design, or null if it does not
const crossing = (bridge, design) => HX.bridgeZone(bridge.kind, layersWithMaterials(design));
const bridgeInputs = design =>
  BRIDGES.flatMap(bridge => {
    const input = bridge.input(design);
    return input ? [{ id: bridge.id, kind: bridge.kind, ...input }] : [];
  });
