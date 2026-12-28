// ---------- roof terraces, dormers and mansards ----------
// Sections with a steep roof slope, or a wall on a terrace, for JUNCTION_SECTIONS in junctions.js. Axes as there.
//
// A slope is drawn upright, with its layers as wide as a level cut through them, and then leans back into place:
//   lean: { cot, foot, full, none, end }
//     cot         level shift for each metre of height, above q = 0, or below it if end is negative
//     foot        p of the room surface of the slope at q = 0
//     full, none  up to p = full everything leans, and from p = none on nothing does
//     end         q at which the slope is cut, square to its layers

const TERRACE_FLOOR = 0.06, // m, a roof with less structure below its insulation gets the depth of its joists as a floor
  CEILING = 0.03, // m at most
  LEAN_FADE = 0.4, // m of flat roof over which the lean of a slope beside it fades
  PLY = solid('Plywood', 0.13, 'Boards');

// The slope as an upright element, and how it leans. length: along the slope
function leaning(slope, degrees) {
  const angle = (degrees * Math.PI) / 180,
    [s, cot] = [Math.sin(angle), 1 / Math.tan(angle)],
    wide = v => v / s,
    pair = v => v && v.map(wide),
    length = Math.max(LEG, 3 * slope.depth) + 2.5 * slope.depth * cot; // room for the square cut at its end
  return {
    ...slope,
    list: slope.list.map(L => ({ ...L, from: wide(L.from), to: wide(L.to) })),
    depth: wide(slope.depth),
    counts: wide(slope.counts),
    lining: wide(slope.lining),
    carrier: pair(slope.carrier),
    gap: pair(slope.gap),
    leg: length * s,
    length,
    sin: s,
    cot,
  };
}
// Where a point of a leaning section lies
function leaningPlace({ cot, foot, full, none, end }) {
  const angle = Math.atan(1 / cot),
    [c, s] = [Math.cos(angle), Math.sin(angle)],
    smooth = v => {
      const t = clamp(v, 0, 1);
      return t * t * (3 - 2 * t);
    };
  return (p, q) => {
    if (q * end <= 0) return [-p, q];
    const share = 1 - smooth((p - full) / (none - full)),
      square = share * smooth((q / end - 0.25) / 0.6) * Math.max(p - foot, -0.1) * c; // along the slope
    return [-p + share * q * cot + square * c, q + square * s];
  };
}

// The flat roof of a dormer runs out from a slope. The rooms are below the flat roof and behind the slope
function dormerRoof(upright, roof, o) {
  const canvas = painter(),
    { paint } = canvas,
    slope = leaning(upright, o.slope),
    end = slope.depth + LEAN_FADE + roof.leg,
    [near, below] = [-0.5, -0.3],
    top = Math.max(slope.leg, 4 * roof.depth);
  paint([slope.depth, end], [0, top], OUTDOORS);
  paint([near, 0], [below, top], INDOORS);
  paint([near, end], [below, 0], INDOORS);
  canvas.wall(slope, [0, top]);
  canvas.level(roof, [slope.carrier[1], end]);
  const header = [BOARD_THICKNESS, BOARD_THICKNESS + o.trimmer];
  if (slope.kind === 'frame') paint(slope.carrier, header, TIMBER);
  // its ceiling goes on below the foot of the slope
  canvas.level(roof, [0, slope.carrier[1]], L => L.to <= Math.min(roof.lining, CEILING) + 1e-9);
  return {
    ...canvas,
    up: 1,
    lean: { cot: slope.cot, foot: 0, full: slope.depth, none: slope.depth + LEAN_FADE, end: top },
    range: { p: [near, end], q: [below, top] },
    view: { p: [near, slope.depth + 0.6], q: [below, roof.depth + 0.5] },
    flanks: [
      { of: 'wall', U: slope.U, length: top / slope.sin, external: top / slope.sin - roof.depth / slope.sin + upright.depth * slope.cot }, // prettier-ignore
      { of: 'other', U: roof.U, length: end, external: end - slope.depth + roof.depth * slope.cot },
    ],
  };
}

