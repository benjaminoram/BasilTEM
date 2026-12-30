// ---------- junctions between building elements ----------
// Heat flow through a section where a wall meets a window, floor, roof or another wall. The loss psi in W/mK is what the
// section loses beyond its plain elements (ISO 10211, with the UK conventions of BR 497), and the temperature factor is
// that of its coldest room surface.
//
// Every section is drawn on two axes that start at the room corner, in m:
//   p   outwards through the wall, 0 at its room surface
//   q   outwards through the roof or floor, 0 at its room surface, or towards the opening of a window
// So the room is where both are negative. Later rectangles cover earlier ones.
//
// input: { kind, wall, other, options, highIndoor, drawing }. wall and other come from engineInput() in the page code. options are
// in metres and W/mK, see junctionInput() there. drawing: shapes that replace the detail, see drawn.js, or null. highIndoor: room climate with a high moisture load, or null.

const LEG = 1, // m of each element beyond the junction, or three times its thickness if that is more
  FLOOR_HALF_WIDTH = 4, // m, half of a floor 8 m wide
  GROUND_REACH = 20, // m of soil beyond the wall and below the floor, 2.5 floor widths
  FOOTING = 0.8, // m, foundation wall below the floor surface
  LEAST_MASS = 60, // mm, a thinner layer carries nothing
  OPENING_VIEW = 0.05; // m of the opening beyond the frame

const solid = (name, k, cat) => ({ name, k, cat }),
  SOIL = solid('Soil', 1.5, 'Ground'),
  TIMBER = solid('Timber', 0.13, 'Timber'),
  STEEL = solid('Steel', 50, 'Metal and glass'),
  CONCRETE = solid('Concrete', 2, 'Concrete'),
  STONE = solid('Stone or concrete sill', 1.7, 'Stone'),
  FILL = solid('Lean concrete fill', 1.65, 'Concrete'),
  KERB = solid('Dense block', 1.13, 'Masonry'),
  BOARD = solid('Plasterboard', 0.21, 'Boards'),
  RIGID = solid('Rigid insulation', 0.022, 'Insulation'),
  STRIP = solid('Edge insulation', 0.022, 'Insulation'),
  CLOSER = solid('Insulated cavity closer', 0.035, 'Insulation'),
  THERMAL_BREAK = solid('Thermal break', 0.12, 'Insulation'),
  FLOOR_VOID = solid('Air between joists', 1.25, 'Air');
const INDOORS = { air: 1 },
  OUTDOORS = { air: 0, R: 0.04 };

const isMass = L => L.d >= LEAST_MASS && !L.m.ins && !L.m.air && !!(L.m.min || L.m.wood) && L.m.cat !== 'Ground';

// An element as the sections use it: layers from the room outwards with their depths, the U-value of the plain area with
// its studs, and what carries it.
//   lining   depth of the layers on the room side of what carries it. carrier: [from, to]. kind: mass, frame or none
//   gap      [from, to] between the carrier and an outer masonry leaf, or null
function elementOf(drawn) {
  const design = { ...drawn, layers: drawn.layers.slice(Math.min(groundLayers(drawn), drawn.layers.length - 1)) }, // the section has soil of its own
    { layers, vented } = resolveAirLayers(design),
    wall = steady(design),
    U = wall.unbridgedU,
    counted = layers.slice(vented + 1).filter(L => !L.m.mem),
    resistance = L => L.d / 1000 / L.m.k,
    bridged = counted.filter(L => L.bridged),
    othersR = wall.Rse + wall.Rsi + sum(counted.filter(L => !L.bridged).map(resistance)),
    bridgedK = sum(bridged.map(L => L.d / 1000)) / Math.max(1 / U - othersR, 0.05), // so that the plain area has this U-value
    kept = design.loft ? counted : layers.filter(L => !L.m.mem),
    list = [];
  let depth = 0;
  for (const L of [...kept].reverse()) {
    const cold = !counted.includes(L),
      from = depth,
      { name, cat } = L.m,
      material = solid(name, L.bridged ? bridgedK : L.m.k, cat);
    depth += L.d / 1000;
    list.push({
      from,
      to: depth,
      material,
      part: cold
        ? { air: 0, R: wall.Rse, name: L.m.air ? 'Ventilated air' : name + ', beyond the ventilated air', cat }
        : material,
      cold,
      mass: isMass(L),
      insulating: !!L.m.ins,
      bridged: !!L.bridged,
      R: resistance(L),
    });
  }
  const warm = list.filter(L => !L.cold),
    insulation = warm.filter(L => L.insulating),
    main = insulation.length ? insulation.reduce((a, b) => (b.R > a.R ? b : a)) : null,
    mass = warm.find(L => L.mass),
    frame = warm.find(L => L.bridged),
    carrier = mass || frame || main || warm.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)),
    outer = mass || frame ? list.find(L => L.mass && L.from >= carrier.to) : null;
  return {
    list,
    main,
    U,
    Rse: wall.Rse,
    depth,
    counts: warm.at(-1).to,
    lining: carrier.from,
    carrier: [carrier.from, carrier.to],
    carrierPart: carrier.material,
    kind: mass ? 'mass' : frame ? 'frame' : 'none',
    gap: outer && outer.from > carrier.to ? [carrier.to, outer.from] : null,
    outer,
    steelThickness: (design.studs?.thickness || 0) / 1000,
    leg: Math.max(LEG, 3 * depth),
  };
}
// How far a slab reaches into the wall that carries it
const bearing = ({ carrier: [from, to], kind }) => (kind !== 'mass' ? 0 : to - from <= 0.15 ? to - from : 0.1);

