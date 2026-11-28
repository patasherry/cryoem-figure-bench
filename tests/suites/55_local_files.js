// Local files without a cryoSPARC server (no job.json), and atomic models (.pdb / .cif) on the Model fit card.
const fs = require('fs');
const {suite, near} = require('../lib/harness');
suite('55_local_files', async ({check, attempt, open, H, allJobs, syn, EXP}) => {
  const P = EXP.pdb;
  // 1. Standalone prefixed files + .pdb without any job.json
  let o = await open(), h = H(o.p);
  await h.loadFiles([syn('J7_2D_classes.png'), syn('J13_map_sharp.mrc'), syn('J13_fsc.txt'), syn('model_fit.pdb')]);
  await attempt('standalone-cards', async () => { const c = await h.cards(); check('standalone-cards', JSON.stringify(c) === JSON.stringify(['J7', 'J13', 'fit']), c.join(',')); });
  await attempt('standalone-map-params', async () => { const t = await h.cardText('J13'); check('standalone-map-params', t.includes(EXP.fsc_apix + ' Å/px') && t.includes('box ' + EXP.fsc_box + ' px'), t); });
  await attempt('standalone-fsc', async () => { const r = parseFloat(await h.text('#fscRes')); check('standalone-fsc', near(r, EXP.fsc_res_A[EXP.fsc_default], 0.006), r); });
  await attempt('pdb-card', async () => {
    const t = await h.cardText('fit');
    const ok = t.includes('Model: ' + P.id) && t.includes(P.chains.length + ' chains (' + P.chains.join(', ') + ')') &&
      t.includes(P.residues + ' residues') && t.includes(P.atoms + ' non-H atoms') &&
      t.includes('Ligands: ' + P.ligands.join(', ')) && t.includes('mean B ' + P.mean_b.toFixed(1) + ' Å²') &&
      t.includes('Map-model CC ' + P.cc.toFixed(2));
    check('pdb-card', ok, t);
  });
  await attempt('pdb-note', async () => { const t = await h.text('#pdbNote'); check('pdb-note', t.includes('model_fit.pdb') && t.includes(P.residues + ' residues') && t.includes(P.atoms + ' non-H atoms'), t); });
  await attempt('standalone-roundtrip', async () => {
    const before = await h.svg(), svgDl = await h.download('#saveSvg'), projDl = await h.download('#projSave');
    await o.p.click('#clearBtn');
    const empty = !(await o.p.$('#paper svg'));
    await o.p.setInputFiles('#projOpen', {name: 'standalone.json', mimeType: 'application/json', buffer: projDl.buf});
    await o.p.waitForTimeout(300);
    const after = await h.svg();
    check('standalone-roundtrip', empty && (svgDl.buf.toString().match(/class="card"/g) || []).length === 3 && after === before, 'roundtrip mismatch');
  });
  await o.close();

  // 2. Unprefixed .mrc + FSC .txt without job.json share one auto Refinement card and compute resolution
  o = await open(); h = H(o.p);
  await o.p.setInputFiles('#fileIn', [
    {name: 'refined_map.mrc', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J13_map_sharp.mrc'))},
    {name: 'refined_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
  ]);
  await o.p.waitForTimeout(250);
  await attempt('unprefixed-map-fsc', async () => {
    const c = await h.cards(), r = parseFloat(await h.text('#fscRes'));
    check('unprefixed-map-fsc', JSON.stringify(c) === JSON.stringify(['J1']) && near(r, EXP.fsc_res_A[EXP.fsc_default], 0.006), c.join(',') + ' res=' + r);
  });
  await o.close();

  // 3. Standalone mmCIF (.cif) alone with zero jobs draws the Model fit card with identical model statistics
  o = await open(); h = H(o.p);
  await h.loadFiles([syn('model_fit.cif')]);
  await attempt('cif-only', async () => {
    const c = await h.cards(), t = await h.cardText('fit'), svg = await h.svg();
    const hasArrow = /<line\b/.test(svg);
    const ok = JSON.stringify(c) === JSON.stringify(['fit']) && !hasArrow &&
      t.includes('Model: ' + P.id) && t.includes(P.chains.length + ' chains (' + P.chains.join(', ') + ')') &&
      t.includes(P.residues + ' residues') && t.includes(P.atoms + ' non-H atoms') &&
      t.includes('Ligands: ' + P.ligands.join(', ')) && t.includes('mean B ' + P.mean_b.toFixed(1) + ' Å²') &&
      t.includes('Map-model CC ' + P.cc.toFixed(2));
    check('cif-only', ok, c.join(',') + ' | ' + t);
  });
  await attempt('cif-svg-export', async () => { const d = await h.download('#saveSvg'); check('cif-svg-export', d.buf.toString().includes('data-job="fit"'), d.name); });
  await attempt('bad-pdb', async () => {
    await o.p.setInputFiles('#fileIn', {name: 'empty_model.pdb', mimeType: 'text/plain', buffer: Buffer.from('REMARK no coordinates here\nEND\n')});
    await o.p.waitForTimeout(200);
    const w = await h.warnings();
    check('bad-pdb', w.some(x => x.startsWith('empty_model.pdb has no readable atomic coordinates')), w.join(' / '));
  });
  await o.close();

  // 4. Uploading .pdb alongside a full job.json graph keeps every workflow card and adds the Model fit card
  o = await open(); h = H(o.p);
  await h.loadFiles(allJobs().concat([syn('model_fit.pdb')]));
  await attempt('with-jobgraph', async () => {
    const c = await h.cards(), t = await h.cardText('fit');
    check('with-jobgraph', JSON.stringify(c) === JSON.stringify(EXP.path.concat(['fit'])) && t.includes(P.residues + ' residues'), c.join(','));
  });
  await o.close();
});
