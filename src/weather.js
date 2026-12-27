// ===== Weather behind the header and navigation =====
// One sky drawn on two canvases. A scene is picked at random, held for a while, then blended slowly into the next.
// Colours stay dark so that the white text on top keeps a contrast of at least 4.5 to 1 (checked by tests/ui.js).
const SKY = (() => {
  // top and bottom colour, then amounts from 0 to 1
  const SCENES = {
    sun: { a: [20, 86, 120], b: [18, 78, 92], sun: 1, moon: 0, cloud: 0.25, rain: 0, snow: 0, wind: 0.15, fog: 0 },
    cloud: { a: [40, 82, 98], b: [20, 74, 88], sun: 0.25, moon: 0, cloud: 1, rain: 0, snow: 0, wind: 0.3, fog: 0 },
    rain: { a: [26, 56, 72], b: [14, 62, 76], sun: 0, moon: 0, cloud: 0.9, rain: 1, snow: 0, wind: 0.35, fog: 0 },
    drizzle: {
      a: [38, 74, 84],
      b: [18, 72, 82],
      sun: 0.3,
      moon: 0,
      cloud: 0.6,
      rain: 0.35,
      snow: 0,
      wind: 0.1,
      fog: 0.3,
    },
    wind: { a: [28, 84, 104], b: [16, 74, 84], sun: 0.4, moon: 0, cloud: 0.7, rain: 0, snow: 0, wind: 1, fog: 0 },
    snow: { a: [48, 72, 96], b: [32, 74, 92], sun: 0, moon: 0, cloud: 0.6, rain: 0, snow: 1, wind: 0.15, fog: 0.2 },
    fog: { a: [54, 82, 88], b: [36, 78, 84], sun: 0.15, moon: 0, cloud: 0.2, rain: 0, snow: 0, wind: 0.05, fog: 1 },
    night: { a: [10, 26, 56], b: [12, 52, 68], sun: 0, moon: 1, cloud: 0.3, rain: 0, snow: 0, wind: 0.1, fog: 0 },
  };
  const BLEND = 12,
    names = Object.keys(SCENES),
    rnd = (a, b) => a + Math.random() * (b - a),
    mix = (x, y, t) => x + (y - x) * t,
    wrap = (v, n) => ((v % n) + n) % n;
  const many = (n, f) => Array.from({ length: n }, f),
    P = () => ({ x: Math.random(), y: Math.random(), z: rnd(0.5, 1), p: rnd(0, 7) });
  const drops = many(150, P),
    flakes = many(90, P),
    stars = many(70, P),
    gusts = many(9, P),
    clouds = many(7, (_, i) => ({
      x: (i + Math.random() * 0.7) / 7,
      y: rnd(0.05, 0.6),
      s: rnd(0.7, 1.35),
      v: rnd(0.6, 1.2),
    })),
    banks = many(4, P);
  let from,
    to,
    name,
    t = 0,
    hold = 0,
    drift = 0,
    fall = 0,
    clock = 0,
    on = true,
    last = 0,
    parts = [];
  const pick = n => {
    name = n || names.filter(k => k !== name)[Math.floor(Math.random() * (names.length - (name ? 1 : 0)))];
    return SCENES[name];
  };
  const now = () => {
    const k = Math.min(1, t / BLEND),
      e = k * k * (3 - 2 * k),
      o = {};
    for (const q in to)
      o[q] = Array.isArray(to[q]) ? to[q].map((v, i) => mix(from[q][i], v, e)) : mix(from[q], to[q], e);
    return o;
  };
  function draw(g, s, W, H, y0, dark) {
    // the whole sky is W by H; this canvas shows the part from y0
    g.save();
    g.translate(0, -y0);
    const c = a => `rgb(${a.map(Math.round).join()})`,
      G = g.createLinearGradient(0, 0, 0, H);
    G.addColorStop(0, c(s.a));
    G.addColorStop(1, c(s.b));
    g.fillStyle = G;
    g.fillRect(0, 0, W, H);
    const small = W < 640,
      sx = W * (small ? 0.62 : 0.46),
      sy = small ? 32 : H * 0.3,
      r = small ? 15 : Math.min(26, H * 0.19); // clear of the title and buttons
    if (s.sun > 0.01) {
      g.globalAlpha = s.sun * 0.5;
      g.strokeStyle = '#b0741c';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6 + clock * 0.06,
          q = r + 9 + 3 * Math.sin(clock * 0.8 + i);
        g.moveTo(sx + Math.cos(a) * (r + 5), sy + Math.sin(a) * (r + 5));
        g.lineTo(sx + Math.cos(a) * (q + 5), sy + Math.sin(a) * (q + 5));
      }
      g.stroke();
      g.globalAlpha = s.sun;
      g.fillStyle = '#9e6210';
      g.beginPath();
      g.arc(sx, sy, r, 0, 7);
      g.fill();
    }
    if (s.moon > 0.01) {
      g.fillStyle = '#c9dcea';
      for (const p of stars) {
        g.globalAlpha = s.moon * (0.25 + 0.25 * Math.sin(clock * 0.9 + p.p));
        g.fillRect(p.x * W, p.y * H, 1.6 * p.z, 1.6 * p.z);
      }
      g.globalAlpha = s.moon;
      g.fillStyle = '#4a6a79';
      g.beginPath();
      g.arc(sx, sy, r * 0.85, 0.6, 5.2);
      g.quadraticCurveTo(sx - r * 0.1, sy, sx + Math.cos(0.6) * r * 0.85, sy + Math.sin(0.6) * r * 0.85);
      g.fill();
    }
    g.fillStyle = '#9fc0c8';
    const span = W + 260,
      u = Math.min(1, H / 130);
    clouds.forEach((p, i) => {
      const a = Math.max(0, Math.min(1, s.cloud * clouds.length - i));
      if (a < 0.01) return;
      const x = wrap(p.x * span + drift * p.v, span) - 130,
        y = p.y * H,
        k = p.s * u;
      g.globalAlpha = a * 0.17;
      g.beginPath();
      for (const [dx, dy, q] of [
        [-38, 8, 16],
        [-14, -4, 24],
        [16, 0, 20],
        [40, 9, 14],
      ]) {
        g.moveTo(x + (dx + q) * k, y + dy * k);
        g.arc(x + dx * k, y + dy * k, q * k, 0, 7);
      }
      g.rect(x - 40 * k, y + 4 * k, 80 * k, 19 * k);
      g.fill();
    });
    if (s.fog > 0.01)
      banks.forEach((p, i) => {
        const y = ((i + 0.5) / banks.length) * H,
          h = H * 0.2,
          L = g.createLinearGradient(0, y - h, 0, y + h);
        L.addColorStop(0, 'rgba(160,190,195,0)');
        L.addColorStop(0.5, 'rgba(160,190,195,.16)');
        L.addColorStop(1, 'rgba(160,190,195,0)');
        g.globalAlpha = s.fog * (0.7 + 0.3 * Math.sin(clock * 0.25 + p.p));
        g.fillStyle = L;
        g.fillRect(0, y - h, W, h * 2);
      });
    const lean = 0.08 + s.wind * 0.5;
    if (s.rain > 0.01) {
      g.globalAlpha = 0.34 * Math.min(1, s.rain * 1.6);
      g.strokeStyle = '#a9d2e2';
      g.lineWidth = 1.2;
      g.beginPath();
      const n = Math.round(drops.length * s.rain * Math.min(1, W / 900));
      for (let i = 0; i < n; i++) {
        const p = drops[i],
          y = wrap(p.y * (H + 20) + fall * 170 * p.z, H + 20) - 20,
          x = wrap(p.x * (W + 60) + (y + 20) * lean, W + 60) - 30,
          l = 11 * p.z;
        g.moveTo(x, y);
        g.lineTo(x + l * lean, y + l);
      }
      g.stroke();
    }
    if (s.snow > 0.01) {
      g.globalAlpha = 0.5 * s.snow;
      g.fillStyle = '#d5e6ee';
      const n = Math.round(flakes.length * Math.min(1, W / 900));
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const p = flakes[i],
          y = wrap(p.y * (H + 8) + fall * 16 * p.z, H + 8) - 4,
          x = wrap(p.x * W + Math.sin(clock * 0.7 + p.p) * 9 + drift * 0.5, W);
        g.moveTo(x + 2, y);
        g.arc(x, y, 1.9 * p.z, 0, 7);
      }
      g.fill();
    }
    if (s.wind > 0.5) {
      g.strokeStyle = '#a9ccd4';
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      gusts.forEach(p => {
        const k = wrap(p.x + clock * 0.09 * p.z, 1),
          x = k * (W + 300) - 150,
          y = p.y * H,
          l = 90 * p.z;
        g.globalAlpha = (s.wind - 0.5) * 0.6 * Math.sin(k * Math.PI);
        g.beginPath();
        g.moveTo(x - l, y);
        g.bezierCurveTo(x - l * 0.5, y - 9, x, y + 8, x + l * 0.5, y - 2);
        g.stroke();
      });
    }
    g.globalAlpha = 1;
    if (dark) {
      g.fillStyle = 'rgba(4,14,18,.32)';
      g.fillRect(0, 0, W, H);
    }
    g.restore();
  }
  function paint() {
    const s = now(),
      H = parts.reduce((n, p) => n + p.el.offsetHeight, 0),
      dark = matchMedia('(prefers-color-scheme:dark)').matches
        ? document.documentElement.dataset.theme !== 'light'
        : document.documentElement.dataset.theme === 'dark';
    let y = 0;
    for (const p of parts) {
      const w = p.el.clientWidth,
        h = p.el.offsetHeight,
        d = Math.min(devicePixelRatio || 1, 2),
        y0 = y;
      y += h;
      if (!w || !h || p.el.getBoundingClientRect().bottom <= 0) continue;
      if (p.cv.width !== Math.round(w * d) || p.cv.height !== Math.round(h * d)) {
        p.cv.width = Math.round(w * d);
        p.cv.height = Math.round(h * d);
      }
      const g = p.cv.getContext('2d');
      g.setTransform(d, 0, 0, d, 0, 0);
      draw(g, s, w, H, y0, dark);
    }
  }
  function step(dt) {
    const s = now();
    clock += dt;
    t += dt;
    drift += dt * (3 + 42 * s.wind);
    fall += dt;
    if (t > hold) {
      from = now();
      to = pick();
      t = 0;
      hold = BLEND + rnd(14, 28);
    }
  }
  function frame(ms) {
    if (!on) return;
    requestAnimationFrame(frame);
    if (ms - last < 32) return;
    const dt = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    step(dt);
    paint();
  } // about 30 frames a second; browsers stop it in hidden tabs
  return {
    SCENES,
    paint,
    step,
    get name() {
      return name;
    },
    get on() {
      return on;
    },
    start(els, run) {
      parts = els.map(el => {
        const cv = document.createElement('canvas');
        cv.className = 'sky';
        cv.setAttribute('aria-hidden', 'true');
        el.prepend(cv);
        return { el, cv };
      });
      from = to = pick();
      hold = rnd(10, 20);
      on = false;
      const ro = new ResizeObserver(paint);
      els.forEach(e => ro.observe(e));
      new MutationObserver(paint).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
      matchMedia('(prefers-color-scheme:dark)').addEventListener('change', paint);
      paint();
      if (run) this.run(true);
    },
    run(v) {
      if (v === on) return;
      on = v;
      if (on) {
        last = performance.now();
        requestAnimationFrame(frame);
      }
    },
    show(n) {
      from = to = pick(n);
      t = 0;
      hold = 1e9;
      paint();
    }, // for tests: one fixed scene
  };
})();
