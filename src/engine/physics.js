// ===== Hygrothermal engine: no page access, so the same text runs in the page, in a Web Worker and in Node =====
// Symbols follow building physics use. T temperature (C), p vapour pressure (Pa), f relative humidity (0 to 1),
// w water content (kg/m3), R thermal resistance (m2K/W), sd vapour diffusion-equivalent air layer thickness (m).
const RV = 461.5; // gas constant of water vapour, J/kgK
const HV = 2.5e6; // latent heat of evaporation, J/kg
const HF = 3.34e5; // latent heat of freezing, J/kg
const CW = 4187; // specific heat of water, J/kgK
const RHOA = 1.2; // density of air, kg/m3
const CPA = 1006; // specific heat of air, J/kgK
const D0 = 2.0e-10; // vapour permeability of still air, kg/msPa
const HOURS = 8760;
const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // days in each month
const MON0 = DIM.reduce((a, d) => (a.push(a[a.length - 1] + d), a), [0]); // first day of each month

// Saturation vapour pressure, ISO 13788 Annex E: over water, and over ice below 0 C
const psatWater = t => 610.5 * Math.exp((17.269 * t) / (237.3 + t));
const psat = t => (t >= 0 ? psatWater(t) : 610.5 * Math.exp((21.875 * t) / (265.5 + t)));
const dewPoint = p => {
  const x = Math.log(p / 610.5);
  return p >= 610.5 ? (237.3 * x) / (17.269 - x) : (265.5 * x) / (21.875 - x);
};
const SATURATED = 0.995; // humidity that counts as condensation
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sum = a => a.reduce((s, x) => s + x, 0);
