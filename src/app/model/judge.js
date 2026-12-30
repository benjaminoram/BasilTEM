// ---------- judging the results ----------
// Turns the engine's results into checks with a status, and one headline.
// Status: ok, warn, fail or info.
const SEVERITY = { ok: 0, info: 0, warn: 1, fail: 2 };
const GROWTH_STARTS = 1, // mould index
  GROWTH_VISIBLE = 3;
const mouldStatus = index => (index >= GROWTH_VISIBLE ? 'fail' : index >= GROWTH_STARTS ? 'warn' : 'ok');

// "between the brick and the plaster". position: from the engine
function placeName(position, design) {
  const name = i => shortName(design.layers[i].id, design).toLowerCase(),
    isAir = i => material(design.layers[i].id, design).air,
    { kind, left, right } = position,
    studs = studName(design) + 's';
  if (kind === 'surface') return 'on the room surface';
  if (kind === 'chimney') return `where the chimney stack meets the ${ceilingName(design)}`;
  if (kind === 'junction') {
    if (design.conditions.weakSpot !== 0) return 'at cold corners and junctions';
    return hasBridge(windPost, design) ? 'behind the wind posts' : 'behind the cladding brackets';
  }
  if (kind === 'studFace') return `on the side of the ${studs}, ${formatNumber(position.depth)} mm from the outer edge`;
  if (kind === 'studOutside') return `where the ${studs} meet the ${isAir(left) ? 'outer cavity' : name(left)}`;
  if (kind === 'studInside') return `where the ${studs} meet the ${isAir(right) ? 'inner cavity' : name(right)}`;
  if (kind === 'studSurface') return `on the room surface in front of the ${studs}`;
  if (right == null) return `at the inner face of the ${name(left)}`;
  if (isAir(left)) return `on the outer face of the ${name(right)}`;
  if (isAir(right)) return `on the inner face of the ${name(left)}`;
  return `between the ${name(left)} and the ${name(right)}`;
}
const placeTitle = (position, design) => capitalise(placeName(position, design));

// Position that needs attention most, as an index
function worstPosition(result) {
  const concern = p => (p.info ? -1 : p.maxFinalYear + p.max * 0.1 + Math.max(...finalYear(p.RH)) / 1e4),
    concerns = result.positions.map(concern);
  return concerns.indexOf(Math.max(...concerns));
}

function mouldCheck(kind, title, positions, design) {
  const concern = p => p.maxFinalYear + p.max / 10,
    position = positions.reduce((worst, p) => (concern(p) > concern(worst) ? p : worst)),
    { max, maxFinalYear: last } = position,
    finalStatus = mouldStatus(last),
    status = SEVERITY[finalStatus] >= SEVERITY[mouldStatus(max)] ? finalStatus : 'warn';
  let text = 'Conditions stay too dry, too cold or too brief for mould to grow.';
  if (last >= GROWTH_VISIBLE) text = 'Growth would be visible to the eye. The usual pass limit is an index below 3.';
  else if (last >= GROWTH_STARTS)
    text = 'Growth would start but stay microscopic. The usual pass limit is an index below 3.';
  else if (max >= GROWTH_STARTS)
    text = `The index peaks at ${formatNumber(max, 1)} while the construction dries out, then settles at ${formatNumber(last, 1)} or below in the final year.`;
  if (max > 0.05) text = `${placeTitle(position, design)}. ${text}`;
  return { kind, status, title, value: 'Index ' + formatNumber(last, 1), text, position };
}
function timberCheck(timber, design) {
  const { max, decayDays } = timber,
    solid = timberMaterial(timber, design).wood === 1,
    limit = solid ? 20 : 18, // % by mass
    decay = decayDays ? ` The decay-risk humidity curve is exceeded on ${decayDays} days a year.` : '';
  return {
    kind: 'timber',
    status: max > limit + 5 || decayDays > 60 ? 'fail' : max > limit ? 'warn' : 'ok',
    title: `Moisture in the ${timberName(timber, design).toLowerCase()}`,
    value: formatNumber(max) + '%',
    text: `Highest daily value in the wettest 10 mm, final year. Limit ${limit}% by mass for ${solid ? 'solid timber' : 'wood-based panels'}.${decay}`,
  };
}
const DRIPS = 200; // g/m2 in insulation that cannot absorb it, from which water can run off
const waterHeld = (result, design, i, yearsBack) =>
  HX.waterHeld({ layers: design.layers.map(({ id, d }) => ({ d, m: material(id, design) })) }, result, i, yearsBack);
