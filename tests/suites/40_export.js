// Exports: SVG and PNG downloads, and a project JSON that reopens to the same figure.
const {suite} = require('../lib/harness');
suite('40_export', async ({check, attempt, open, H, allJobs, syn}) => {
  const {p, close} = await open(); const h = H(p);
  await h.loadFiles(allJobs().concat([syn('J13_fsc.txt'), syn('J13_map_sharp.mrc'), syn('J7_2D_classes.png')]));
  const before = await h.svg();
  await attempt('svg', async () => { const d = await h.download('#saveSvg'); const s = d.buf.toString(); check('svg', /\.svg$/.test(d.name) && s.startsWith('<?xml') && (s.match(/class="card"/g) || []).length === 14, d.name); });
  await attempt('svg-width', async () => { await p.selectOption('#o-widthMM', '89'); const d = await h.download('#saveSvg'); const w = parseFloat(/width="([\d.]+)pt"/.exec(d.buf.toString())[1]); check('svg-width', Math.abs(w - 89 * 72 / 25.4) < 0.05, w); await p.selectOption('#o-widthMM', '183'); });
  await attempt('png', async () => { await p.selectOption('#o-dpi', '300'); const d = await h.download('#savePng'); const b = d.buf;
    const w = b.readUInt32BE(16); check('png', b.slice(1, 4).toString() === 'PNG' && Math.abs(w - Math.round(183 / 25.4 * 300)) <= 1, d.name + ' ' + w + 'px'); });
  await attempt('roundtrip', async () => { const d = await h.download('#projSave'); await p.click('#clearBtn');
    const empty = !(await p.$('#paper svg'));
    await p.setInputFiles('#projOpen', {name: 'p.json', mimeType: 'application/json', buffer: d.buf}); await p.waitForTimeout(300);
    const after = await h.svg(); check('roundtrip', empty && after === before, 'figure differs after reopening'); });
  await close();
});
