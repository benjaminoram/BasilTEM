// ---------- results around a chimney stack ----------
// Temperatures are shown for the coldest day of the final year, from the temperature factors of the steady calculation
function coldestDay({ room, outdoor }) {
  const [outside, inside] = [outdoor.T, room.T].map(finalYear),
    day = outside.indexOf(Math.min(...outside));
  return { day, outside: outside[day], inside: inside[day] };
}
const TEMPERATURE_COLOURS = { light: ['#1b64be', '#f3efe4', '#f47230'], dark: ['#337fd9', '#3b4547', '#e76624'] };
const temperatureColours = () => TEMPERATURE_COLOURS[pageTheme()];

function chimneyPanel(analysis) {
  const { design, input, result } = analysis,
    effect = effectOf(chimney, result);
  if (!effect) return '';
  const { outside, inside } = coldestDay(result),
    place = result.positions.find(p => p.kind === 'chimney'),
    where = ceilingName(design),
    needed = result.monthly.requiredFactor,
    degrees = factor => `${formatNumber(outside + factor * (inside - outside), 1)} °C`,
    facts = [
      ['Coldest surface beside the stack', degrees(input.chimneyFactor)],
      [`Plain ${where}, away from the stack`, degrees(result.plainFactor)],
      ['Temperature factor beside the stack', formatNumber(input.chimneyFactor, 2)],
      ['Needed to keep surfaces below 80% humidity', formatNumber(needed, 2)],
      ['Highest daily humidity beside the stack', formatNumber(Math.max(...finalYear(place.RH))) + '%'],
      ['Mould index beside the stack', formatNumber(place.maxFinalYear, 1)],
      ['Heat conducted by the stack', effect.loss < NO_LOSS ? 'None' : `${formatNumber(effect.loss, 2)} W/K`],
      ...(effect.airLoss ? [['Heat leaving with air up the flue', `${formatNumber(effect.airLoss, 1)} W/K`]] : []),
    ];
  return `<section>
    ${heading('Around the chimney stack', escapeHtml(`Three-dimensional heat flow through the brickwork. ${chimney.summary(design)[1]}.`))}
    <div class="two" style="gap:28px 44px">
      <div>
        <h3>Temperature on the coldest day</h3>
        <p class="note">Upright section through the stack and the ${where}. ${formatNumber(outside, 1)} °C outside, ${formatNumber(inside, 1)} °C in the room.</p>
        <div class="row" style="font-size:14px;margin:8px 0;gap:8px">${formatNumber(outside)} °C<span style="width:130px;height:12px;border-radius:3px;background:linear-gradient(90deg,${temperatureColours().join()})"></span>${formatNumber(inside)} °C</div>
        <div id="chimney-map"></div>
      </div>
      <div>
        <h3>What it means</h3>
        <table>${facts.map(([name, value]) => `<tr><td>${name}</td><td class="n"><b>${value}</b></td></tr>`).join('')}</table>
        <p class="note" style="margin-top:10px">Rain soaking into the stack, soot salts and leaking flashings are not included. They are common causes of damp chimney breasts, so check them too.</p>
      </div>
    </div>
  </section>`;
}