// "rising by 12 g/m² a year". gain: g/m2 in a year
function trendText(gain) {
  if (Math.abs(gain) < 0.5) return 'steady';
  return `${gain > 0 ? 'rising' : 'falling'} by ${formatNumber(Math.abs(gain))} g/m² a year`;
}
const wholeElement = design =>
  `whole ${isRoof(design) ? ceilingName(design) : ELEMENT(design).tilt > 60 ? 'wall' : 'floor'}`;
function wetInsulationChecks(result, design) {
  return design.layers.flatMap(({ id }, i) => {
    const grams = waterHeld(result, design, i);
    if (grams <= 100) return [];
    const { years } = result,
      gain = years > 1 ? grams - waterHeld(result, design, i, 1) : 0,
      rising = gain >= HX.STILL_RISING,
      trend = years > 1 ? `, ${trendText(gain)}` : '',
      outlook = !rising ? '' : ` It is still rising after ${years} years${grams > DRIPS ? '' : ', so it could get there later'}.`; // prettier-ignore
    return {
      kind: 'wetInsulation',
      status: grams > 500 ? 'fail' : grams > DRIPS || rising ? 'warn' : 'ok',
      onlyRising: grams <= DRIPS,
      title: `Water in the ${lowerFirst(shortName(id, design))}`,
      value: `${formatNumber(grams)} g/m²${trend}`,
      text: `Peak water held in insulation that cannot absorb it. Above about 200 g/m² it can run off or drip.${outlook}`,
    };
  });
}
// Condensation against the studs: how long, where, and the water that the insulation beside them holds
function studCondensationCheck({ studs }, design) {
  const layer = studs.places[0].left,
    m = material(design.layers[layer].id, design),
    canAbsorb = m.h || m.min,
    longest = studs.places
      .filter(p => p.kind !== 'studSurface')
      .reduce((a, p) => (p.saturatedHours > a.saturatedHours ? p : a)),
    hours = longest.saturatedHours,
    grams = canAbsorb ? 0 : Math.max(...finalYear(studs.water)) * 1000,
    held = grams > 100 ? ` The insulation beside them holds up to ${formatNumber(grams)} g/m². Above about 200 g/m² water can run off or drip.` : ''; // prettier-ignore
  return {
    kind: 'studCondensation',
    status: grams > 500 ? 'fail' : grams > DRIPS ? 'warn' : hours ? 'info' : 'ok',
    title: `Condensation along the ${studName(design)}s`,
    value: hours ? `${formatNumber(hours)} hours a year` : 'None',
    text: hours
      ? `Longest ${placeName(longest, design)}, in the final year.${held}`
      : `The air beside the ${studName(design)}s never reaches saturation in the final year.${held}`,
  };
}
function balanceCheck({ drift, totalWater, years }, design) {
  const gain = drift * 1000, // g/m2 in the last year
    total = mean(finalYear(totalWater)) * 1000,
    rising = years > 1 && gain > 50 && gain / total > 0.01,
    slowly = !rising && gain >= 0.5;
  let text = `The yearly cycle repeats after ${years} years, so the total is not building up. One layer can still get wetter while another dries.`;
  if (rising)
    text = `Water content is still rising after ${years} years. Thick walls can take decades to settle. If the curve is not flattening, the build-up cannot dry fast enough.`;
  else if (slowly)
    text = `The total is still rising slowly after ${years} years, but by too little for a warning. One layer can still get wetter faster than the whole.`;
  else if (gain < -50)
    text = `The ${wholeElement(design)} is still drying out, year by year. One layer can still get wetter while another dries.`;
  return {
    kind: 'balance',
    status: rising ? 'warn' : 'ok',
    title: `Change in total water, ${wholeElement(design)}`,
    value:
      years > 1
        ? capitalise(slowly ? `still rising slowly, by ${formatNumber(gain)} g/m² a year` : trendText(gain))
        : 'Not known after one year',
    text,
  };
}
function dewPointCheck({ monthly }) {
  const peak = monthly.peak * 1000,
    left = monthly.left * 1000,
    end =
      left > 1
        ? ` and ${formatNumber(left)} g/m² is left at the end of the year`
        : ' and dries out completely in summer';
  return {
    kind: 'dewPoint',
    status: left > 10 || peak > 200 ? 'warn' : 'ok',
    title: 'Monthly dew-point check (BS EN ISO 13788)',
    value: formatNumber(peak) + ' g/m²',
    text:
      peak < 1
        ? 'No condensation predicted inside the construction in any month.'
        : `Condensation peaks at ${formatNumber(peak)} g/m²${end}. This older method ignores rain, sun, storage and capillary flow, so the simulation above takes precedence.`,
  };
}
const surfaceFactorCheck = (kind, title, factor, { requiredFactor, worstMonth }) => ({
  kind,
  status: factor >= requiredFactor ? 'ok' : 'warn',
  title,
  value: formatNumber(factor, 2),
  text: `Needs at least ${formatNumber(requiredFactor, 2)} to keep surface humidity below 80% in the worst month, ${MONTHS[worstMonth]}.`,
});
const frostCheck = cycles => ({
  kind: 'frost',
  status: cycles > 10 ? 'warn' : 'info',
  title: 'Frost cycles in wet masonry',
  value: cycles + ' a year',
  text: 'Number of freezes while the outer 5 mm is more than 85% saturated. Matters most for soft brick and stone.',
});
const errorCheck = percent => ({
  kind: 'numerical',
  status: 'warn',
  title: 'Numerical moisture balance',
  value: formatNumber(percent, 1) + '%',
  text: 'The balance error is above 1%. Treat this run with care and try the grid check on the report page.',
});

