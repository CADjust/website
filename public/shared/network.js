// Shared parts of the CADjust site drafts: a small network drawn the way the add-in draws it in
// AutoCAD (its layers, colours, point symbols and sight line labels, docs/crtez.md), built up as
// the page scrolls; the add-in's ribbon with its own icons (autocad/Ui/RibbonIcons.cs) and
// captions (autocad/Ui/CadjustRibbon.cs); the scroll driver and the light/dark switch.
// Plain SVG and DOM, no library.
(function () {
  'use strict';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const HERE = (document.currentScript && document.currentScript.src.replace(/[^/]*$/, '')) || 'shared/';

  // The network, in drawing units, y downwards (north up). A new point carries the shift of its
  // approximate position from the adjusted one, and its confidence ellipse [a, b, azimuth of a in
  // degrees], as drawn with an ellipse scale. A sight line is [station, target, both ways].
  const NETWORK = {
    width: 1000,
    height: 620,
    reference: [
      { id: 'A1', x: 120, y: 500 }, { id: 'A2', x: 890, y: 105 },
      { id: 'A3', x: 150, y: 110 }, { id: 'A4', x: 875, y: 515 },
    ],
    added: [
      { id: 'N1', x: 335, y: 300, dx: -16, dy: 11, ellipse: [17, 9, 66] },
      { id: 'N2', x: 520, y: 190, dx: 12, dy: -14, ellipse: [14, 10, 115] },
      { id: 'N3', x: 655, y: 365, dx: 15, dy: 10, ellipse: [19, 8, 82] },
      { id: 'N4', x: 470, y: 455, dx: -11, dy: 14, ellipse: [15, 11, 130] },
      { id: 'N5', x: 730, y: 230, dx: 13, dy: -9, ellipse: [16, 7, 138] },
    ],
    sights: [
      ['N1', 'A3'], ['N1', 'A1'], ['N1', 'N2', true], ['N2', 'A3'], ['N2', 'N5', true], ['N5', 'A2'],
      ['N2', 'N3', true], ['N5', 'N3', true], ['N3', 'A4'], ['N1', 'N4', true], ['N4', 'A1'],
      ['N4', 'N3', true], ['N2', 'N4', true], ['N2', 'A2'], ['N5', 'A4'],
    ],
    types: 'DIR+HD',
    // The observation JAG3D flags, drawn again on CADJUST_GROSS_ERRORS with its label.
    flagged: { from: 'N4', to: 'N3', text: 'HD +15.0 (MDB 11.6)' },
    test: { id: 'TEST-1', x: 600, y: 560, ellipse: [24, 12, 75], sights: ['N4', 'N3', 'A4'] },
  };

  // Stages of the story, as parts of the scroll progress 0…1.
  const STAGES = {
    points: [0.04, 0.2], sights: [0.2, 0.42], adjust: [0.5, 0.72], flag: [0.74, 0.82], test: [0.86, 0.98],
  };

  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const part = (p, stage) => ease(clamp((p - stage[0]) / (stage[1] - stage[0])));
  // Item i of n gets its own window inside one stage, overlapping the next by half.
  function staggered(t, i, n, width = 0.45) {
    const start = n > 1 ? (i * (1 - width)) / (n - 1) : 0;
    return ease(clamp((t - start) / width));
  }

  function el(name, attrs, parent) {
    const node = document.createElementNS(SVG_NS, name);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }
  const f = (v) => v.toFixed(1);

  /** Draws the network into an empty <svg>. Returns { set(progress) }. Options: grid (step in
   *  drawing units, 0 = none), labels (point names and sight line labels), annotations (short
   *  captions of the stages), fit (preserveAspectRatio). */
  function drawNetwork(svg, options = {}) {
    const opt = Object.assign({ grid: 40, labels: true, annotations: false }, options);
    const N = NETWORK;
    svg.setAttribute('viewBox', `0 0 ${N.width} ${N.height}`);
    svg.setAttribute('preserveAspectRatio', opt.fit || 'xMidYMid meet');
    svg.style.overflow = 'visible';
    svg.classList.add('cj-drawing', 'cj-text');

    if (opt.grid) {
      const grid = el('g', { class: 'cj-grid' }, svg);
      // The grid reaches far past the network, so it fills any shape of screen.
      const [x0, x1, y0, y1] = [-2 * N.width, 3 * N.width, -2 * N.height, 3 * N.height];
      for (let x = x0; x <= x1; x += opt.grid) el('line', { x1: x, y1: y0, x2: x, y2: y1 }, grid);
      for (let y = y0; y <= y1; y += opt.grid) el('line', { x1: x0, y1: y, x2: x1, y2: y }, grid);
    }

    const at = {};
    N.reference.forEach((r) => (at[r.id] = { x: r.x, y: r.y }));
    N.added.forEach((a) => (at[a.id] = { x: a.x + a.dx, y: a.y + a.dy }));

    const sightLayer = el('g', {}, svg);
    const sightLabelLayer = el('g', {}, svg);
    const testLayer = el('g', {}, svg);
    const ellipseLayer = el('g', {}, svg);
    const pointLayer = el('g', {}, svg);
    const noteLayer = el('g', {}, svg);

    // A label sits in the middle, left of the line seen from the station, along the line (also
    // when that reads upside down), always station→target.
    const label = (text) => {
      const t = el('text', { class: 'cj-sight-label', 'text-anchor': 'middle' }, sightLabelLayer);
      t.textContent = text;
      return t;
    };
    const sights = N.sights.map(([a, b, both]) => ({
      a, b,
      path: el('path', { class: 'cj-sight', pathLength: 1 }, sightLayer),
      labels: opt.labels ? [[a, b, label(`${a}→${b} ${N.types}`)]].concat(both ? [[b, a, label(`${b}→${a} ${N.types}`)]] : []) : [],
    }));
    const flagPath = el('path', { class: 'cj-flag', pathLength: 1 }, sightLayer);
    const flagTag = el('text', { class: 'cj-flag-tag', 'text-anchor': 'middle' }, sightLabelLayer);
    flagTag.textContent = N.flagged.text;

    const ellipses = N.added.map((a) => ({ a, node: el('ellipse', { class: 'cj-ellipse', cx: 0, cy: 0 }, ellipseLayer) }));

    const refs = N.reference.map((r) => {
      const g = el('g', { class: 'cj-ref', transform: `translate(${r.x} ${r.y})` }, pointLayer);
      el('rect', { x: -6, y: -6, width: 12, height: 12 }, g);
      if (opt.labels) el('text', { x: 10, y: -9, class: 'cj-label' }, g).textContent = r.id;
      return g;
    });
    const news = N.added.map((a) => {
      const g = el('g', { class: 'cj-new' }, pointLayer);
      el('circle', { r: 6 }, g);
      if (opt.labels) el('text', { x: 10, y: -9, class: 'cj-label' }, g).textContent = a.id;
      return g;
    });

    // Test network: TEST- point, dashed test sight lines, test ellipse.
    const T = N.test;
    const testSights = T.sights.map((id) => ({ id, path: el('path', { class: 'cj-test-sight' }, testLayer) }));
    const testEllipse = el('ellipse', { class: 'cj-test-ellipse', cx: 0, cy: 0 }, testLayer);
    const testPoint = el('g', { class: 'cj-test-point', transform: `translate(${T.x} ${T.y})` }, testLayer);
    el('circle', { r: 6 }, testPoint);
    if (opt.labels) el('text', { x: 10, y: -9, class: 'cj-label' }, testPoint).textContent = T.id;

    const NOTES = [['approximate points', 'points'], ['sight lines', 'sights'],
      ['adjusted, point confidences', 'adjust'], ['gross error', 'flag'], ['test network', 'test']];
    const notes = opt.annotations ? NOTES.map(([text, stage], i) => {
      const t = el('text', { class: 'cj-note', x: 24, y: 36 }, noteLayer);
      t.textContent = text;
      const next = NOTES[i + 1] ? STAGES[NOTES[i + 1][1]][0] : 2;
      return { node: t, stage: STAGES[stage], next };
    }) : [];

    // The azimuth of the major semi-axis is from north to east; SVG turns from +x to +y (down).
    const rotation = (azimuth) => azimuth - 90;

    function placeLabel(text, from, to) {
      const a = at[from], b = at[to];
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      text.setAttribute('transform', `translate(${f((a.x + b.x) / 2)} ${f((a.y + b.y) / 2)}) rotate(${f(angle)}) translate(0 -3.5)`);
    }

    function set(p) {
      const shown = part(p, STAGES.points);
      const drawn = part(p, STAGES.sights);
      const adjust = part(p, STAGES.adjust);
      const flag = part(p, STAGES.flag);
      const test = part(p, STAGES.test);

      N.added.forEach((a) => {
        at[a.id].x = a.x + a.dx * (1 - adjust);
        at[a.id].y = a.y + a.dy * (1 - adjust);
      });

      const total = N.reference.length + N.added.length;
      refs.forEach((g, i) => (g.style.opacity = staggered(shown, i, total)));
      news.forEach((g, i) => {
        const pos = at[N.added[i].id];
        g.setAttribute('transform', `translate(${f(pos.x)} ${f(pos.y)})`);
        g.style.opacity = staggered(shown, N.reference.length + i, total);
      });

      const line = (a, b) => `M${f(at[a].x)} ${f(at[a].y)}L${f(at[b].x)} ${f(at[b].y)}`;
      sights.forEach((s, i) => {
        const t = staggered(drawn, i, sights.length, 0.3);
        s.path.setAttribute('d', line(s.a, s.b));
        s.path.style.strokeDashoffset = 1 - t;
        s.labels.forEach(([from, to, text]) => {
          placeLabel(text, from, to);
          text.style.opacity = clamp((t - 0.7) / 0.3);
        });
      });

      ellipses.forEach(({ a, node }) => {
        const pos = at[a.id];
        node.setAttribute('rx', f(a.ellipse[0] * adjust));
        node.setAttribute('ry', f(a.ellipse[1] * adjust));
        node.setAttribute('transform', `translate(${f(pos.x)} ${f(pos.y)}) rotate(${rotation(a.ellipse[2])})`);
        node.style.opacity = adjust;
      });

      const F = N.flagged;
      flagPath.setAttribute('d', line(F.from, F.to));
      flagPath.style.opacity = flag;
      flagPath.style.strokeDashoffset = 1 - flag;
      // The gross error label on the other side of the line from the sight line labels.
      const fa = at[F.from], fb = at[F.to];
      let angle = (Math.atan2(fb.y - fa.y, fb.x - fa.x) * 180) / Math.PI;
      if (angle > 90 || angle < -90) angle += 180;
      flagTag.setAttribute('transform', `translate(${f((fa.x + fb.x) / 2)} ${f((fa.y + fb.y) / 2)}) rotate(${f(angle)}) translate(0 15)`);
      flagTag.style.opacity = flag;

      testPoint.style.opacity = clamp(test * 3);
      testSights.forEach((s, i) => {
        const b = at[s.id];
        const t = staggered(clamp((test - 0.15) / 0.55), i, testSights.length);
        // A dashed line cannot be drawn with a dash offset; it grows from the test point instead.
        s.path.setAttribute('d', `M${T.x} ${T.y}L${f(T.x + (b.x - T.x) * t)} ${f(T.y + (b.y - T.y) * t)}`);
        s.path.style.opacity = t > 0 ? 1 : 0;
      });
      const grow = clamp((test - 0.7) / 0.3);
      testEllipse.setAttribute('rx', f(T.ellipse[0] * grow));
      testEllipse.setAttribute('ry', f(T.ellipse[1] * grow));
      testEllipse.setAttribute('transform', `translate(${T.x} ${T.y}) rotate(${rotation(T.ellipse[2])})`);
      testEllipse.style.opacity = grow;

      notes.forEach((n) => {
        n.node.style.opacity = part(p, n.stage) * (1 - part(p, [n.next, n.next + 0.04]));
      });
    }

    set(0);
    return { set };
  }

  // --- the ribbon icons: RibbonIcons.cs DRAWINGS, 24 × 24 grid, line 1.5 ---------------------
  // „shape colour data; …": p path, pf filled path, dA,B dashed path (dash A, gap B), c / cf
  // circle cx cy r, r rectangle x y w h radius, e ellipse cx cy rx ry angle.
  const LIST = 'p b M13 21H5V3h9l4 4v6; p b M14 3v4h4; p bl M7.5 16.5L10.5 10l3 6.5z';
  const DOCUMENT = 'p b M6 3h8l4 4v14H6z; p b M14 3v4h4';
  const LAYERS = 'p b M3 12.5l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5';
  const TABLE = 'p b M3 5h11v14H3zM3 10h11M3 14.5h11M8 5v14';
  const EYE = 'p b M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z';
  const CLOCK = 'p b M4.5 12a7.5 7.5 0 1 0 2.2-5.3; p b M4 3.5v4h4';
  const ICONS = {
    new_project: LIST + '; p gr M18.5 15v7M15 18.5h7',
    folder: 'p b M3 7a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z; p am M3 11.5h18',
    history: CLOCK + '; p bl M12 8v4.5l3 2',
    point: 'c or 12 12 7; cf or 12 12 1.6',
    sight_lines: 'p b M12 15.5l-4.5 6M12 15.5l4.5 6M12 15.5v6; r b 7.5 5 9 10.5 1.5; c b 12 9.5 2; p or M16.5 9.5l5.5-3M16.5 9.5l5.5 3',
    networks: 'p or M12 3.5l9 4.5-9 4.5L3 8z; ' + LAYERS,
    move_to_set: 'p b M10 4l7 3.5-7 3.5-7-3.5z; p b M3 12l7 3.5 3-1.5; p or M15 18.5h7M19 15.5l3 3-3 3',
    run_test: 'e or 12 12 9 4.5 -30; p b M12 9v6M9 12h6',
    compare: 'e b 7 12 3.5 7 0; e or 17 12 3.5 4.5 0; d1.5,2 b M12 3v18',
    restore_network: CLOCK + '; cf or 12 12 2.5',
    import_data: 'p b M3.5 14v5a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-5; p b M3.5 14H8l1.5 2.5h5L16 14h4.5; p gr M12 3v9.5M8.5 9L12 12.5 15.5 9',
    destroyed_point: 'c b 12 12 6; p rd M5 5l14 14M19 5L5 19',
    report: DOCUMENT + '; e bl 12 14.5 4 2.2 -30',
    results: 'p b M3 4.5h18v15H3z; p b M3 9.5h18M9 9.5v10; e bl 15 14.5 3.5 2 -30',
    requirements: 'd2,2 b M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0; e bl 12 12 6 3 -30; cf bl 12 12 1.4',
    target: 'c pk 12 12 6.5; p pk M12 7v10M7 12h10',
    element_point: 'd2,2 b M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0; c pk 12 12 3.5; p pk M12 9.5v5M9.5 12h5',
    elements: 'p b M10 6h10M10 12h10M10 18h10; p gr M3.5 6l1.5 1.5 2.5-3; p rd M4 10.5l3 3M7 10.5l-3 3; c b 5.5 18 1.5',
    field_auxiliary: 'c cy 12 12 5; cf cy 12 12 1.6',
    field_sets: 'p am M12 3.5l9 4.5-9 4.5L3 8z; ' + LAYERS,
    restore_field_points: CLOCK + '; cf am 12 12 2.5',
    import_points: TABLE + '; p gr M22 12h-6M18.5 9L15.5 12l3 3',
    export_points: TABLE + '; p bl M16 12h6M19 9l3 3-3 3',
    edit_point: 'c bl 9 15 5.5; cf bl 9 15 1.4; p b M14.5 9.5l5-5 2 2-5 5-2.6 0.6z',
    relative_pairs: 'c b 4.5 19.5 2.2; c b 19.5 4.5 2.2; d2,2 b M6.3 17.7l11.4-11.4; e bl 12 12 4.8 2.4 -45',
    refresh_points: 'p b M19.5 12a7.5 7.5 0 0 1-12.8 5.3M6.5 21v-3.8h3.8; p b M4.5 12a7.5 7.5 0 0 1 12.8-5.3M17.5 3v3.8h-3.8; cf gr 12 12 2.2',
    show_projects: EYE + '; c bl 12 12 3',
    hide_projects: EYE + '; p rd M4 4l16 16',
    merge: 'r b 2.5 3 6.5 6.5 1; r b 2.5 14.5 6.5 6.5 1; p b M9 6.25h1.5L15.5 12M9 17.75h1.5L15.5 12; r gr 15.5 6.5 6 11 1',
    symbols: 'c bl 7 7 3.5; r gr 13.5 3.5 7 7 0; p b M7 13l4 7.5H3z; p b M17 13.5l3.5 2v4l-3.5 2-3.5-2v-4z',
    settings: 'p b M4 8h16M4 16h16; cf bl 9 8 2.4; cf bl 15 16 2.4',
    report_problem: 'p b M4 4.5h16v11.5H11l-4.5 4v-4H4z; p rd M12 7.5v4; cf rd 12 13.8 1',
    support: 'p b M12 19.5s-7.5-4.6-7.5-10.2a4 4 0 0 1 7.5-2.2a4 4 0 0 1 7.5 2.2c0 5.6-7.5 10.2-7.5 10.2z',
  };

  function iconSvg(name) {
    const parts = ICONS[name].split(';').map((s) => s.trim()).filter(Boolean).map((t) => {
      const [shape, key] = t.split(' ', 2);
      const data = t.slice(shape.length + key.length + 2).trim();
      const colour = `var(--ic-${key})`;
      const filled = shape === 'pf' || shape === 'cf';
      const paint = filled ? `fill="${colour}" stroke="none"` : `stroke="${colour}"`;
      const n = data.split(/\s+/).map(Number);
      if (shape[0] === 'p') return `<path d="${data}" ${paint}/>`;
      if (shape[0] === 'd') {
        const [dash, gap] = shape.slice(1).split(',');
        return `<path d="${data}" ${paint} stroke-dasharray="${dash} ${gap}" stroke-linecap="butt"/>`;
      }
      if (shape[0] === 'c') return `<circle cx="${n[0]}" cy="${n[1]}" r="${n[2]}" ${paint}/>`;
      if (shape[0] === 'r') return `<rect x="${n[0]}" y="${n[1]}" width="${n[2]}" height="${n[3]}" rx="${n[4]}" ${paint}/>`;
      if (shape[0] === 'e') return `<ellipse cx="${n[0]}" cy="${n[1]}" rx="${n[2]}" ry="${n[3]}" transform="rotate(${n[4]} ${n[0]} ${n[1]})" ${paint}/>`;
      return '';
    });
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${parts.join('')}</svg>`;
  }

  // The JAG3D button shows JAG3D's own icon; in Test network it is recoloured to orange as
  // RibbonIcons.Recoloured does: pixel = k·red + w·white, w = (g + b) / 2, k = (r − w) / 190.
  function jag3dIcon(size, test) {
    const img = document.createElement('img');
    img.alt = '';
    img.width = img.height = size;
    const src = HERE + (size <= 16 ? 'jag3d-16.png' : 'jag3d-32.png');
    if (!test) { img.src = src; return img; }
    const source = new Image();
    const paint = () => {
      if (!source.complete || !source.naturalWidth) return;
      const hex = getComputedStyle(document.documentElement).getPropertyValue('--ic-or').trim().replace('#', '');
      const [cr, cg, cb] = [0, 2, 4].map((i) => parseInt(hex.substr(i, 2), 16));
      const canvas = document.createElement('canvas');
      canvas.width = source.naturalWidth; canvas.height = source.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        const w = (d[i + 1] + d[i + 2]) / 2, k = Math.max(0, (d[i] - w) / 190);
        d[i] = Math.min(255, Math.round(k * cr + w));
        d[i + 1] = Math.min(255, Math.round(k * cg + w));
        d[i + 2] = Math.min(255, Math.round(k * cb + w));
      }
      ctx.putImageData(pixels, 0, 0);
      img.src = canvas.toDataURL();
    };
    source.onload = paint;
    source.src = src;
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return img;
  }

  // The CADjust tab as AutoCAD shows it: panels in order, what each panel shows without opening
  // its drop-down part. Items: ['L' large | 'S' small, caption, command, icon, split],
  // ['C', caption, empty choice] for a list, ['stack', …items] for items one under another.
  const L = (caption, command, icon, split) => ['L', caption, command, icon, split];
  const S = (caption, command, icon, split) => ['S', caption, command, icon, split];
  const C = (caption, empty) => ['C', caption, empty];
  const stack = (...items) => ['stack', ...items];
  const RIBBON = [
    ['Project', true, [stack(C('Project', '(no project)'), S('New project', 'CADJUST_PROJECT_NEW', 'new_project'),
      S('Project folder…', 'CADJUST_PROJECT_FOLDER', 'folder'))]],
    ['Accuracy', false, [L('Req.', 'CADJUST_REQUIREMENTS', 'requirements')]],
    ['Field and adjust', false, [L('Import data…', 'CADJUST_IMPORT_DATA', 'import_data'),
      L('JAG3D', 'CADJUST_OPEN_JAG3D', 'jag3d'),
      stack(S('History…', 'CADJUST_PROJECT_HISTORY', 'history'), S('Destroyed', 'CADJUST_DESTROYED_POINT', 'destroyed_point', true))]],
    ['Test network', false, [L('New point', 'CADJUST_POINT', 'point', true), L('Sight lines', 'CADJUST_SIGHTLINES', 'sight_lines'),
      stack(C('Network', '(none)'), S('Networks…', 'CADJUST_NETWORKS', 'networks'), S('Move to set', 'CADJUST_SET_MOVE', 'move_to_set')),
      L('Run test', 'CADJUST_RUN_TEST', 'run_test'),
      stack(S('JAG3D', 'CADJUST_TEST_OPEN_JAG3D', 'jag3d_test'), S('Compare…', 'CADJUST_TEST_COMPARE', 'compare'),
        S('Restore…', 'CADJUST_TEST_NETWORK_RESTORE', 'restore_network'))]],
    ['Setting-out', false, [L('Target', 'CADJUST_TARGET', 'target'), L('Point', 'CADJUST_SETOUT_POINT', 'element_point', true),
      L('Elements…', 'CADJUST_SETOUT_ELEMENTS', 'elements')]],
    ['Report', false, [L('Results…', 'CADJUST_RESULTS', 'results'), L('Report…', 'CADJUST_REPORT', 'report')]],
    ['Field points', false, [L('Auxiliary', 'CADJUST_AUXILIARY_POINT', 'field_auxiliary', true),
      stack(C('Field set', '(none)'), S('Sets…', 'CADJUST_SETS', 'field_sets'), S('Restore points…', 'CADJUST_FIELD_POINTS_RESTORE', 'restore_field_points'))]],
    ['Points', false, [L('Edit', 'CADJUST_EDIT_POINT', 'edit_point'), L('Refresh', 'CADJUST_REFRESH_POINTS', 'refresh_points'),
      stack(S('Import points…', 'CADJUST_IMPORT_POINTS', 'import_points'), S('Export points…', 'CADJUST_EXPORT_POINTS', 'export_points'),
        S('Relative pairs', 'CADJUST_RELATIVE_PAIRS', 'relative_pairs'))]],
    ['Other projects', false, [stack(S('Show…', 'CADJUST_SHOW_PROJECT', 'show_projects'), S('Hide', 'CADJUST_HIDE_PROJECT', 'hide_projects'),
      S('Merge…', 'CADJUST_MERGE', 'merge'))]],
    ['Settings', true, [stack(S('Settings…', 'CADJUST_SETTINGS', 'settings'), S('Symbols…', 'CADJUST_SYMBOLS', 'symbols')),
      stack(S('Report a problem…', 'CADJUST_REPORT_PROBLEM', 'report_problem'), S('Support', 'CADJUST_SUPPORT', 'support'))]],
  ];

  /** Fills a container with the ribbon. Returns { press(commands) } that lights the buttons whose
   *  command is in the list. */
  function drawRibbon(container) {
    container.classList.add('cj-ribbon');
    const tabs = document.createElement('div');
    tabs.className = 'cj-ribbon-tabs';
    tabs.innerHTML = '<span class="cj-ribbon-tab is-on">CADjust</span>';
    const body = document.createElement('div');
    body.className = 'cj-ribbon-body';
    const buttons = {};

    function item(spec) {
      const [kind] = spec;
      if (kind === 'stack') {
        const column = document.createElement('div');
        column.className = 'cj-stack';
        spec.slice(1).forEach((s) => column.appendChild(item(s)));
        return column;
      }
      if (kind === 'C') {
        const combo = document.createElement('div');
        combo.className = 'cj-combo';
        combo.innerHTML = `<span>${spec[1]}</span><span class="cj-combo-box">${spec[2]}</span>`;
        return combo;
      }
      const [, caption, command, icon, split] = spec;
      const large = kind === 'L';
      const b = document.createElement('span');
      b.className = 'cj-btn ' + (large ? 'is-large' : 'is-small') + (split ? ' is-split' : '');
      if (icon === 'jag3d' || icon === 'jag3d_test') b.appendChild(jag3dIcon(large ? 32 : 16, icon === 'jag3d_test'));
      else b.insertAdjacentHTML('beforeend', iconSvg(icon));
      const text = document.createElement('span');
      text.textContent = caption;
      b.appendChild(text);
      buttons[command] = b;
      return b;
    }

    RIBBON.forEach(([title, more, items]) => {
      const panel = document.createElement('div');
      panel.className = 'cj-panel';
      const row = document.createElement('div');
      row.className = 'cj-panel-row';
      items.forEach((s) => row.appendChild(item(s)));
      const label = document.createElement('div');
      label.className = 'cj-panel-title' + (more ? ' has-more' : '');
      label.textContent = title;
      panel.append(row, label);
      body.appendChild(panel);
    });
    container.replaceChildren(tabs, body);
    return {
      press(commands) {
        const list = commands ? commands.split(/\s+/) : [];
        for (const c in buttons) buttons[c].classList.toggle('is-pressed', list.includes(c));
        // On a narrow ribbon, slide it so the lit button is in view.
        const lit = list.map((c) => buttons[c]).filter(Boolean);
        if (lit.length) {
          const box = body.getBoundingClientRect();
          const rects = lit.map((b) => b.getBoundingClientRect());
          const left = Math.min(...rects.map((r) => r.left)) - box.left + body.scrollLeft;
          const right = Math.max(...rects.map((r) => r.right)) - box.left + body.scrollLeft;
          if (left < body.scrollLeft || right > body.scrollLeft + body.clientWidth)
            body.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' });
        }
      },
    };
  }

  // --- scroll driver: sections carry data-p (drawing progress) and optional data-cmd ----------
  function driveByScroll(sections, onChange) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ticking = false;
    function update() {
      ticking = false;
      const mid = innerHeight * 0.55;
      const centres = sections.map((s) => { const r = s.getBoundingClientRect(); return r.top + r.height / 2; });
      let i = 0;
      while (i < sections.length - 1 && centres[i + 1] <= mid) i++;
      const p0 = +sections[i].dataset.p;
      let p = p0;
      if (i < sections.length - 1) {
        const t = clamp((mid - centres[i]) / (centres[i + 1] - centres[i]));
        p = p0 + (+sections[i + 1].dataset.p - p0) * t;
      }
      let nearest = 0;
      centres.forEach((c, k) => { if (Math.abs(c - mid) < Math.abs(centres[nearest] - mid)) nearest = k; });
      onChange(reduce ? 1 : p, sections[nearest], nearest);
    }
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  }

  // --- light / dark: ?theme= first, then the saved choice, then the system ---------------------
  function initTheme(button) {
    const root = document.documentElement;
    const asked = new URLSearchParams(location.search).get('theme');
    const saved = localStorage.getItem('cadjust-theme');
    const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const apply = (t) => { root.dataset.theme = t; if (button) button.setAttribute('aria-label', t === 'dark' ? 'Light theme' : 'Dark theme'); };
    apply(asked || saved || system);
    if (button) button.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('cadjust-theme', next);
      apply(next);
    });
  }

  window.CADjustSite = { drawNetwork, drawRibbon, driveByScroll, initTheme, NETWORK, STAGES };
})();
