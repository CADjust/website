// New Year intro over the home page. It plays by itself; scrolling then lifts the cards over it while it
// fades and the ribbon comes out of a fog — all in step with the scroll, nothing moves on its own.
// As soon as the first fireworks are out the greeting lives on, while 2027 is still being written:
// fireworks go out and burst again elsewhere, confetti twinkles.
(function () {
  const box = document.getElementById('ny');
  const space = document.querySelector('.ny-space');
  if (!box || !space) return;
  const bars = [...document.querySelectorAll('.titlebar, #ribbon, .cmdline')];
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const span = (x, a, b) => clamp((x - a) / (b - a));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const pop = (t) => (t <= 0 ? 0 : t < 0.7 ? 1.25 * ease(t / 0.7) : 1.25 - 0.25 * ((t - 0.7) / 0.3));
  function scale(node, t) {
    node.style.opacity = t > 0 ? Math.min(1, t * 3) : 0;
    node.style.transform = `scale(${pop(t)})`;
  }

  // Timeline in seconds: quick fireworks, then the greeting, then 2027 written slowly, digit by digit.
  const BURST = { first: 0.05, every: 0.28, length: 0.6 };
  const CONFETTI = 2.6;                           // confetti appears over the first 2.6 s
  const GREETING = [1.8, 2.4];
  const DIGIT = { first: 2.3, every: 0.75, length: 0.95 };
  const SIGNATURE = [5.4, 5.9];
  const END = SIGNATURE[1];

  const stages = [...box.querySelectorAll('.ny-stage')].map((svg) => ({
    svg,
    keep: svg.dataset.keep.split(';').map((b) => b.split(' ').map(Number)),   // the greeting's own area
    bursts: [...svg.querySelectorAll('.ny-burst')].map((g) => ({
      g, cx: +g.dataset.cx, cy: +g.dataset.cy, r: +g.dataset.r, x: +g.dataset.cx, y: +g.dataset.cy,
      station: g.querySelector('.ny-station'),
      rays: [...g.querySelectorAll('.ny-ray')],
      tips: [...g.querySelectorAll(':scope > .ny-pop')],
    })),
    conf: [...svg.querySelectorAll('.ny-conf')].map((n) => ({ n, t: +n.dataset.t * CONFETTI, o: +n.dataset.o })),
    hny: svg.querySelector('.ny-hny'),
    digits: [...svg.querySelectorAll('.ny-digit')].map((g) => ({
      trace: g.querySelector('.ny-trace'),
      vx: [...g.querySelectorAll('.ny-vx')].map((v) => ({ f: +v.dataset.f, pops: [...v.querySelectorAll('.ny-pop')] })),
    })),
    sig: svg.querySelector('.ny-sig'),
  }));

  // The symbols of JAG3D's four kinds of network points as the program draws them (PointStyles:
  // reference = square, stochastic = square with ×, datum = hexagon, new = circle; half size r), each with
  // its centre dot. A firework takes one at its centre and another each time it bursts again.
  const SHAPES = {
    square: (r) => `<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}"/>`,
    crossed_square: (r) => `<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}"/><path d="M${-r} ${-r}L${r} ${r}M${-r} ${r}L${r} ${-r}"/>`,
    hexagon: (r) => `<polygon points="${[0, 1, 2, 3, 4, 5].map((i) => `${(r * Math.cos(i * Math.PI / 3)).toFixed(2)},${(r * Math.sin(i * Math.PI / 3)).toFixed(2)}`).join(' ')}"/>`,
    circle: (r) => `<circle r="${r}"/>`,
  };
  const SHAPE_NAMES = Object.keys(SHAPES);
  function nextSymbol(st, b) {                    // another kind, the one the other fireworks show least
    const count = (n) => st.bursts.filter((o) => o !== b && o.shape === n).length;
    const others = SHAPE_NAMES.filter((n) => n !== b.shape);
    const least = Math.min(...others.map(count));
    const pick = others.filter((n) => count(n) === least);
    return pick[Math.floor(Math.random() * pick.length)];
  }
  function setSymbol(b, name) {
    b.shape = name;
    b.station.innerHTML = `<g transform="translate(${b.cx} ${b.cy})" fill="none" stroke="${b.colour}" stroke-width="2.2">` +
      SHAPES[name](8) + `<circle r="2" fill="${b.colour}" stroke="none"/></g>`;
  }
  stages.forEach((st) => st.bursts.forEach((b, i) => {
    b.colour = b.station.querySelector('rect').getAttribute('stroke');
    setSymbol(b, SHAPE_NAMES[i % SHAPE_NAMES.length]);
  }));

  function drawBurst(b, t) {                      // t = 0 nothing … 1 the whole firework
    scale(b.station, span(t, 0, 0.25));
    const r = ease(span(t, 0.1, 0.7));
    b.rays.forEach((ray) => (ray.style.strokeDashoffset = 1 - r));
    b.tips.forEach((tip, k) => scale(tip, span(t, 0.55 + (k % 4) * 0.05, 0.95)));
  }

  function render(s) {                            // s = seconds since the start
    for (const st of stages) {
      if (!alive) {                               // once alive, the fireworks and confetti are life's
        st.bursts.forEach((b, i) => {
          const a = BURST.first + i * BURST.every;
          drawBurst(b, span(s, a, a + BURST.length));
        });
        st.conf.forEach((c) => (c.n.style.opacity = s > c.t ? c.o * span(s, c.t, c.t + 0.2) : 0));
      }
      st.hny.style.opacity = span(s, GREETING[0], GREETING[1]);
      st.digits.forEach((d, i) => {
        const a = DIGIT.first + i * DIGIT.every, t = span(s, a, a + DIGIT.length);
        d.trace.style.strokeDashoffset = 1 - t;
        d.vx.forEach((v) => v.pops.forEach((n, k) => scale(n, span(t, v.f * 0.9 + k * 0.05, v.f * 0.9 + 0.25 + k * 0.05))));
      });
      st.sig.style.opacity = span(s, SIGNATURE[0], SIGNATURE[1]);
    }
  }

  // Fill the whole screen: the box of the layout grows to the screen's shape, the greeting stays in the
  // middle and the fireworks move out towards the edges of the wider (or taller) screen.
  const svgs = [...box.querySelectorAll('.ny-stage')];
  let alive = false;                              // true once the fireworks of the show are out and the greeting lives on
  function fit() {
    const A = innerWidth / innerHeight;
    for (const svg of svgs) {
      const W = +svg.dataset.w, H = +svg.dataset.h;
      let dx = 0, dy = 0;
      if (A > W / H) dx = (H * A - W) / 2; else dy = (W / A - H) / 2;
      svg.setAttribute('viewBox', `${(-dx).toFixed(1)} ${(-dy).toFixed(1)} ${(W + 2 * dx).toFixed(1)} ${(H + 2 * dy).toFixed(1)}`);
      if (alive) continue;                        // once alive, the fireworks choose their own places
      const st = stages.find((x) => x.svg === svg);
      for (const b of st.bursts) {
        const gx = +b.g.dataset.sx * dx * 0.75, gy = +b.g.dataset.sy * dy * 0.75;
        b.x = b.cx + gx; b.y = b.cy + gy;
        b.g.setAttribute('transform', `translate(${gx.toFixed(1)} ${gy.toFixed(1)})`);
      }
    }
    // the page's drawing grid: spacing and position of its lines on the screen
    const lines = [...document.querySelectorAll('#drawing .cj-grid line')];
    const xs = lines.filter((l) => l.getAttribute('x1') === l.getAttribute('x2')).slice(0, 2).map((l) => l.getBoundingClientRect().left);
    const ys = lines.filter((l) => l.getAttribute('y1') === l.getAttribute('y2')).slice(0, 2).map((l) => l.getBoundingClientRect().top);
    if (xs.length === 2 && ys.length === 2 && xs[1] - xs[0] > 2) {
      const s = xs[1] - xs[0], mod = (v) => ((v % s) + s) % s;
      box.style.setProperty('--gs', `${s.toFixed(2)}px`);
      box.style.setProperty('--gx', `${mod(xs[0]).toFixed(2)}px`);
      box.style.setProperty('--gy', `${mod(ys[0]).toFixed(2)}px`);
    }
  }
  addEventListener('resize', () => requestAnimationFrame(fit));
  fit();

  // Scroll: 0 = greeting only, 1 = the first card in its place, greeting gone, ribbon sharp.
  function follow() {
    const raw = clamp(scrollY / space.offsetHeight);
    const f = raw * raw * (3 - 2 * raw);          // smoothstep: fades start and end softly
    box.style.opacity = 1 - f;
    box.style.visibility = raw >= 1 ? 'hidden' : '';
    if (raw < 1) wake();                          // scrolled back to the greeting: let it live again
    for (const b of bars) {
      if (raw >= 1) { b.style.opacity = ''; b.style.filter = ''; continue; }
      b.style.opacity = f;
      b.style.filter = `blur(${(12 * (1 - f)).toFixed(1)}px)`;
    }
  }
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; follow(); }); } }, { passive: true });
  addEventListener('resize', follow);
  follow();

  function finish() { render(END); box.classList.add('ny-done'); }
  // The greeting starts to live when the last firework of the show is out and all confetti is there.
  const LIFE_START = Math.max(CONFETTI + 0.2,
    ...stages.map((st) => BURST.first + (st.bursts.length - 1) * BURST.every + BURST.length));

  // ---- the greeting lives on -------------------------------------------------------------------------
  const LIFE = { grow: 0.9, hold: [2.2, 4.8], fade: 0.9, first: [0.4, 3.2] };   // first: after a pause
  const rand = (a, b) => a + Math.random() * (b - a);
  const shown = (st) => getComputedStyle(st.svg).display !== 'none';
  function view(svg) { const [x, y, w, h] = svg.getAttribute('viewBox').split(' ').map(Number); return { x, y, w, h }; }
  function inKeep(st, x, y, m) { return st.keep.some(([x0, y0, x1, y1]) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m); }
  function freeSpot(st, b) {                      // on the screen, off the greeting, away from other fireworks
    const v = view(st.svg);
    for (let k = 0; k < 60; k++) {
      const x = rand(v.x + b.r, v.x + v.w - b.r), y = rand(v.y + b.r, v.y + v.h - b.r);
      if (inKeep(st, x, y, b.r)) continue;
      if (st.bursts.some((o) => o !== b && Math.hypot(o.x - x, o.y - y) < (o.r + b.r) * 0.9)) continue;
      return [x, y];
    }
    return [b.x, b.y];
  }
  function moveConfetti(st, c) {
    const v = view(st.svg);
    for (let k = 0; k < 30; k++) {
      const x = rand(v.x + 10, v.x + v.w - 10), y = rand(v.y + 10, v.y + v.h - 10);
      if (inKeep(st, x, y, 8)) continue;
      c.n.style.translate = `${(x - c.x0).toFixed(1)}px ${(y - c.y0).toFixed(1)}px`;
      return;
    }
  }

  // It only lives while the greeting is on the screen, and draws sparingly: fireworks at most 30 times a
  // second, the slow twinkle of the confetti 15 times, so a modest phone is not kept busy.
  let lifeFrame = 0, lifeRunning = false, lastDraw = 0, lastConfetti = 0;
  function startLife(now) {
    alive = true;
    const t0 = now / 1000;
    for (const st of stages) {
      // one after another, in a shuffled order, so they never go out all at once
      const order = st.bursts.map((_, i) => i).sort(() => Math.random() - 0.5);
      st.bursts.forEach((b, i) => { b.phase = 'hold'; b.at = t0; b.until = t0 + 0.3 + order[i] * 0.55 + rand(0, 0.3); });
      for (const c of st.conf) {
        if (c.x0 === undefined) { const bb = c.n.getBBox(); c.x0 = bb.x + bb.width / 2; c.y0 = bb.y + bb.height / 2; }
        c.period = rand(3, 8);
        c.start = t0 - c.period / 2;              // begins at its full brightness, as the show left it
        c.cycle = 0;
      }
    }
    runLife();
  }
  function runLife() {
    if (lifeRunning) return;
    lifeRunning = true;
    lifeFrame = requestAnimationFrame(function step(now) {
      if (box.style.visibility === 'hidden' || !box.isConnected) { lifeRunning = false; return; }
      if (now - lastDraw < 32) { lifeFrame = requestAnimationFrame(step); return; }
      lastDraw = now;
      const s = now / 1000, confetti = now - lastConfetti >= 64;
      if (confetti) lastConfetti = now;
      for (const st of stages) {
        if (!shown(st)) continue;
        for (const b of st.bursts) {
          if (b.phase === 'hold' && s >= b.until) { b.phase = 'fade'; b.at = s; }
          if (b.phase === 'fade') {
            const k = span(s, b.at, b.at + LIFE.fade);
            b.g.style.opacity = 1 - k;
            if (k >= 1) {
              [b.x, b.y] = freeSpot(st, b);
              setSymbol(b, nextSymbol(st, b));
              b.g.setAttribute('transform', `translate(${(b.x - b.cx).toFixed(1)} ${(b.y - b.cy).toFixed(1)})`);
              drawBurst(b, 0);
              b.g.style.opacity = 1;
              b.phase = 'grow'; b.at = s;
            }
          } else if (b.phase === 'grow') {
            const k = span(s, b.at, b.at + LIFE.grow);
            drawBurst(b, k);
            if (k >= 1) { b.phase = 'hold'; b.until = s + rand(...LIFE.hold); }
          }
        }
        if (confetti) for (const c of st.conf) {
          const x = (s - c.start) / c.period, cycle = Math.floor(x);
          if (cycle !== c.cycle) { c.cycle = cycle; moveConfetti(st, c); }   // dark at this moment: move it
          c.n.style.opacity = (c.o * (0.5 - 0.5 * Math.cos(2 * Math.PI * x))).toFixed(3);
        }
      }
      lifeFrame = requestAnimationFrame(step);
    });
  }
  function wake() {
    if (!alive || lifeRunning) return;
    const s = performance.now() / 1000;           // back after a pause: fireworks take turns again
    for (const st of stages) for (const b of st.bursts) if (b.phase === 'hold') b.until = s + rand(...LIFE.first);
    runLife();
  }
  const fixed = new URLSearchParams(location.search).get('ny');   // ?ny=0..1 shows one moment (for checking)
  if (fixed !== null) { render(+fixed * END); if (+fixed >= 1) box.classList.add('ny-done'); return; }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  // The clock starts on the first frame the browser really paints: a page opened in a background tab, or
  // still busy loading, would otherwise show the fireworks already over.
  let frame = 0;
  function play() {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(lifeFrame); lifeRunning = false; alive = false;
    for (const st of stages) {
      for (const b of st.bursts) b.g.style.opacity = '';
      for (const c of st.conf) c.n.style.translate = '';
    }
    fit();
    box.classList.remove('ny-done');
    render(0);
    let start = null;
    frame = requestAnimationFrame(function tick(now) {
      if (start === null) start = now;
      const s = (now - start) / 1000;
      if (!alive && s >= LIFE_START) startLife(now);
      if (s >= END) { finish(); return; }
      render(s);
      frame = requestAnimationFrame(tick);
    });
  }
  play();
  addEventListener('pageshow', (e) => { if (e.persisted && scrollY < space.offsetHeight) play(); });
})();