// The position where the building meets the soil, and the next one towards the room if there is one
function groundFaces({ positions, ground }, design) {
  const faces = positions.filter(p => p.kind === 'interface'),
    face = ground ? faces.findIndex(p => p.left === soilLayers(design) - 1) : -1;
  return face < 0 ? [] : faces.slice(face, face + 2);
}
// Heat and water at the face where the building meets the soil
function groundChecks(result, design, { ground: { humidity, place } }) {
  const [position] = groundFaces(result, design),
    figure = (value, digits, unit) => `${formatNumber(Math.abs(value), digits)} ${unit}`,
    range = (daily, digits) => [Math.min, Math.max].map(f => formatNumber(f(...finalYear(daily)), digits)).join(' to '),
    { U, heatLost, waterGained } = result.ground,
    name = isBasementWall(design) ? 'wall' : 'floor',
    where = place ? `, in the ${GROUND_PLACES[place].strip[+isBasementWall(design)]}` : '';
  if (!position) return [];
  return [
    {
      kind: 'groundHeat',
      status: 'info',
      title: `Temperature where the ${name} meets the soil`,
      value: `${range(position.T, 1)} °C`,
      text: `Daily means of the final year${where}. ${figure(heatLost, 1, 'kWh/m²')} of heat goes ${heatLost < 0 ? 'from the soil into the building' : 'into the soil'} in that year. The U-value of the whole ${name} with the ground is ${formatNumber(U, 2)} W/m²K, from a two-dimensional calculation.`,
    },
    {
      kind: 'groundWater',
      status: 'info',
      title: `Humidity where the ${name} meets the soil`,
      value: `${range(position.RH, 1)}%`,
      text: `Daily means of the final year${where}. ${figure(waterGained * 1000, 0, 'g/m²')} of water goes ${waterGained < 0 ? 'from the building into the soil' : 'from the soil into the building'} in that year, as vapour and by suction${humidity < 1 ? '' : ', from saturated ground without pressure'}.`,
    },
  ];
}

function allChecks(result, design, input) {
  const surfaces = result.positions.filter(p => ['surface', 'junction', 'chimney', 'studSurface'].includes(p.kind)),
    beside = result.positions.filter(p => isStudPlace(p) && p.kind !== 'studSurface' && !p.info),
    inside = result.positions.filter(p => p.kind === 'interface' && !p.info),
    checks = [mouldCheck('surfaceMould', 'Mould on room surfaces', surfaces, design)];
  if (inside.length) checks.push(mouldCheck('insideMould', 'Mould inside the construction', inside, design));
  if (result.studs) {
    checks.push(mouldCheck('studMould', `Mould along the ${studName(design)}s`, beside, design));
    checks.push(studCondensationCheck(result, design));
  }
  checks.push(...result.timber.map(t => timberCheck(t, design)), ...wetInsulationChecks(result, design));
  checks.push(balanceCheck(result, design), dewPointCheck(result));
  if (input.weakSpotFactor > 0)
    checks.push(
      surfaceFactorCheck(
        'surfaceFactor',
        'Surface temperature factor at the weak spot',
        input.weakSpotFactor,
        result.monthly,
      ),
    );
  if (input.chimneyFactor > 0)
    checks.push(
      surfaceFactorCheck(
        'chimneyFactor',
        'Surface temperature factor beside the chimney stack',
        input.chimneyFactor,
        result.monthly,
      ),
    );
  for (const bridge of BRIDGES) {
    const effect = effectOf(bridge, result);
    if (!effect) continue;
    const value = `+${formatNumber(effect.added, 2)} W/m²K`;
    checks.push({ kind: bridge.id, status: 'info', value, ...bridge.check(effect, result) });
  }
  if (result.ground) checks.push(...groundChecks(result, design, input));
  if (result.frostCycles > 0) checks.push(frostCheck(result.frostCycles));
  const error = Math.max(result.balanceError, result.studs?.balanceError ?? 0);
  if (error > 1) checks.push(errorCheck(error));
  return checks;
}