// U-value of a floor on the ground with the soil below it, ISO 13370. R: of the floor itself
function groundFloorU(R, wallThickness) {
  const width = 2 * FLOOR_HALF_WIDTH,
    thickness = wallThickness + SOIL.k * (RSI.down + R + 0.04);
  return thickness < width
    ? ((2 * SOIL.k) / (Math.PI * width + thickness)) * Math.log((Math.PI * width) / thickness + 1)
    : SOIL.k / (0.457 * width + thickness);
}

function painter() {
  const rects = [];
  const paint = (p, q, part) => {
    if (p[1] - p[0] > 1e-6 && q[1] - q[0] > 1e-6) rects.push({ p, q, part });
  };
  return {
    rects,
    paint,
    // the layers of a wall, for a range of q
    wall: (element, q, keep = () => true) => element.list.forEach(L => keep(L) && paint([L.from, L.to], q, L.part)),
    // the layers of a roof or floor, for a range of p
    level: (element, p, keep = () => true) => element.list.forEach(L => keep(L) && paint(p, [L.from, L.to], L.part)),
    // timber plate or steel track in the stud layer. web: the side of a track that lies flat against the floor or opening
    plate({ carrier, kind, steelThickness: t }, [from, to], web) {
      if (kind !== 'frame') return;
      if (!t) return paint(carrier, [from, to], TIMBER);
      paint([carrier[0], carrier[0] + t], [from, to], STEEL);
      paint([carrier[1] - t, carrier[1]], [from, to], STEEL);
      paint(carrier, web === 'from' ? [from, from + t] : [to - t, to], STEEL);
    },
  };
}

// ---------- windows and doors ----------
function framePosition(wall, { setback, frameDepth }) {
  const outer = clamp(wall.depth - setback, frameDepth, wall.depth);
  return [outer - frameDepth, outer];
}
const frameWidth = o => Math.max(0.1, o.lining + BOARD_THICKNESS + 0.03),
  BOARD_THICKNESS = 0.0125;
