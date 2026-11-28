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
  check('no-errors', errs.length === 0, errs.join(' / '));
  await close();
});
