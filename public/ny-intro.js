// New Year intro over the home page. It plays by itself; scrolling then lifts the cards over it while it
// fades and the ribbon comes out of a fog — all in step with the scroll, nothing moves on its own.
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
    bursts: [...svg.querySelectorAll('.ny-burst')].map((g) => ({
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

  function render(s) {                            // s = seconds since the start
    for (const st of stages) {
      st.bursts.forEach((b, i) => {
        const a = BURST.first + i * BURST.every, t = span(s, a, a + BURST.length);
        scale(b.station, span(t, 0, 0.25));
        const r = ease(span(t, 0.1, 0.7));
        b.rays.forEach((ray) => (ray.style.strokeDashoffset = 1 - r));
        b.tips.forEach((tip, k) => scale(tip, span(t, 0.55 + (k % 4) * 0.05, 0.95)));
      });
      st.conf.forEach((c) => (c.n.style.opacity = s > c.t ? c.o * span(s, c.t, c.t + 0.2) : 0));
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
  function fit() {
    const A = innerWidth / innerHeight;
    for (const svg of svgs) {
      const W = +svg.dataset.w, H = +svg.dataset.h;
      let dx = 0, dy = 0;
      if (A > W / H) dx = (H * A - W) / 2; else dy = (W / A - H) / 2;
      svg.setAttribute('viewBox', `${(-dx).toFixed(1)} ${(-dy).toFixed(1)} ${(W + 2 * dx).toFixed(1)} ${(H + 2 * dy).toFixed(1)}`);
      for (const g of svg.querySelectorAll('.ny-burst')) {
        g.setAttribute('transform', `translate(${(+g.dataset.sx * dx * 0.75).toFixed(1)} ${(+g.dataset.sy * dy * 0.75).toFixed(1)})`);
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
  const fixed = new URLSearchParams(location.search).get('ny');   // ?ny=0..1 shows one moment (for checking)
  if (fixed !== null) { render(+fixed * END); if (+fixed >= 1) box.classList.add('ny-done'); return; }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  // The clock starts on the first frame the browser really paints: a page opened in a background tab, or
  // still busy loading, would otherwise show the fireworks already over.
  let frame = 0;
  function play() {
    cancelAnimationFrame(frame);
    box.classList.remove('ny-done');
    render(0);
    let start = null;
    frame = requestAnimationFrame(function tick(now) {
      if (start === null) start = now;
      const s = (now - start) / 1000;
      if (s >= END) { finish(); return; }
      render(s);
      frame = requestAnimationFrame(tick);
    });
  }
  play();
  addEventListener('pageshow', (e) => { if (e.persisted && scrollY < space.offsetHeight) play(); });
})();