function framePart(o) {
  return o.frameU
    ? { ...solid('Window or door frame', o.frameDepth / (1 / o.frameU - 0.17), 'Frame'), frame: true }
    : { name: 'Window or door frame, left out of the calculation', cat: 'Frame', frame: true };
}
const GLASS = { name: 'Glass', cat: 'Pane' };
// Closes the cavity, or the stud frame, along an opening. deep: thickness of the closer
function closeOpening({ paint, plate }, wall, closer, depth = 0.1) {
  plate(wall, [-0.045, 0], 'to');
  if (!wall.steelThickness) plate(wall, [-0.09, 0], 'to');
  if (!wall.gap || closer === 'none') return;
  paint(wall.gap, [-depth, 0], { insulated: CLOSER, block: wall.kind === 'mass' ? wall.carrierPart : KERB, timber: TIMBER }[closer]); // prettier-ignore
}
const LINTELS = {
  separate({ paint }, { carrier: [from, to] }) {
    paint([from, to - from <= 0.15 ? to : from + 0.1], [-0.215, 0], CONCRETE);
  },
  through: ({ paint }, wall) => paint([wall.lining, wall.outer?.to ?? wall.carrier[1]], [-0.215, 0], CONCRETE),
  steel({ paint }, wall, plate = 0.003) {
    const end = wall.outer ? (wall.outer.from + wall.outer.to) / 2 : wall.carrier[1];
    paint([wall.carrier[0], end], [-plate, 0], STEEL);
    paint([wall.carrier[1] - (wall.outer ? 0 : plate), wall.carrier[1] + (wall.outer ? plate : 0)], [-0.2, 0], STEEL);
  },
  split({ paint }, wall) {
    LINTELS.steel({ paint }, { ...wall, outer: null });
  },
};
function opening(wall, _, o, kind) {
  const canvas = painter(),
    { paint } = canvas,
    frame = framePosition(wall, o),
    width = frameWidth(o),
    middle = (frame[0] + frame[1]) / 2,
    end = width + OPENING_VIEW,
    { leg } = wall,
    far = wall.depth + 0.1,
    part = framePart(o);
  paint([middle, far], [-leg, end], OUTDOORS);
  paint([-0.1, middle], [-leg, end], INDOORS);
  paint([-0.1, 0], [-leg, 0], INDOORS);
  paint([wall.depth, far], [-leg, 0], OUTDOORS);
  canvas.wall(wall, [-leg, 0]);
  closeOpening(canvas, wall, o.closer);
  if (kind === 'head') {
    if (wall.kind === 'mass') LINTELS[o.lintel](canvas, wall);
    else canvas.plate({ ...wall, steelThickness: 0 }, [-0.2, 0]);
  }
  // render, insulation or brick in front of the frame
  for (const L of wall.list) paint([Math.max(L.from, frame[1]), L.to], [0, o.overlap], L.part);
  if (kind === 'sill' && o.sill === 'stone') paint([frame[0], wall.depth + 0.04], [-0.075, 0], STONE);
  // lining of the reveal
  paint([0, frame[0]], [0, o.lining], RIGID);
  const finish = kind === 'sill' ? TIMBER : BOARD;
  paint([kind === 'sill' ? -0.03 : 0, frame[0]], [o.lining, o.lining + BOARD_THICKNESS * (finish === TIMBER ? 1.8 : 1)], finish); // prettier-ignore
  paint(frame, [0, width], part);
  paint([-0.1, far], [width, end], { name: '', cat: 'Air' });
  paint([middle - 0.012, middle + 0.012], [width, end], GLASS);
  return {
    ...canvas,
    up: { head: -1, sill: 1 }[kind] ?? 0,
    range: { p: [-0.1, far], q: [-leg, end] },
    view: { p: [-0.1, far], q: [-0.45, end] },
    flanks: [
      { of: 'wall', U: wall.U, length: leg, external: leg },
      ...(o.frameU ? [{ of: 'frame', U: o.frameU, length: width, external: width }] : []),
    ],
  };
}

// ---------- walls and floors ----------
// Ground floor, or floor above a void, at the foot of a wall. door: a door stands there instead of the wall
function footOfWall(wall, floor, o, door) {
  const canvas = painter(),
    { paint } = canvas,
    onSoil = floor.Rse === 0,
    { lining, carrier, gap } = wall,
    { leg } = wall,
    under = floor.depth,
    half = onSoil ? FLOOR_HALF_WIDTH : Math.max(LEG, 3 * under),
    footing = onSoil ? Math.max(FOOTING, under + 0.3) : under + LEG,
    bottom = onSoil ? GROUND_REACH : footing,
    far = onSoil ? wall.depth + GROUND_REACH : wall.depth + 0.1,
    frame = framePosition(wall, o),
    width = frameWidth({ lining: 0 }),
    top = door ? -width : -leg,
    split = door ? (frame[0] + frame[1]) / 2 : wall.depth,
    insulationFrom = floor.main ? floor.main.from : 0, // depth at which the floor insulation starts
    earth = o.groundLevel;
  paint([split, far], [top, bottom], OUTDOORS);
  paint([-half, split], [top, 0], INDOORS);
  if (onSoil) {
    paint([wall.depth, far], [earth, bottom], SOIL);
    paint([-half, far], [footing, bottom], SOIL);
    paint([-half, lining], [0, bottom], SOIL);
  } else paint([-half, lining], [0, bottom], { air: 0, R: floor.Rse });
  if (!door) canvas.wall(wall, [top, 0]);

  // foundation wall
  const kerbTo = wall.kind === 'mass' ? carrier[1] : Math.max(carrier[1], wall.counts);
  for (const L of wall.list) {
    if (L.to <= kerbTo) continue;
    const isOuterLeaf = L === wall.outer,
      inGap = gap && L.from >= gap[0] && L.to <= gap[1] + 1e-9;
    if (isOuterLeaf) {
      paint([L.from, L.to], [0, earth], L.part);
      paint([L.from, L.to], [onSoil || !L.cold ? earth : 0, footing], L.material);
    } else if (inGap) {
      paint([L.from, L.to], [0, footing], FILL);
      paint([L.from, L.to], [0, L.cold ? Math.min(earth, o.below) : o.below], L.part);
    } else {
      if (onSoil) paint([L.from, L.to], [earth, footing], SOIL); // up to the wall, where the layer has ended
      paint([L.from, L.to], [0, L.cold ? Math.min(earth, 0.1) : o.below], L.part);
    }
  }
  paint([lining, kerbTo], [0, footing], wall.kind === 'mass' ? wall.carrierPart : KERB);
  if (!door) canvas.plate(wall, [-0.045, 0], 'to');

  canvas.level(floor, [-half, lining]);
  if (!onSoil) canvas.level(floor, [lining - 0.01, lining + bearing(wall)], L => L.mass);
  let edge = lining;
  if (door) {
    edge = Math.max(lining, split); // the door frame covers the joint
    canvas.level(floor, [lining, edge], L => L.to <= Math.max(insulationFrom, 0.066) + 1e-9);
    paint([edge, wall.depth], [0, 0.05], solid('Concrete threshold', 1.3, 'Concrete'));
  }
  if (floor.main) paint([edge - o.strip, edge], [0, insulationFrom], STRIP);
  if (o.block && wall.kind === 'mass') {
    const middle = floor.main ? (floor.main.from + floor.main.to) / 2 : 0.1,
      from = Math.max(door ? 0.05 : -0.215, middle - 0.1075);
    paint(carrier, [from, from + 0.215], o.block);
  }
  if (door) {
    paint(frame, [top, 0], framePart(o));
  }
  const floorU = onSoil ? groundFloorU(sum(floor.list.filter(L => L.material.cat !== 'Ground').map(L => L.R)), wall.depth) : floor.U; // prettier-ignore
  return {
    ...canvas,
    up: -1,
    range: { p: [-half, far], q: [top, bottom] },
    view: { p: [-0.6, wall.depth + 0.4], q: [door ? top : -0.45, Math.max(under + 0.25, 0.6)] },
    flanks: [
      ...(door ? [] : [{ of: 'wall', U: wall.U, length: leg, external: leg + under }]),
      { of: 'other', U: floorU, length: half, external: half + wall.depth, withSoil: onSoil },
      ...(door && o.frameU ? [{ of: 'frame', U: o.frameU, length: width, external: width }] : []),
    ],
  };
}