// The headline for the worst check, by its kind. Other kinds use their own title and text.
const mouldHeadline = (worst, { result, design, checks }) => {
  const humidity = finalYear(worst.position.RH),
    peakDay = humidity.indexOf(Math.max(...humidity)),
    month = MONTHS[monthOfDay(result.startMonth, peakDay)],
    timber = checks.find(c => c.kind === 'timber' && c.status === worst.status);
  return {
    headline: (worst.status === 'fail' ? 'Mould is likely ' : 'Some mould risk ') + placeName(worst.position, design),
    detail:
      `Humidity there peaks at ${formatNumber(humidity[peakDay])}% in ${month}.` +
      (timber ? ` ${timber.title} reaches ${timber.value}, above its limit.` : ''),
  };
};
const HEADLINES = {
  surfaceMould: mouldHeadline,
  insideMould: mouldHeadline,
  studMould: mouldHeadline,
  studCondensation: c => ({ headline: `${c.title} wets the insulation`, detail: c.text }),
  timber: c => ({ headline: 'Timber gets too wet', detail: `${c.title} reaches ${c.value}. ${c.text}` }),
  wetInsulation: c => ({
    headline: c.onlyRising ? 'The insulation is still getting wetter' : 'Water collects in the insulation',
    detail: `${c.title} peaks at ${c.value}. ${c.text}`,
  }),
  balance: c => ({ headline: 'Not settled yet: moisture is still rising', detail: c.text }),
  dewPoint: c => ({
    headline: 'Passes the simulation, but the dew-point check shows condensation',
    detail: c.text,
  }),
  surfaceFactor: c => ({
    headline: 'Cold spots fall short of the safe surface temperature',
    detail: c.text,
  }),
  chimneyFactor: c => ({ headline: 'The surface beside the chimney stack gets too cold', detail: c.text }),
};
const NO_PROBLEM = {
  headline: 'No moisture problem found in this build-up',
  detail:
    'Room surfaces, the inside of the construction and any timber stay within the usual limits under the climate and room use you chose.',
};

// Lower is better. Used to rank the suggested changes. The simple checks count for less than the simulation.
const PENALTY = { fail: 10, warn: 3 };
function riskScore(checks, result, mouldIndex) {
  const weight = c => (['dewPoint', 'surfaceFactor', 'chimneyFactor'].includes(c.kind) ? 0.3 : 1),
    penalties = checks.reduce((sum, c) => sum + (PENALTY[c.status] || 0) * weight(c), 0),
    timber = Math.max(0, ...result.timber.map(t => t.max / 40));
  return penalties + mouldIndex + timber + result.monthly.peak * 0.3;
}
function judge(result, design, input) {
  const checks = allChecks(result, design, input),
    worst = checks.reduce((a, c) => (SEVERITY[c.status] > SEVERITY[a.status] ? c : a)),
    status = SEVERITY[worst.status] ? worst.status : 'ok',
    say = HEADLINES[worst.kind] || (c => ({ headline: c.title, detail: c.text })),
    mouldIndex = Math.max(...result.positions.filter(p => !p.info).map(p => p.maxFinalYear));
  return {
    checks,
    status,
    ...(status === 'ok' ? NO_PROBLEM : say(worst, { result, design, checks })),
    mouldIndex,
    timberMoisture: result.timber.length ? Math.max(...result.timber.map(t => t.max)) : null,
    score: riskScore(checks, result, mouldIndex),
  };
}
// Everything the pages show about one calculated design
const analysisOf = (design, input, result) => ({ design, input, result, judgement: judge(result, design, input) });
