// ---------- brackets, wind posts and chimney stacks: form fields and drawings ----------
// fields: settings to show for the type in use. draw: path in a section, where spans are the drawn layer edges, y the
// height, reach the half height and width the line width. Chimney stacks have a drawing of their own, see chimney.js.
const BRIDGE_VIEWS = {
  bracket: {
    fields({ bracket: { type } }) {
      if (type === 'none') return ['bracket.type'];
      return ['bracket.type', 'bracket.density', ...(type === 'own' ? ['bracket.loss'] : [])];
    },
    alwaysOffered: true,
    draw({ zone, spans, y, reach, width }) {
      const [outer] = spans[zone.first],
        [, inner] = spans[zone.last],
        cavity = spans[zone.vented],
        tip = cavity ? outer - (cavity[1] - cavity[0]) * 0.6 : outer;
      return `M${inner - width / 2} ${y - reach}V${y + reach}M${inner} ${y}H${tip}`;
    },
  },
  post: {
    fields({ post: { type } }) {
      const { shape, calculated } = POSTS[type];
      return [
        'post.type',
        ...(shape ? ['post.spacing'] : []),
        ...(calculated ? ['post.steel'] : []),
        ...(type === 'own' ? ['post.loss'] : []),
      ];
    },
    draw({ zone, spans, y, reach, width, design }) {
      const flange = spans[zone.first][0] + width,
        insulationEnd = spans[zone.last][1],
        leafEnd = spans[zone.innerLeaf][1];
      if (POSTS[design.post.type].shape === 'channel')
        return `M${flange} ${y - reach}V${y}H${insulationEnd - width / 2}V${y - reach}`;
      return `M${flange} ${y - reach}V${y}H${insulationEnd + (leafEnd - insulationEnd) * 0.85}`;
    },
  },
  chimney: {
    fields({ element, chimney: { type, wrapThickness } }) {
      if (type === 'none') return ['chimney.type'];
      const inLoft = element === 'loft',
        fields = ['type', 'position', 'masonry', 'flues', 'flueSize', 'wall'];
      if (type === 'outside') fields.push('breastHeight');
      fields.push('gap', ...(inLoft ? ['wrapThickness'] : []), ...(inLoft && wrapThickness > 0 ? ['wrapHeight'] : []));
      return [...fields, 'roofArea'].map(name => 'chimney.' + name);
    },
  },
};
const bridgeFields = (bridge, { design, setting }) =>
  BRIDGE_VIEWS[bridge.id].fields(design).map(path => setting(path)).join(''); // prettier-ignore
// Posts are offered only where they can matter, or when the design already has them. Chimney stacks: on every roof
const isBridgeOffered = (bridge, design) =>
  bridge.fits?.(design) ??
  (BRIDGE_VIEWS[bridge.id].alwaysOffered || hasBridge(bridge, design) || !!crossing(bridge, design));
function drawBridge(bridge, design, place) {
  const zone = BRIDGE_VIEWS[bridge.id].draw && bridge.input(design) && crossing(bridge, design);
  if (!zone) return '';
  const path = BRIDGE_VIEWS[bridge.id].draw({ ...place, zone, design });
  return `<path d="${path}" fill="none" stroke="var(--ink)" stroke-width="${place.width}"/>`;
}