// Floor between two heated storeys. q is upwards, from the middle of the floor
function floorBetween(wall, _, o) {
  const canvas = painter(),
    { paint } = canvas,
    { leg, lining, carrier } = wall,
    half = o.floorDepth / 2,
    end = leg + half,
    depth = [-half, half],
    projects = o.floorEdge.startsWith('balcony'),
    far = wall.depth + (projects ? 1 : 0.1),
    isTimber = o.floorKind === 'timber';
  paint([wall.depth, far], [-end, end], OUTDOORS);
  paint([-LEG, 0], [-end, end], INDOORS);
  canvas.wall(wall, [-end, end]);
  canvas.plate(wall, [half, half + 0.045], 'from');
  canvas.plate(wall, [-half - 0.045, -half], 'to');
  if (wall.kind === 'frame') paint([carrier[1] - 0.045, carrier[1]], depth, wall.steelThickness ? wall.carrierPart : TIMBER); // prettier-ignore
  if (isTimber) {
    paint([-LEG, lining + bearing(wall)], depth, FLOOR_VOID);
    paint([-LEG, lining], [half - 0.022, half], solid('Floor boards', 0.13, 'Boards'));
    paint([-LEG, lining], [-half, -half + BOARD_THICKNESS], BOARD);
  } else {
    const slab = o.floorKind === 'block' ? solid('Beam and block floor', 1.13, 'Concrete') : solid('Reinforced concrete slab', 2.3, 'Concrete'); // prettier-ignore
    if (o.floorEdge === 'inside') paint([-LEG, lining + bearing(wall)], depth, slab);
    else paint([-LEG, projects ? far : wall.depth], depth, slab);
    if (o.floorEdge === 'balcony_break') {
      const at = wall.main && wall.main.from >= lining ? wall.main.from : carrier[1] - 0.08;
      paint([at, at + 0.08], depth, THERMAL_BREAK);
    }
  }
  return {
    ...canvas,
    up: 1,
    range: { p: [-LEG, far], q: [-end, end] },
    view: { p: [-0.5, wall.depth + (projects ? 0.6 : 0.1)], q: [-half - 0.35, half + 0.35] },
    flanks: [{ of: 'wall', U: wall.U, length: 2 * end, external: 2 * end }],
  };
}

