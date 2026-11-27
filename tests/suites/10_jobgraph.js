// Job graph from job.json files: the default final job, the path to it, side branches, and the counts on the arrows.
const {suite} = require('../lib/harness');
suite('10_jobgraph', async ({check, attempt, open, H, allJobs, jobFile, EXP}) => {
  const {p, close} = await open(); const h = H(p);
  await h.loadFiles(allJobs());
  await attempt('final-default', async () => { const v = await p.$eval('#finalSel', s => s.value); check('final-default', v === EXP.final, v); });
  await attempt('path', async () => { const c = await h.cards(); check('path', JSON.stringify(c) === JSON.stringify(EXP.path), c.join(',')); });
  await attempt('side-hidden', async () => { const c = await h.cards(); check('side-hidden', EXP.side.every(u => !c.includes(u)), c.join(',')); });
  await attempt('footnote', async () => { const t = await p.$eval('#paper svg text.footnote', t => t.textContent); check('footnote', t.startsWith(EXP.side.length + ' other jobs'), t); });
  for (const [edge, n] of Object.entries(EXP.edge_counts)) {
    const to = edge.split('>')[1];
    await attempt('flow/' + to, async () => { const t = await h.flowText(to); check('flow/' + to, t && t.replace(/,/g, '').includes(String(n)), t); });
  }
  // percent kept: J9 takes 912,455 of the 1,744,210 particles that went into J8
  await attempt('pct/J9', async () => { const t = await h.flowText('J9'); check('pct/J9', t && t.includes('(52.3%)'), t); });
  await attempt('stage/J10', async () => { const t = await h.cardText('J10'); check('stage/J10', t.startsWith('3D classification'), t); });
  await attempt('used-group', async () => { const t = await h.cardText('J10'); check('used-group', /class_0 512,004 ✓/.test(t), t); });
  await attempt('show-side', async () => { await p.check('#o-showSide'); const c = await h.cards(); check('show-side', EXP.side.every(u => c.includes(u)), c.join(',')); await p.uncheck('#o-showSide'); });
  await attempt('final-change', async () => { await p.selectOption('#finalSel', 'J8'); const c = await h.cards(); check('final-change', JSON.stringify(c) === JSON.stringify(EXP.path.slice(0, 8)), c.join(',')); await p.selectOption('#finalSel', EXP.final); });
  await close();
  // a parent whose job.json is missing is named, not silently dropped
  const o = await open(); const h2 = H(o.p);
  await h2.loadFiles(allJobs().filter(f => !f.includes('/J9/') && !f.includes('\\J9\\')));
  await attempt('missing-parent', async () => { const w = await h2.warnings(); check('missing-parent', w.some(t => t.startsWith('J9 is a parent')), w.join(' / ')); });
  await o.close();
});