// The side wall of a dormer stands on the slope, seen along the slope. The rooms are inside the dormer and behind the
// slope, so this is an inward corner of 90°, and p and q start at the outer faces
function dormerCheek(cheek, roof, o) {
  const canvas = painter(),
    { paint } = canvas,
    [inner, under] = [cheek.depth, roof.depth],
    rafterTop = under - roof.carrier[1],
    lined = inner - cheek.lining;
  paint([-roof.leg, inner + 0.1], [-cheek.leg, under + 0.1], INDOORS);
  paint([-roof.leg, 0], [-cheek.leg, 0], OUTDOORS);
  for (const L of roof.list) {
    const to = L.from >= roof.carrier[1] - 1e-9 ? 0 : lined;
    paint([-roof.leg, to], [under - L.to, under - L.from], L.part);
  }
  for (const L of cheek.list) {
    const to = L.to <= cheek.lining + 1e-9 ? under : rafterTop;
    paint([inner - L.to, inner - L.from], [-cheek.leg, to], L.part);
  }
  if (cheek.kind === 'frame') paint([inner - cheek.carrier[1], lined], [rafterTop - 0.045, rafterTop], TIMBER); // sole plate
  paint([lined - o.trimmer, lined], [rafterTop, under - roof.lining], TIMBER);
  return {
    ...canvas,
    up: -1,
    besideSlope: true,
    range: { p: [-roof.leg, inner + 0.1], q: [-cheek.leg, under + 0.1] },
    view: { p: [-0.5, inner + 0.1], q: [-0.5, under + 0.1] },
    flanks: [
      { of: 'wall', U: cheek.U, length: cheek.leg + under, external: cheek.leg },
      { of: 'other', U: roof.U, length: roof.leg + inner, external: roof.leg },
    ],
  };
}

// The window of a dormer stands on the slope below it
function dormerSill(upright, _, o) {
  const slope = leaning(upright, o.slope),
    section = opening(slope, null, { ...o, setback: o.setback / slope.sin }, 'sill'),
    [flank, ...others] = section.flanks,
    far = section.range.p[1];
  return {
    ...section,
    lean: { cot: slope.cot, foot: 0, full: far, none: 2 * far, end: -slope.leg },
    flanks: [{ ...flank, length: slope.length, external: slope.length - upright.depth * slope.cot }, ...others],
  };
}