// ---------- roof edges ----------
// Depth of the roof layers below its insulation or structure, and of a structural deck above them
function roofZones(roof) {
  const carrying = roof.list.findIndex(L => L.mass || L.insulating || L.cold),
    from = roof.list[Math.max(carrying, 0)].from,
    deck = roof.list[carrying]?.mass ? roof.list[carrying].to : from;
  return { from, deck };
}
// Eaves or verge without a parapet. The roof runs over the wall, or the wall runs up to the top of the roof insulation
function roofEdge(wall, roof, o, pitch) {
  const canvas = painter(),
    { paint } = canvas,
    { lining } = wall,
    { from, deck } = roofZones(roof),
    theta = (pitch * Math.PI) / 180,
    leg = roof.leg + roof.depth * Math.tan(theta),
    legRoof = leg * Math.cos(theta),
    [far, top] = [wall.depth + 0.1, roof.depth + 0.1],
    isOver = o.reach === 'over';
  paint([-legRoof, far], [-wall.leg, top], OUTDOORS);
  paint([-legRoof, 0], [-wall.leg, 0], INDOORS);
  canvas.wall(wall, [-wall.leg, isOver ? deck : roof.counts], L => L.from >= lining);
  canvas.wall(wall, [-wall.leg, 0], L => L.from < lining);
  canvas.level(roof, [-legRoof, lining]);
  if (isOver) {
    canvas.level(roof, [lining - 0.01, wall.depth], L => L.from >= deck - 1e-9);
    if (roof.counts > deck) paint([wall.depth - 0.025, wall.depth], [deck, roof.counts], TIMBER);
  }
  canvas.level(roof, [lining - 0.01, lining + bearing(wall)], L => L.mass);
  canvas.plate(wall, isOver ? [from - 0.09, from] : [roof.counts - 0.045, roof.counts], 'to');
  return {
    ...canvas,
    up: 1,
    theta,
    range: { p: [-legRoof, far], q: [-wall.leg, top] },
    view: { p: [-0.6 * Math.cos(theta), far], q: [-0.5, top] },
    flanks: [
      { of: 'wall', U: wall.U, length: wall.leg },
      { of: 'other', U: roof.U, length: leg },
    ],
    outerCorner: [wall.depth, roof.depth],
  };
}
// Eaves below a cold loft. The roof slope squeezes the ceiling insulation over the wall
function loftEaves(wall, roof, o, pitch) {
  const canvas = painter(),
    { paint } = canvas,
    { lining, carrier } = wall,
    { from } = roofZones(roof),
    full = roof.depth - from,
    edge = wall.gap ? wall.gap[1] : wall.counts, // where the insulation ends
    slope = Math.tan((Math.max(pitch, 5) * Math.PI) / 180),
    heel = Math.min(o.heel, full),
    height = p => clamp(heel + (carrier[1] - p) * slope, 0.004, full), // of the insulation
    leg = Math.max(roof.leg, (full - heel) / slope + 0.5),
    [far, top] = [wall.depth + 0.1, roof.depth + 0.15];
  const loft = { air: 0, R: roof.Rse };
  paint([-leg, far], [-wall.leg, top], OUTDOORS);
  paint([-leg, wall.depth], [0, top], loft);
  paint([-leg, 0], [-wall.leg, 0], INDOORS);
  canvas.wall(wall, [-wall.leg, from], L => L.from >= lining);
  canvas.wall(wall, [-wall.leg, 0], L => L.from < lining);
  canvas.level(roof, [-leg, lining]);
  if (o.heel > 0) canvas.level(roof, [lining - 0.01, edge], L => L.from >= from - 1e-9);
  if (wall.kind === 'mass') paint([carrier[0], carrier[0] + Math.min(0.1, carrier[1] - carrier[0])], [from - 0.05, from], TIMBER); // prettier-ignore
  canvas.plate(wall, [from - 0.09, from], 'to');
  const kink = carrier[1] - (full - heel) / slope; // where the insulation has its full depth
  return {
    ...canvas,
    up: 1,
    lines: { p: [kink, carrier[1] + heel / slope].filter(p => p > -leg && p < far), q: [] },
    squeeze: (p, q) => (q <= from ? q : q >= roof.depth ? from + height(p) + q - roof.depth : from + ((q - from) / full) * height(p)), // prettier-ignore
    range: { p: [-leg, far], q: [-wall.leg, top] },
    view: { p: [Math.max(-leg, Math.min(-0.5, kink - 0.1)), far], q: [-0.45, top] },
    flanks: [
      { of: 'wall', U: wall.U, length: wall.leg },
      { of: 'other', U: roof.U, length: leg },
    ],
    outerCorner: [wall.depth, roof.depth],
  };
}
// The wall rises past the roof or ceiling, as a parapet or as the gable of a cold loft
function wallPastRoof(wall, roof, o, isParapet) {
  const canvas = painter(),
    { paint } = canvas,
    { lining, carrier } = wall,
    { from, deck } = roofZones(roof),
    rise = isParapet ? o.parapetHeight : LEG,
    top = roof.depth + rise,
    coping = isParapet ? 0.05 : 0,
    wrap = isParapet ? o.parapetInsulation : 0,
    [far, end] = [wall.depth + 0.1, top + coping + (isParapet && o.parapetWrap ? wrap : 0) + (isParapet ? 0.1 : 0)],
    leg = Math.max(roof.leg, 0.5);
  paint([-leg, far], [-wall.leg, end], OUTDOORS);
  if (!isParapet) paint([-leg, lining], [0, end], { air: 0, R: roof.Rse });
  paint([-leg, 0], [-wall.leg, 0], INDOORS);
  canvas.wall(wall, [-wall.leg, top], L => L.from >= lining);
  canvas.wall(wall, [-wall.leg, 0], L => L.from < lining);
  canvas.level(roof, [-leg, lining]);
  canvas.level(roof, [lining - 0.01, lining + bearing(wall)], L => L.mass);
  if (o.block && wall.kind === 'mass') paint(carrier, [deck, deck + 0.15], o.block);
  if (isParapet) {
    paint([lining - wrap, lining], [deck, top], RIGID);
    if (o.parapetWrap) paint([lining - wrap, wall.depth], [top, top + wrap], RIGID);
    const over = o.parapetWrap ? wrap : 0;
    paint([lining - wrap - 0.03, wall.depth + 0.04], [top + over, top + over + coping], solid('Coping', 1.5, 'Concrete')); // prettier-ignore
  }
  canvas.plate(wall, [from - 0.09, from], 'to');
  if (isParapet) canvas.plate(wall, [top - 0.045, top], 'to');
  return {
    ...canvas,
    up: 1,
    range: { p: [-leg, far], q: [-wall.leg, end] },
    view: { p: [-0.6, far], q: [-0.4, isParapet ? end : roof.depth + 0.35] },
    flanks: [
      { of: 'wall', U: wall.U, length: wall.leg },
      { of: 'other', U: roof.U, length: leg },
    ],
    outerCorner: [wall.depth, roof.depth],
  };
}
// A lower roof against the outer face of a taller wall. Below the roof the wall stands between two heated rooms
function lowerRoof(wall, roof, o) {
  const canvas = painter(),
    { paint } = canvas,
    { leg, carrier } = wall,
    end = wall.depth + roof.leg,
    upper = roof.depth + leg,
    stops = o.wallBelow === 'inner' && wall.kind !== 'none' ? carrier[1] : wall.depth;
  paint([-0.1, end], [-leg, upper], OUTDOORS);
  paint([-0.1, 0], [-leg, upper], INDOORS);
  paint([wall.depth, end], [-leg, 0], INDOORS);
  // indoors the outer layers are warm, whether or not they stand behind a ventilated gap
  wall.list.forEach(L => {
    paint([L.from, L.to], [-leg, roof.depth], L.material);
    paint([L.from, L.to], [L.cold ? roof.counts : 0, upper], L.part);
  });
  if (stops < wall.depth) paint([stops, wall.depth], [-leg, 0], INDOORS);
  canvas.level(roof, [wall.depth, end]);
  return {
    ...canvas,
    up: 1,
    range: { p: [-0.1, end], q: [-leg, upper] },
    view: { p: [-0.1, wall.depth + 0.6], q: [-0.4, roof.depth + 0.45] },
    flanks: [
      { of: 'wall', U: wall.U, length: upper, external: leg },
      { of: 'other', U: roof.U, length: roof.leg, external: roof.leg },
    ],
  };
}