const CHIMNEY_MAP = { below: 0.55, above: 0.85, beside: 0.5 }; // m shown below the ceiling, above the insulation and beside the stack
function drawChimneyMap() {
  const box = $('chimney-map'),
    effect = state.analysis && effectOf(chimney, state.analysis.result);
  if (!box?.clientWidth || !effect) return;
  const { design, input, result } = state.analysis,
    { ys, zs, cells, solid, levels, reach, flue } = effect.section,
    { onPartyWall } = input.bridges.find(b => b.id === chimney.id),
    { outside, inside } = coldestDay(result),
    top = levels.at(-1),
    left = onPartyWall ? -0.12 : -(reach + CHIMNEY_MAP.beside), // the other half mirrors this one
    right = reach + CHIMNEY_MAP.beside,
    highest = top + CHIMNEY_MAP.above,
    W = Math.round(Math.min(box.clientWidth, 460)),
    scale = W / (right - left), // px for each metre
    H = Math.round((highest + CHIMNEY_MAP.below) * scale),
    toX = y => (y - left) * scale,
    toY = z => (highest - z) * scale,
    rows = zs.length - 1,
    colourOf = colourScale(temperatureColours());
  const middles = lines => lines.slice(1).map((v, i) => (v + lines[i]) / 2),
    [midY, midZ] = [ys, zs].map(middles),
    cellOf = (lines, v) => clamp(lines.findIndex(line => line > v) - 1, 0, lines.length - 2);
  // the two cells whose middles lie on either side of a position, and the share of the second
  function around(lines, mid, v) {
    const own = cellOf(lines, v),
      other = clamp(own + (v > mid[own] ? 1 : -1), 0, mid.length - 1),
      share = other === own ? 0 : (v - mid[own]) / (mid[other] - mid[own]);
    return { own, other, share };
  }
  const across = Array.from({ length: W }, (_, x) => around(ys, midY, Math.abs((x + 0.5) / scale + left))),
    upwards = Array.from({ length: H }, (_, y) => around(zs, midZ, highest - (y + 0.5) / scale));
  // temperature factor at a pixel, between neighbouring cells of material. null in air
  function factorAt(x, y) {
    const a = across[x],
      b = upwards[y],
      own = a.own * rows + b.own;
    if (!solid[own] || (onPartyWall && (x + 0.5) / scale + left < 0)) return null;
    let total = 0,
      weights = 0;
    for (const [i, wide] of [
      [a.own, 1 - a.share],
      [a.other, a.share],
    ])
      // prettier-ignore
      for (const [k, high] of [[b.own, 1 - b.share], [b.other, b.share]]) { // prettier-ignore
        const c = i * rows + k;
        if (!solid[c]) continue;
        total += cells[c] * wide * high;
        weights += wide * high;
      }
    return total / weights;
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = `width:${W}px;height:${H}px;display:block`;
  const context = canvas.getContext('2d'),
    image = context.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const factor = factorAt(x, y);
      if (factor != null) image.data.set([...colourOf(factor), 255], (y * W + x) * 4);
    }
  context.putImageData(image, 0, 0);

  const sides = onPartyWall ? [1] : [-1, 1],
    ink = 'fill="none" stroke="var(--ink)" stroke-width="1.5"',
    lines = sides.flatMap(side => [
      ...levels.map(z => `<path d="M${toX(side * reach)} ${toY(z)}H${side > 0 ? W : 0}" ${ink} stroke-opacity=".55"/>`),
      `<path d="M${toX(side * reach)} 0V${H}" ${ink}/>`,
      ...flue.filter(y => y > 0).map(y => `<path d="M${toX(side * y)} 0V${H}" ${ink}/>`),
    ]);
  if (onPartyWall) lines.push(`<path d="M${toX(0)} 0V${H}" ${ink} stroke-dasharray="7 5"/>`);
  const label = (x, y, text) => svgText(x, y, text, `font-weight="700" text-anchor="middle" ${HALO_STYLE}`),
    besideX = toX(reach + CHIMNEY_MAP.beside / 2),
    flueX = toX(onPartyWall ? (flue[0] + flue[1]) / 2 : 0),
    labels = [
      label(besideX, toY(top + CHIMNEY_MAP.above * 0.7), design.element === 'loft' ? 'Loft' : 'Outdoors'),
      label(besideX, toY(-CHIMNEY_MAP.below / 2), 'Room'),
      label(flueX, toY(top + CHIMNEY_MAP.above * 0.7), 'Flue'),
    ];
  const holder = document.createElement('div');
  holder.style.cssText = `position:relative;width:${W}px`;
  holder.innerHTML = `${svg(W, H, 'Temperature in and around the chimney stack', [...lines, ...labels].join(''), `width="${W}" style="position:absolute;inset:0;width:${W}px;pointer-events:none"`)}`;
  holder.prepend(canvas);
  box.replaceChildren(holder);

  canvas.onpointermove = event => {
    const pointer = pointerIn(canvas, event),
      factor = factorAt(clamp(Math.floor(pointer.x), 0, W - 1), clamp(Math.floor(pointer.y), 0, H - 1));
    if (factor == null) return hideTip();
    showTip(
      event,
      `<b>${formatNumber(outside + factor * (inside - outside), 1)} °C</b><br>Temperature factor ${formatNumber(factor, 2)}`,
    );
  };
  canvas.onpointerleave = hideTip;
}