// A mansard slope rises behind the parapet of the wall below, with a gutter between them. q is upwards from the floor
// behind the slope. The gutter and the floor below it have no plain area of their own, so all of their loss is in psi
function mansardParapet(wall, upright, o) {
  const canvas = painter(),
    { paint } = canvas,
    { lining, leg } = wall,
    slope = leaning(upright, o.slope),
    wrap = o.parapetInsulation,
    gutter = Math.max(o.gutter, wrap + 0.05),
    outer = lining - gutter, // of the slope at its foot
    foot = outer - slope.depth,
    depth = o.floorDepth,
    height = o.parapetHeight,
    over = o.parapetWrap ? wrap : 0,
    coping = 0.05,
    top = Math.max(slope.leg, height + over + coping + 0.1),
    [near, far, bottom] = [Math.min(foot, 0) - LEG, wall.depth + 0.1, -leg - depth];
  paint([outer, far], [0, top], OUTDOORS);
  paint([wall.depth, far], [bottom, top], OUTDOORS);
  paint([near, foot], [0, top], INDOORS);
  paint([near, 0], [bottom, -depth], INDOORS);
  canvas.wall(wall, [bottom, height], L => L.from >= lining);
  canvas.wall(wall, [bottom, -depth], L => L.from < lining);
  const rests = lining + bearing(wall);
  if (o.floorKind === 'timber') {
    paint([near, rests], [-depth, 0], FLOOR_VOID);
    paint([near, lining], [-0.022, 0], solid('Floor boards', 0.13, 'Boards'));
    paint([near, lining], [-depth, -depth + BOARD_THICKNESS], BOARD);
  } else paint([near, rests], [-depth, 0], o.floorKind === 'block' ? solid('Beam and block floor', 1.13, 'Concrete') : solid('Reinforced concrete slab', 2.3, 'Concrete')); // prettier-ignore
  slope.list.forEach(L => paint([foot + L.from, foot + L.to], [0, top], L.part));
  if (slope.kind === 'frame')
    paint(
      slope.carrier.map(p => foot + p),
      [0, 0.045],
      TIMBER,
    ); // sole plate
  // the gutter, also below tiles and the ventilated gap behind them
  paint([foot + slope.counts, lining], [0, o.gutterInsulation], RIGID);
  paint([foot + slope.counts, lining], [o.gutterInsulation, o.gutterInsulation + 0.018], PLY);
  // the parapet
  paint([lining - wrap, lining], [o.gutterInsulation, height], RIGID);
  if (over) paint([lining - wrap, wall.depth], [height, height + over], RIGID);
  paint([lining - wrap - 0.03, wall.depth + 0.04], [height + over, height + over + coping], solid('Coping', 1.5, 'Concrete')); // prettier-ignore
  canvas.plate(wall, [-depth - 0.045, -depth], 'to');
  canvas.plate(wall, [height - 0.045, height], 'to');
  return {
    ...canvas,
    up: 1,
    lean: { cot: slope.cot, foot, full: outer, none: lining - wrap - 0.03, end: top },
    range: { p: [near, far], q: [bottom, top] },
    view: { p: [foot - 0.45, far], q: [-depth - 0.35, height + over + coping + 0.1] },
    flanks: [
      { of: 'wall', U: wall.U, length: leg + depth, external: leg + depth },
      { of: 'other', U: slope.U, length: top / slope.sin, external: top / slope.sin },
    ],
  };
}

// A wall stands on the edge of a terrace that is the roof of the rooms below. The structure of the roof carries on
// indoors as a floor
function wallOnTerrace(wall, roof, o) {
  const canvas = painter(),
    { paint } = canvas,
    { deck } = roofZones(roof),
    isStructure = deck >= TERRACE_FLOOR,
    level = isStructure ? deck : Math.max(roof.counts, 0.1), // of the floor
    end = wall.depth + roof.leg,
    top = roof.depth + wall.leg,
    stops = o.wallBase === 'inner' && wall.kind !== 'none' ? wall.carrier[1] : wall.depth; // of the wall at the floor
  paint([wall.depth, end], [0, top], OUTDOORS);
  paint([-LEG, end], [-0.3, 0], INDOORS);
  paint([-LEG, 0], [level, top], INDOORS);
  if (isStructure) canvas.level(roof, [-LEG, end], L => L.to <= deck + 1e-9);
  else {
    paint([-LEG, stops], [0, level], FLOOR_VOID);
    paint([-LEG, stops], [level - 0.022, level], solid('Floor boards', 0.13, 'Boards'));
    paint([-LEG, stops], [0, BOARD_THICKNESS], BOARD);
  }
  canvas.level(roof, [stops, end], L => !isStructure || L.from >= deck - 1e-9);
  canvas.wall(wall, [level, top], L => L.to <= stops + 1e-9);
  canvas.wall(wall, [roof.depth, top], L => L.to > stops + 1e-9);
  canvas.plate(wall, [level, level + 0.045], 'from');
  if (o.block && wall.kind === 'mass') paint(wall.carrier, [level, level + 0.215], o.block);
  return {
    ...canvas,
    up: 1,
    range: { p: [-LEG, end], q: [-0.3, top] },
    view: { p: [-0.45, wall.depth + 0.55], q: [-0.2, roof.depth + 0.4] },
    flanks: [
      { of: 'wall', U: wall.U, length: top - level, external: wall.leg },
      { of: 'other', U: roof.U, length: end, external: roof.leg },
    ],
  };
}