// ---------- changes in wall direction ----------
// inward: the corner points into the room, and p and q start at the outer faces instead
function wallCorner(wall, _, o, inward) {
  const canvas = painter(),
    { depth } = wall,
    theta = ((o.angle - 90) * Math.PI) / 180,
    leg = wall.leg + depth * (Math.abs(Math.tan(theta)) + (inward ? 1 : 0)), // room to bring slanted layers back to square
    end = leg * Math.cos(theta),
    far = depth + 0.1,
    list = inward ? wall.list.map(L => ({ ...L, from: depth - L.to, to: depth - L.from })).reverse() : wall.list,
    square = (to, part) => canvas.paint([-end, to], [-end, to], part);
  square(far, inward ? INDOORS : OUTDOORS);
  for (const L of [...list].reverse()) square(L.to, L.part);
  square(0, inward ? OUTDOORS : INDOORS);
  const extra = depth / Math.tan((o.angle * Math.PI) / 360), // by which the outer or inner face is longer
    flank = { of: 'wall', U: wall.U, length: leg + (inward ? extra : 0), external: leg + (inward ? 0 : extra) };
  return {
    ...canvas,
    up: 0,
    theta,
    range: { p: [-end, far], q: [-end, far] },
    view: { p: [-0.6 * Math.cos(theta), far], q: [-0.6 * Math.cos(theta), far] },
    flanks: [flank, { ...flank }],
  };
}

