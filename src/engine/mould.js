// ---------- mould ----------
// VTT model with the 2010 sensitivity classes. 0 very sensitive, 1 sensitive, 2 medium resistant, 3 resistant
const VTT = [
  { k: [1, 2], A: 1, B: 7, C: 2, rh: 80, dec: 1 },
  { k: [0.578, 0.386], A: 0.3, B: 6, C: 1, rh: 80, dec: 0.5 },
  { k: [0.072, 0.097], A: 0, B: 5, C: 1.5, rh: 85, dec: 0.25 },
  { k: [0.033, 0.014], A: 0, B: 3, C: 1, rh: 85, dec: 0.1 },
];
const criticalHumidity = (t, v) => (t > 20 ? v.rh : Math.max(v.rh, -0.00267 * t ** 3 + 0.16 * t * t - 3.13 * t + 100));
function mouldStep(s, T, RH, v) {
  // s = {M, dry}, one hour
  const c = criticalHumidity(T, v);
  if (T > 0 && T < 50 && RH >= c) {
    const x = (c - RH) / (c - 100.0001),
      mx = Math.max(0, v.A + v.B * x - v.C * x * x),
      k2 = Math.max(1 - Math.exp(2.3 * (s.M - mx)), 0);
    s.M += (v.k[s.M < 1 ? 0 : 1] * k2) / (24 * 7 * Math.exp(-0.68 * Math.log(T) - 13.9 * Math.log(RH) + 66.02));
    s.dry = 0;
  } else {
    s.dry++;
    s.M = Math.max(0, s.M - v.dec * (s.dry <= 6 ? 0.00133 : s.dry <= 24 ? 0 : 0.000667));
  }
  return s.M;
}
