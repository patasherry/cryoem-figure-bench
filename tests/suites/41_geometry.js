// Geometry of the exported SVG: no clipped text, no overlapping cards, and synthetic layout faults are caught.
const {suite, fits, overlaps} = require('../lib/harness');
const pairHits = cards => {
  const hits = [];
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    if (overlaps(cards[i], cards[j])) hits.push(cards[i].job + 'x' + cards[j].job);
  }
  return hits;
};
suite('41_geometry', async ({check, attempt, open, H, syn}) => {
  const {p, errs, close} = await open(); const h = H(p);
  await h.example();
  let svg = '', m = null;
  await attempt('example-export', async () => {
    svg = await h.exportSvg();
    m = await h.svgBoxes(svg, 'g.fsc');
    const ok = svg.startsWith('<?xml') && /<svg\b[\s\S]*<\/svg>\s*$/.test(svg) && m.root.w > 100 && m.root.h > 100 &&
      m.cards.length === 15 && m.cards[0].job === 'J1' && m.cards[14].job === 'fit' &&
      m.texts.length > 50 && m.texts.some(t => t.cls === 'flow' && t.job === 'J9') && m.box && m.box.w > 20;
    check('example-export', ok, 'cards=' + (m && m.cards.length) + ' texts=' + (m && m.texts.length));
  });
  await attempt('example-no-clip', async () => {
    const cardsIn = m.cards.every(c => fits(c, m.root, 2));
    check('example-no-clip', m.clipped.length === 0 && cardsIn, 'clipped: ' + m.clipped.join(' | '));
  });
  await attempt('example-no-overlap', async () => {
    const hits = pairHits(m.cards);
    const ordered = m.cards.every((c, i) => i === 0 || c.y >= m.cards[i - 1].bottom);
    check('example-no-overlap', hits.length === 0 && ordered, hits.join(', '));
  });
  await attempt('catch-card-overlap', async () => {
    const bad = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="220pt" viewBox="0 0 200 220">' +
      '<g class="card" data-job="J1"><rect x="10" y="10" width="120" height="50"/></g>' +
      '<g class="card" data-job="J2"><rect x="20" y="35" width="120" height="50"/></g>' +
      '<g class="card" data-job="J3"><rect x="20" y="85" width="120" height="50"/></g>' +
      '<g class="card" data-job="J4"><rect x="10" y="150" width="120" height="50"/></g></svg>';
    const mb = await h.svgBoxes(bad);
    const hits = pairHits(mb.cards);
    check('catch-card-overlap', mb.cards.length === 4 && hits.length === 1 && hits[0] === 'J1xJ2', hits.join(', '));
  });
  await attempt('catch-clipped-root', async () => {
    const bad = '<svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="100pt" viewBox="0 0 200 100" font-family="Arial">' +
      '<text x="20" y="40" font-size="10">inside-ok</text>' +
      '<text x="-35" y="40" font-size="10">escaped-left</text>' +
      '<text x="20" y="125" font-size="10">escaped-bottom</text></svg>';
    const mc = await h.svgBoxes(bad);
    const ok = mc.clipped.includes('escaped-left') && mc.clipped.includes('escaped-bottom') && !mc.clipped.includes('inside-ok');
    check('catch-clipped-root', ok, mc.clipped.join(' | '));
  });
  await attempt('catch-clipped-card', async () => {
    const bad = '<svg xmlns="http://www.w3.org/2000/svg" width="320pt" height="120pt" viewBox="0 0 320 120" font-family="Arial">' +
      '<g class="card" data-job="J1"><rect x="10" y="10" width="60" height="40"/><rect x="10" y="10" width="5" height="40"/>' +
      '<text x="16" y="25" font-size="8">fits</text>' +
      '<text x="16" y="40" font-size="10">overflows-card-rect-while-inside-root</text></g></svg>';
    const md = await h.svgBoxes(bad);
    const over = md.texts.find(t => t.t === 'overflows-card-rect-while-inside-root');
    const ok = md.clipped.includes('overflows-card-rect-while-inside-root') && !md.clipped.includes('fits') && over && fits(over, md.root, 2);
    check('catch-clipped-card', ok, md.clipped.join(' | '));
  });
  await attempt('ignore-nonrendered-text', async () => {
    const svgDefs = '<svg xmlns="http://www.w3.org/2000/svg" width="240pt" height="100pt" viewBox="0 0 240 100" font-family="Arial">' +
      '<defs><text id="tpl" x="10" y="20" font-size="10">tpl-in-defs</text></defs>' +
      '<clipPath id="cp"><text x="10" y="20" font-size="10">tpl-in-clip</text></clipPath>' +
      '<g class="card" data-job="J1"><rect x="20" y="20" width="120" height="50"/>' +
      '<defs><text x="25" y="35" font-size="10">card-defs-text</text></defs>' +
      '<text x="25" y="35" font-size="10" display="none">card-hidden-text</text>' +
      '<text x="25" y="35" font-size="0">card-zero-font</text>' +
      '<text x="28" y="45" font-size="10">visible-card-text</text></g>' +
      '<text x="-500" y="-500" font-size="10">visible-escaped</text></svg>';
    const mn = await h.svgBoxes(svgDefs);
    const names = mn.texts.map(t => t.t);
    const allPos = mn.texts.every(t => t.w > 0 && t.h > 0);
    const ok = allPos && JSON.stringify(names) === JSON.stringify(['visible-card-text', 'visible-escaped']) &&
      JSON.stringify(mn.clipped) === JSON.stringify(['visible-escaped']);
    check('ignore-nonrendered-text', ok, JSON.stringify({names, clipped: mn.clipped}));
  });
  await attempt('wrap-long-card-text', async () => {
    const title80 = 'Non-uniform Refinement of Full-Length Receptor Complex with Per-Particle Defocus';
    const unbroken = 'cryosparc_P14_J07_class2d_highres_subcomplex_iteration_040_selected_templates';
    const fitLong = 'Real-space refined atomic model fitted into sharpened transmembrane density map';
    const jbuf = doc => ({name: doc.uid + '_job.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc))});
    await p.click('#clearBtn');
    await p.selectOption('#o-widthMM', '89');
    await h.loadFiles([
      jbuf({uid: 'J1', type: 'import_movies', title: 'Import', status: 'completed', parents: [], input_slot_groups: [],
        output_result_groups: [{name: 'imported_movies', type: 'exposure', num_items: 4390, passthrough: false}], params_spec: {}}),
      jbuf({uid: 'J7', type: 'class_2D_new', title: unbroken, status: 'completed', parents: ['J1'],
        input_slot_groups: [{name: 'exposures', type: 'exposure', connections: [{job_uid: 'J1', group_name: 'imported_movies', type: 'exposure'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 512004, passthrough: false}],
        params_spec: {class2D_K: {value: 100}}}),
      jbuf({uid: 'J8', type: 'nonuniform_refine_new', title: title80, status: 'completed', parents: ['J7'],
        input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J7', group_name: 'particles', type: 'particle'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 512004, passthrough: false}],
        params_spec: {psize_A: {value: 0.83}, accel_kv: {value: 300}, total_dose_e_per_A2: {value: 52}, diameter: {value: 180}, box_size_pix: {value: 384}, refine_symmetry: {value: 'C2'}},
        note: 'global beam-tilt and per-particle defocus polish'}),
    ]);
    await h.loadFiles([syn('J7_2D_classes.png')]);
    await p.fill('#fitModel', '9SYN'); await p.press('#fitModel', 'Tab');
    await p.fill('#fitNote', fitLong); await p.press('#fitNote', 'Tab');
    const wSvg = await h.exportSvg();
    const mw = await h.svgBoxes(wSvg, 'g.card[data-job="J7"] image');
    const j7Texts = mw.texts.filter(t => t.job === 'J7' && t.cls !== 'flow');
    const j8Texts = mw.texts.filter(t => t.job === 'J8' && t.cls !== 'flow').map(t => t.t);
    const fitTexts = mw.texts.filter(t => t.job === 'fit' && t.cls !== 'flow').map(t => t.t);
    const allWords = title80.split(' ').every(w => j8Texts.some(t => t.includes(w)));
    const allParams = ['0.83 Å/px', '300 kV', '52 e⁻/Å²', 'Ø 180 Å', 'box 384 px', 'C2 symmetry', 'per-particle', 'polish'].every(w => j8Texts.join(' ').includes(w));
    const allFit = fitLong.split(' ').every(w => fitTexts.some(t => t.includes(w)));
    const unbrokenKept = j7Texts.map(t => t.t).join('').includes(unbroken);
    const noEllipsis = !wSvg.includes('…');
    const c1 = mw.cards.find(c => c.job === 'J1'), c8 = mw.cards.find(c => c.job === 'J8');
    const grew = c1 && c8 && c8.h > c1.h + 20 && j8Texts.length >= 5;
    const hits = pairHits(mw.cards);
    const ordered = mw.cards.every((c, i) => i === 0 || c.y >= mw.cards[i - 1].bottom);
    const cardsIn = mw.cards.every(c => fits(c, mw.root, 2));
    const f7 = await h.flowText('J7'), f8 = await h.flowText('J8');
    const gutter = mw.box && j7Texts.length ? +(mw.box.x - Math.max(...j7Texts.map(t => t.right))).toFixed(2) : -1;
    const ok = title80.length === 80 && allWords && allParams && allFit && unbrokenKept && noEllipsis && grew &&
      mw.clipped.length === 0 && cardsIn && hits.length === 0 && ordered && gutter >= 5 &&
      f7 === '4,390 micrographs' && f8 === '512,004 particles';
    check('wrap-long-card-text', ok, JSON.stringify({len: title80.length, allWords, allParams, allFit, unbrokenKept, noEllipsis, grew, clipped: mw.clipped, hits, gutter, f7, f8}));
  });
  check('no-errors', errs.length === 0, errs.join(' / '));
  await close();
});