const JUNCTION_SECTIONS = {
  jamb: (wall, _, o) => opening(wall, _, o, 'jamb'),
  head: (wall, _, o) => opening(wall, _, o, 'head'),
  sill: (wall, _, o) => opening(wall, _, o, 'sill'),
  threshold: (wall, floor, o) => footOfWall(wall, floor, o, true),
  foot: (wall, floor, o) => footOfWall(wall, floor, o, false),
  storey: floorBetween,
  eaves: (wall, roof, o, { other }) =>
    other.loft ? loftEaves(wall, roof, o, other.tilt) : roofEdge(wall, roof, o, other.tilt > 15 ? other.tilt : 0),
  verge: (wall, roof, o, { other }) => (other.loft ? wallPastRoof(wall, roof, o, false) : roofEdge(wall, roof, o, 0)),
  parapet: (wall, roof, o) => wallPastRoof(wall, roof, o, true),
  abutment: lowerRoof,
  terrace: (...args) => wallOnTerrace(...args),
  dormer_roof: (...args) => dormerRoof(...args),
  dormer_cheek: (...args) => dormerCheek(...args),
  dormer_sill: (...args) => dormerSill(...args),
  mansard: (...args) => mansardParapet(...args),
  corner_out: (wall, _, o) => wallCorner(wall, _, o, false),
  corner_in: (wall, _, o) => wallCorner(wall, _, o, true),
};

// ---------- from the section to the grid ----------
// Where a point of the section lies. The wall is upright and the roof rises from the room corner by the angle theta. Far
// from the corner the layers are cut square, near it along the other element.
function placement({ theta = 0, up, squeeze = (_, q) => q, range, lean }) {
  if (lean) return leaningPlace(lean);
  const flip = up < 0 ? -1 : 1;
  if (!theta) return (p, q) => [-p, flip * squeeze(p, q)];
  const [c, s] = [Math.cos(theta), Math.sin(theta)],
    alongRoof = [-1, -s / c],
    alongWall = [0, 1 / c],
    blend = (v, end) => {
      const t = clamp((v / end - 0.25) / 0.6, 0, 1);
      return t * t * (3 - 2 * t);
    };
  return (p, q) => {
    let x = p * alongRoof[0] + q * alongWall[0],
      y = p * alongRoof[1] + q * alongWall[1];
    if (p < 0 && q > 0) {
      const w = blend(p, range.p[0]) * q;
      x += w * (-s - alongWall[0]);
      y += w * (c - alongWall[1]);
    } else if (q < 0 && p > 0) {
      const w = blend(q, range.q[0]) * p;
      x += w * (-1 - alongRoof[0]);
      y -= w * alongRoof[1];
    }
    return [x, y];
  };
}
function gridOf(section, finest) {
  const { rects, range, lines } = section,
    linesOf = axis => {
      const [from, to] = range[axis],
        inside = v => v > from + 1e-6 && v < to - 1e-6;
      return gradedLines([from, to, ...[...rects.flatMap(r => r[axis]), ...(lines?.[axis] ?? [])].filter(inside)], finest, 1.6); // prettier-ignore
    },
    [ps, qs] = [linesOf('p'), linesOf('q')];
  return { ps, qs, place: placement(section), ...paintCells(ps, qs, rects) };
}
// Surface resistances. Level: warm air above a floor or below a ceiling. The coldest surface is read with 0.25 m2K/W
// (ISO 13788), except on frames
const FILM = {
  heat:
    ({ up, besideSlope }) =>
    (air, _, [, ny]) =>
      air.R ??
      (besideSlope
        ? Math.abs(ny) > 0.5
          ? RSI.up
          : RSI.side
        : !up || Math.abs(ny) < 0.05
          ? RSI.side
          : ny > 0
            ? RSI.down
            : RSI.up),
  cold: () => (air, part) => air.R ?? (part.frame ? RSI.side : 0.25),
};
const roomSurfaces = solved => solved.surfaces.filter(s => s.air === INDOORS);
function coldestPoint(solved) {
  let node = -1;
  for (const s of roomSurfaces(solved))
    if (!s.solid.frame) for (const n of s.nodes) if (node < 0 || solved.T[n] < solved.T[node]) node = n;
  return { factor: solved.T[node], at: solved.xy[node] };
}
const lossOf = (solved, flanks) => sum(roomSurfaces(solved).map(s => s.flow)) - sum(flanks.map(f => f.U * f.length));

