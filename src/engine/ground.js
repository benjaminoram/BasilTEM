// ---------- the ground below a floor or beside a basement wall ----------
// Layers of soil at the outer end of such an element are simulated like any other layer, so that heat and moisture are known on
// both sides of the face where the building meets the ground. What lies beyond them follows BS EN ISO 13370: a resistance without
// storage, and behind it a virtual temperature through the year. With both, the heat flow has the mean and the yearly wave that
// the standard gives for the whole floor or wall, with the heat that flows round the edge to the open air.
// design.ground: { humidity 0 to 1 far down in the soil, area m2 and perimeter m of the floor, depth m of the floor below the
// ground outside, or height of the basement wall in it }, or null for the simple boundary of a design without soil

const EDGE_WALL = 0.3, // m, thickness of the outside walls that stand round the floor
  FLOW_LAG = 1, // month that the flow through the floor or wall lags behind the outdoor temperature
  LEAST_BEYOND = 0.01, // m2K/W
  // m2/s. Water moves through saturated soil under its own weight, far faster than suction draws it through damp soil
  SATURATED_FLOW = 1e-6;

// How many layers at the outer end are soil
function soilCount(layers) {
  const first = layers.findIndex(L => !L.m.soil);
  return first < 0 ? layers.length : first;
}
const hasSoil = design => design.outside === 'ground' && !!design.ground && soilCount(design.layers) > 0;
// The number of layers that belong to the ground and not to the building
const groundLayers = design => (hasSoil(design) ? soilCount(design.layers) : 0);

// A layer of saturated ground, which gives water as fast as the building takes it
const inWetGround = (design, L, i) => i < groundLayers(design) && design.ground.humidity >= 1 ? { ...L, m: { ...L.m, Dl: () => SATURATED_FLOW } } : { ...L }; // prettier-ignore

// Heat flow through a floor or basement wall with a resistance of its own R (m2K/W), and the ground, in W/m2K:
// { U, inner, outer }. U: for the yearly means. inner and outer: for a yearly wave of the room and of the outdoor temperature
function groundTransfer({ flow, layers, ground: { area, perimeter, depth: z } }, R) {
  const { k, rho, c } = layers[0].m, // of the soil
    delta = Math.sqrt((365 * 86400 * k) / (Math.PI * rho * c)), // m that a yearly wave reaches
    thickness = EDGE_WALL + k * (RSI.down + R + 0.04), // of soil with the resistance of the floor and its surfaces
    waveInside = d => (k / d) * Math.sqrt(2 / ((1 + delta / d) ** 2 + 1));
  if (flow === 'side') {
    const own = k * (RSI.side + R + 0.04); // the floor of the basement is taken to be no better insulated than its walls
    return {
      U: ((2 * k) / (Math.PI * z)) * (1 + (0.5 * own) / (own + z)) * Math.log(z / own + 1),
      inner: waveInside(own),
      outer: ((0.37 * k * 2) / z) * (1 - Math.exp(-z / delta)) * Math.log(delta / own + 1),
    };
  }
  const width = area / (perimeter / 2), // characteristic dimension B'
    deep = thickness + z / 2;
  return {
    U:
      deep < width
        ? ((2 * k) / (Math.PI * width + deep)) * Math.log((Math.PI * width) / deep + 1)
        : k / (0.457 * width + deep),
    inner: waveInside(thickness),
    outer: ((0.37 * k * perimeter) / area) * Math.exp(-z / delta) * Math.log(delta / thickness + 1),
  };
}
// Mean and yearly wave of twelve monthly means, as a function of the time in months from the start of the year
function yearlyWave(months) {
  const mean = sum(months) / 12,
    angle = m => (2 * Math.PI * m) / 12,
    part = f => sum(months.map((t, m) => t * f(angle(m + 0.5)))) / 6,
    [a, b] = [part(Math.cos), part(Math.sin)];
  return { mean, wave: at => a * Math.cos(angle(at)) + b * Math.sin(angle(at)) };
}
// What lies beyond the drawn soil: { U with the ground, R of the soil layers, beyond: resistance behind them,
// temperature(hour) behind that }. R: of the construction, T: hourly outdoor temperature, Ti: twelve monthly means of the room
function groundBeyond(design, R, T, Ti) {
  const { U, inner, outer } = groundTransfer(design, R),
    Rsi = RSI[design.flow],
    soilR = sum(design.layers.slice(0, groundLayers(design)).map(L => L.d / 1000 / L.m.k)),
    beyond = Math.max(LEAST_BEYOND, 1 / U - Rsi - R - soilR),
    total = Rsi + R + soilR + beyond,
    [room, air] = [yearlyWave(Ti), yearlyWave(monthlyMeans(T))];
  function temperature(hour) {
    const month = hour / 730,
      flow = U * (room.mean - air.mean) + inner * room.wave(month) - outer * air.wave(month - FLOW_LAG);
    return room.mean + room.wave(month) - flow * total;
  }
  return { U, soilR, beyond, total, temperature };
}
