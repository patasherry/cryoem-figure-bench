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

  // 5. Manual workflow step builder (+ Add step): build, attach local MRC+FSC+PDB, edit/delete, and round-trip without job.json
  o = await open(); h = H(o.p);
  await attempt('manual-steps-cards', async () => {
    await o.p.click('#stepToggle', {timeout: 3000});
    await o.p.selectOption('#stepStage', 'Import');
    await o.p.fill('#stepTitle', 'Import movies');
    await o.p.fill('#stepCount', '4812');
    await o.p.click('#stepAdd');

    await o.p.selectOption('#stepStage', 'Exposure curation');
    await o.p.fill('#stepTitle', 'Curate exposures');
    await o.p.fill('#stepCount', '4390');
    await o.p.click('#stepAdd');

    await o.p.selectOption('#stepStage', 'Refinement');
    await o.p.fill('#stepTitle', 'NU refinement');
    await o.p.fill('#stepCount', '512004');
    await o.p.fill('#stepParams', 'C2 symmetry');
    await o.p.click('#stepAdd');

    const c = await h.cards(), t1 = await h.cardText('J1'), f2 = await h.flowText('J2'), f3 = await h.flowText('J3'), t3 = await h.cardText('J3');
    const ok = JSON.stringify(c) === JSON.stringify(['J1', 'J2', 'J3']) &&
      t1.includes('4,812 micrographs') && f2 === '4,390 micrographs (91.2%)' &&
      f3 === '512,004 particles' && t3.includes('C2 symmetry');
    check('manual-steps-cards', ok, [c.join(','), t1, f2, f3, t3].join(' || '));
  });
  await attempt('manual-attach-files', async () => {
    await o.p.setInputFiles('#fileIn', [
      {name: 'refined_map.mrc', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J13_map_sharp.mrc'))},
      {name: 'refined_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: 'model_fit.pdb', mimeType: 'text/plain', buffer: fs.readFileSync(syn('model_fit.pdb'))},
    ]);
    await o.p.waitForTimeout(250);
    const c = await h.cards(), t3 = await h.cardText('J3'), tf = await h.cardText('fit');
    const ok = JSON.stringify(c) === JSON.stringify(['J1', 'J2', 'J3', 'fit']) &&
      t3.includes(EXP.fsc_apix + ' Å/px') && t3.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      tf.includes('Model: ' + P.id);
    check('manual-attach-files', ok, c.join(',') + ' | ' + t3);
  });
  await attempt('manual-edit-delete', async () => {
    await o.p.click('#jobList li[data-job="J2"]', {timeout: 3000});
    await o.p.fill('#stepCount', '4400');
    await o.p.click('#stepSave');
    const f2 = await h.flowText('J2');
    await o.p.selectOption('#stepStage', 'Post-processing');
    await o.p.fill('#stepTitle', 'Sharpen');
    await o.p.fill('#stepCount', '');
    await o.p.click('#stepAdd');
    const with4 = await h.cards();
    await o.p.click('#jobList li[data-job="J4"]');
    await o.p.click('#stepDel');
    const afterDel = await h.cards();
    check('manual-edit-delete', f2 === '4,400 micrographs (91.4%)' && with4.includes('J4') && JSON.stringify(afterDel) === JSON.stringify(['J1', 'J2', 'J3', 'fit']), f2 + ' | ' + afterDel.join(','));
  });
  await attempt('manual-roundtrip', async () => {
    const before = await h.svg(), projDl = await h.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'manual.json', mimeType: 'application/json', buffer: projDl.buf});
    await o.p.waitForTimeout(300);
    const after = await h.svg();
    check('manual-roundtrip', after === before && after.includes('4,400 micrographs (91.4%)') && after.includes('C2 symmetry'), 'manual workflow roundtrip mismatch');
  });
  await o.close();

  // 6. Edge cases: #stepUnit sync on auto/blank-count steps, Jxx_-prefixed files on manual steps, and #stepDel FSC cleanup
  o = await open(); h = H(o.p);
  await attempt('manual-unit-sync', async () => {
    await h.loadFiles([syn('J13_map_sharp.mrc')]);
    await o.p.click('#jobList li[data-job="J13"]', {timeout: 3000});
    const uAuto = await o.p.$eval('#stepUnit', s => s.value);
    await o.p.fill('#stepCount', '512004', {timeout: 3000});
    await o.p.click('#stepSave', {timeout: 3000});
    const tAuto = await h.cardText('J13');

    await o.p.click('#clearBtn');
    if (!(await o.p.$eval('#stepBox', d => d.open))) await o.p.click('#stepToggle', {timeout: 3000});
    await o.p.selectOption('#stepStage', 'Import');
    await o.p.fill('#stepTitle', 'Import movies');
    await o.p.fill('#stepCount', '1000');
    await o.p.click('#stepAdd');
    await o.p.selectOption('#stepStage', 'Refinement');
    await o.p.fill('#stepTitle', 'NU refinement');
    await o.p.fill('#stepCount', '');
    await o.p.click('#stepAdd');
    await o.p.click('#jobList li[data-job="J1"]');
    await o.p.click('#jobList li[data-job="J2"]');
    const uBlank = await o.p.$eval('#stepUnit', s => s.value);
    await o.p.fill('#stepCount', '50000');
    await o.p.click('#stepSave');
    const f2 = await h.flowText('J2');
    check('manual-unit-sync', uAuto === 'particle' && tAuto.includes('512,004 particles') && uBlank === 'particle' && f2 === '50,000 particles', [uAuto, tAuto, uBlank, f2].join(' | '));
  });
  await attempt('manual-prefixed-files', async () => {
    await o.p.click('#clearBtn');
    if (!(await o.p.$eval('#stepBox', d => d.open))) await o.p.click('#stepToggle', {timeout: 3000});
    await o.p.selectOption('#stepStage', 'Import');
    await o.p.fill('#stepTitle', 'Import movies');
    await o.p.fill('#stepCount', '4812');
    await o.p.click('#stepAdd');
    await o.p.selectOption('#stepStage', 'Exposure curation');
    await o.p.fill('#stepTitle', 'Curate exposures');
    await o.p.fill('#stepCount', '4390');
    await o.p.click('#stepAdd');
    await o.p.selectOption('#stepStage', 'Refinement');
    await o.p.fill('#stepTitle', 'NU refinement');
    await o.p.fill('#stepCount', '512004');
    await o.p.fill('#stepParams', 'C2 symmetry');
    await o.p.click('#stepAdd');

    await h.loadFiles([syn('J13_map_sharp.mrc'), syn('J13_fsc.txt'), syn('J7_2D_classes.png')]);
    const c = await h.cards(), t3 = await h.cardText('J3'), r = parseFloat(await h.text('#fscRes'));
    const imgSel = await o.p.$eval('#imgList select[data-img="0"]', s => s.value);
    const proj = JSON.parse((await h.download('#projSave')).buf.toString());
    const ok = JSON.stringify(c) === JSON.stringify(['J1', 'J2', 'J3']) &&
      t3.includes(EXP.fsc_apix + ' Å/px') && t3.includes('box ' + EXP.fsc_box + ' px') &&
      t3.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      near(r, EXP.fsc_res_A[EXP.fsc_default], 0.006) && imgSel === '' &&
      JSON.stringify(Object.keys(proj.maps)) === JSON.stringify(['J3']) && proj.images[0].job === '';
    check('manual-prefixed-files', ok, [c.join(','), t3, r, imgSel, Object.keys(proj.maps).join(','), proj.images[0].job].join(' | '));
  });
  await attempt('manual-delete-fsc', async () => {
    await o.p.click('#jobList li[data-job="J3"]', {timeout: 3000});
    await o.p.click('#stepDel', {timeout: 3000});
    const cAfter3 = await h.cards(), t1 = await h.cardText('J1'), t2 = await h.cardText('J2');
    const resAfter3 = await h.text('#fscRes'), noteAfter3 = await h.text('#fscNote');
    await o.p.click('#jobList li[data-job="J2"]');
    await o.p.click('#stepDel');
    await o.p.click('#jobList li[data-job="J1"]');
    await o.p.click('#stepDel');
    const noteEmpty = await h.text('#fscNote');
    const ok = JSON.stringify(cAfter3) === JSON.stringify(['J1', 'J2']) &&
      !t1.includes('Resolution') && !t2.includes('Resolution') &&
      resAfter3 === '–' && noteAfter3 === '' && noteEmpty === '' && !noteEmpty.includes('→ :');
    check('manual-delete-fsc', ok, [cAfter3.join(','), t1, resAfter3, noteAfter3, noteEmpty].join(' | '));
  });
  await o.close();
});