const PSI_STEP = 0.005, // W/mK by which a finer grid may still change the loss
  FINEST = [0.012, 0.006, 0.003]; // m, smallest cells of each grid in turn
function sectionOf(input) {
  const { kind, options, drawing } = input,
    wall = elementOf(input.wall),
    other = input.other && elementOf(input.other),
    section = JUNCTION_SECTIONS[kind](wall, other, options, input);
  return { wall, other, section: drawing ? drawnSection(section, drawing) : section };
}
// Loss and coldest surface of a junction: { psi, psiExternal, factor, plainFactor, flanks, map, change, ... }
function junction(input) {
  const { wall, other, section } = sectionOf(input),
    { flanks, theta = 0, outerCorner } = section;
  if (outerCorner) {
    // the outer faces meet beyond the room corner
    const [p, q] = outerCorner,
      [c, s] = [Math.cos(theta), Math.sin(theta)];
    flanks[0].external = flanks[0].length + (q - p * s) / c;
    flanks[1].external = flanks[1].length + (p - q * s) / c;
  }
  const solved = solveUntilSettled(section, flanks),
    { psi } = solved,
    elements = flanks.map(f => ({ wall, other })[f.of]).filter(Boolean); // the plain areas in the section
  return {
    ...resultOf(section, solved, input),
    psi,
    psiExternal: psi - sum(flanks.map(f => f.U * (f.external - f.length))),
    plainFactor: Math.min(...elements.map(e => 1 - 0.25 * plainU(e))),
    flanks,
    gaps: section.gaps ?? [], // mm, closed gaps in a drawing: [[width, height], ...]
    steps: section.steps ?? [], // sides of the frame of a drawing where its layers differ from the build-up beyond
  };
}
// Solves on finer and finer grids until the loss changes no more: { grid, warm, psi, change }
function solveUntilSettled(section, flanks) {
  let grid,
    warm,
    psi = NaN,
    change = NaN;
  for (const finest of FINEST) {
    grid = gridOf(section, finest);
    warm = solvePlane(grid, FILM.heat(section));
    const before = psi;
    psi = lossOf(warm, flanks);
    change = Math.abs(psi - before);
    if (change < PSI_STEP / 2) break;
  }
  return { grid, warm, psi, change };
}
// What every solved section has: its coldest surface, the climate and the temperatures to draw
function resultOf(section, { grid, warm, change }, input) {
  const cold = solvePlane(grid, FILM.cold()),
    coldest = coldestPoint(cold);
  return {
    factor: coldest.factor,
    factorUsual: coldestPoint(warm).factor, // with the resistances of BR 497
    change,
    settled: change < PSI_STEP,
    climate: junctionClimate(input),
    map: {
      columns: grid.qs.length,
      xy: Float32Array.from(cold.xy.flat()),
      T: Float32Array.from(cold.T),
      content: grid.content,
      parts: grid.parts,
      coldest: coldest.at,
      box: boxOf(section, grid.place),
    },
  };
}
// U-value of the plain area with 0.25 m2K/W in the room
const plainU = ({ list, Rse }) => 1 / (0.25 + Rse + sum(list.filter(L => !L.cold).map(L => L.to - L.from ? (L.to - L.from) / L.material.k : 0))); // prettier-ignore
// Part of the section to draw: [left, right, bottom, top]
function boxOf({ view, range }, place) {
  const within = (axis, n) => view[axis].map(v => clamp(v, ...range[axis]))[n],
    steps = [0, 0.25, 0.5, 0.75, 1],
    points = steps.flatMap(a => steps.map(b => place(within('p', 0) + a * (within('p', 1) - within('p', 0)), within('q', 0) + b * (within('q', 1) - within('q', 0))))), // prettier-ignore
    [xs, ys] = [0, 1].map(axis => points.map(point => point[axis]));
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}
// Coldest month, and the factor that keeps surfaces below 80 % humidity with the normal and the high moisture load
function junctionClimate({ wall, highIndoor }) {
  const design = { ...wall, outside: null },
    weather = weatherOf(design),
    neededWith = indoor => {
      const clim = monthlyClimate({ ...design, indoor }, weather);
      return { clim, needed: monthlyCondensation(steady(design), clim).requiredFactor };
    },
    { clim, needed } = neededWith(wall.indoor),
    month = clim.T.indexOf(Math.min(...clim.T));
  return {
    month,
    outside: clim.T[month],
    inside: clim.Ti[month],
    needed,
    neededHigh: highIndoor ? neededWith(highIndoor).needed : needed,
  };
}
