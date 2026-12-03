// Geometry of the exported SVG: no clipped text, no overlapping cards, and synthetic layout faults are caught.
const {suite, fits, overlaps} = require('../lib/harness');
const pairHits = cards => {
  const hits = [];
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    if (overlaps(cards[i], cards[j])) hits.push(cards[i].job + 'x' + cards[j].job);
  }
  return hits;
};
suite('41_geometry', async ({check, attempt, open, H}) => {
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
  await attempt('wide-rows-layout', async () => {
    if (!(await p.$('#o-layout'))) return check('wide-rows-layout', false, 'missing #o-layout');
    const fs = require('fs'), os = require('os'), path = require('path');
    const defVal = await p.$eval('#o-layout', e => e.value);
    const tallCards = await h.cards(), tallRes = await h.text('#fscRes'), tallJ13 = await h.cardText('J13');
    const tallFlows = await p.$$eval('#paper svg text.flow', ts => ts.map(t => [t.getAttribute('data-job'), t.textContent]));
    const checkWideSvg = async (svgStr, needFsc) => {
      const mw = await h.svgBoxes(svgStr, needFsc ? 'g.fsc' : null);
      const rows = [];
      mw.cards.forEach(c => {
        const last = rows[rows.length - 1];
        if (!last || Math.abs(c.y - last[0].y) >= 0.5) rows.push([c]);
        else last.push(c);
      });
      const errsW = [];
      if (!(rows.length >= 2 && rows[0].length >= 2)) errsW.push('rows=' + rows.map(r => r.length).join('+'));
      rows.forEach((r, ri) => {
        r.forEach((c, ci) => {
          if (Math.abs(c.y - r[0].y) >= 0.5) errsW.push('top:' + c.job);
          if (ci > 0 && !(c.x > r[ci - 1].right)) errsW.push('orderX:' + c.job);
        });
        if (ri > 0) {
          const prevBot = Math.max(...rows[ri - 1].map(c => c.bottom));
          if (!(r[0].y > prevBot)) errsW.push('orderY:row' + ri);
        }
      });
      const hits = pairHits(mw.cards);
      if (hits.length) errsW.push('overlap:' + hits.join(','));
      if (!mw.cards.every(c => fits(c, mw.root, 2))) errsW.push('card-out-of-root');
      if (mw.clipped.length) errsW.push('clipped:' + mw.clipped.join('|'));
      if (needFsc) {
        const j13 = mw.cards.find(c => c.job === 'J13');
        if (!(mw.box && j13 && fits(mw.box, j13, 2))) errsW.push('fsc-outside-J13');
      }
      const flows = mw.texts.filter(t => t.cls === 'flow');
      if (flows.length < 12) errsW.push('flows=' + flows.length);
      flows.forEach(t => {
        if (mw.cards.some(c => overlaps(t, c))) errsW.push('flow-hits-card:' + t.job);
        const idx = mw.cards.findIndex(c => c.job === t.job);
        if (idx <= 0) { errsW.push('flow-idx:' + t.job); return; }
        const prev = mw.cards[idx - 1], curr = mw.cards[idx];
        if (Math.abs(prev.y - curr.y) < 0.5) {
          if (!(t.x >= prev.right - 1 && t.right <= curr.x + 1 && t.y >= prev.y - 1 && t.bottom <= Math.min(prev.bottom, curr.bottom) + 1)) errsW.push('flow-h-between:' + t.job);
        } else {
          const cx = (t.x + t.right) / 2;
          if (!(t.y >= prev.bottom - 1 && t.bottom <= curr.y + 1 && cx > curr.right && cx < prev.x)) errsW.push('flow-wrap-between:' + t.job);
        }
      });
      return errsW;
    };
    await p.selectOption('#o-layout', 'wide');
    const savedOpt = JSON.parse(await p.evaluate(() => localStorage.getItem('cfb-opt') || '{}'));
    const wideCards = await h.cards(), wideRes = await h.text('#fscRes'), wideJ13 = await h.cardText('J13');
    const wideFlows = await p.$$eval('#paper svg text.flow', ts => ts.map(t => [t.getAttribute('data-job'), t.textContent]));
    const e183 = await checkWideSvg(await h.exportSvg(), true);
    await p.selectOption('#o-widthMM', '89');
    const e89 = await checkWideSvg(await h.exportSvg(), true);
    const {allJobs, syn} = require('../lib/harness');
    await h.loadFiles(allJobs().concat([syn('J7_2D_classes.png'), syn('J13_fsc.txt'), syn('J13_map_sharp.mrc'), syn('chimerax_final_fit.png')]));
    const em89 = await checkWideSvg(await h.exportSvg(), true);
    await p.selectOption('#o-widthMM', '183');
    const svgMedia183 = await h.exportSvg();
    const em183 = await checkWideSvg(svgMedia183, true);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfb-wide-'));
    let rtOk = false;
    try {
      const pj = path.join(tmpDir, 'wide-proj.json');
      fs.writeFileSync(pj, (await h.download('#projSave')).buf);
      await p.click('#clearBtn');
      await p.selectOption('#o-layout', 'tall');
      await p.setInputFiles('#projOpen', pj);
      await p.waitForSelector('#paper svg');
      const rtLayout = await p.$eval('#o-layout', e => e.value);
      const ert = await checkWideSvg(await h.exportSvg(), true);
      rtOk = rtLayout === 'wide' && ert.length === 0;
    } finally { fs.rmSync(tmpDir, {recursive: true, force: true}); }
    const allErrs = [].concat(e183, e89, em89, em183);
    const ok = defVal === 'tall' && savedOpt.layout === 'wide' &&
      JSON.stringify(wideCards) === JSON.stringify(tallCards) &&
      JSON.stringify(wideFlows) === JSON.stringify(tallFlows) &&
      wideRes === tallRes && wideJ13.includes('Resolution 2.64 Å') && tallJ13.includes('Resolution 2.64 Å') &&
      allErrs.length === 0 && rtOk;
    check('wide-rows-layout', ok, JSON.stringify({defVal, savedLayout: savedOpt.layout, wideRes, rtOk, allErrs}));
  });
  check('no-errors', errs.length === 0, errs.join(' / '));
  await close();
});
