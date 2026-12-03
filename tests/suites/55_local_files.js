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

  // 4b. Uploading unprefixed standalone .mrc + FSC + .png before a cryoSPARC job.json folder/batch reconciles auto J1 (#70)
  o = await open(); h = H(o.p);
  await attempt('standalone-before-jobgraph-reconciles', async () => {
    await o.p.setInputFiles('#fileIn', [
      {name: 'emd_map.map', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J13_map_sharp.mrc'))},
      {name: 'emd_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: 'emd_render.png', mimeType: 'image/png', buffer: fs.readFileSync(syn('J7_2D_classes.png'))},
    ]);
    await o.p.waitForTimeout(250);
    const preCards = await h.cards();

    // Now select the synthetic P1 project folder via #dirIn
    await o.p.setInputFiles('#dirIn', syn('P1'));
    await o.p.waitForTimeout(300);
    const fin = await o.p.$eval('#finalSel', s => s.value);
    const cards = await h.cards();
    const t1 = await h.cardText('J1'), t14 = await h.cardText('J14');
    const j1Fsc = await o.p.$$eval('#paper svg g.card[data-job="J1"] g.fsc', x => x.length);
    const j1Img = await o.p.$$eval('#paper svg g.card[data-job="J1"] image', x => x.length);
    const j14Fsc = await o.p.$$eval('#paper svg g.card[data-job="J14"] g.fsc', x => x.length);
    const imgSel = await o.p.$eval('#imgList select[data-img="0"]', s => s.value);
    const r = parseFloat(await h.text('#fscRes'));

    const ok = JSON.stringify(preCards) === JSON.stringify(['J1']) &&
      fin === EXP.final && JSON.stringify(cards) === JSON.stringify(EXP.path) &&
      j1Fsc === 0 && j1Img === 0 && !t1.includes('Resolution') &&
      j14Fsc === 1 && t14.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      near(r, EXP.fsc_res_A[EXP.fsc_default], 0.006) && imgSel === '' && o.errs.length === 0;
    check('standalone-before-jobgraph-reconciles', ok, JSON.stringify({preCards, fin, cards, t1, t14, j1Fsc, j1Img, j14Fsc, imgSel, r, errs: o.errs}));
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

  // 6b. Reordering manual/standalone steps (#stepUp / #stepDown) and templates_*.mrc 2D classification (#71)
  o = await open(); h = H(o.p);
  await attempt('manual-reorder-and-templates-mrc', async () => {
    // (a) Upload J13_map_sharp.mrc + J13_fsc.txt, add manual Import (4,812 micrographs), Move up -> ['J14', 'J13']
    await h.loadFiles([syn('J13_map_sharp.mrc'), syn('J13_fsc.txt')]);
    if (!(await o.p.$('#stepUp')) || !(await o.p.$('#stepDown'))) return check('manual-reorder-and-templates-mrc', false, 'missing #stepUp/#stepDown');
    await o.p.click('#stepToggle', {timeout: 2500});
    await o.p.selectOption('#stepStage', 'Import');
    await o.p.fill('#stepTitle', 'Import movies');
    await o.p.fill('#stepCount', '4812');
    await o.p.click('#stepAdd');
    const beforeUp = await h.cards();

    await o.p.click('#jobList li[data-job="J14"]');
    await o.p.click('#stepUp');
    const afterUp = await h.cards();
    const finUp = await o.p.$eval('#finalSel', s => s.value);
    const t14 = await h.cardText('J14'), t13 = await h.cardText('J13');
    const svgBefore = await h.svg(), projDl = await h.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'reordered.json', mimeType: 'application/json', buffer: projDl.buf});
    await o.p.waitForTimeout(300);
    const svgAfter = await h.svg(), cardsAfterRt = await h.cards();

    // Verify #stepDown moves J14 back down, and server DAGs hide #stepUp/#stepDown
    await o.p.click('#jobList li[data-job="J14"]');
    await o.p.click('#stepDown');
    const afterDown = await h.cards(), finDown = await o.p.$eval('#finalSel', s => s.value);

    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs());
    await o.p.click('#jobList li[data-job="J5"]');
    const srvHidden = await o.p.evaluate(() => document.getElementById('stepUp').hidden && document.getElementById('stepDown').hidden);

    // (b) In-memory templates_selected.mrc (box 32, 2.12 A/px) alongside refined_map.mrc (box 64, 1.06 A/px) + refined_fsc.txt
    const mkMrcHdr = (box, apix, nz = 12) => {
      const b = Buffer.alloc(1024);
      b.writeInt32LE(box, 0); b.writeInt32LE(box, 4); b.writeInt32LE(nz, 8); b.writeInt32LE(2, 12);
      b.writeInt32LE(box, 28); b.writeInt32LE(box, 32); b.writeInt32LE(nz, 36);
      b.writeFloatLE(box * apix, 40); b.writeFloatLE(box * apix, 44); b.writeFloatLE(nz * apix, 48);
      b.write('MAP ', 208, 'ascii'); b[212] = 0x44; b[213] = 0x44;
      return b;
    };
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#fileIn', [
      {name: 'refined_map.mrc', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J13_map_sharp.mrc'))},
      {name: 'refined_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: 'templates_selected.mrc', mimeType: 'application/octet-stream', buffer: mkMrcHdr(32, 2.12, 12)},
    ]);
    await o.p.waitForTimeout(250);
    const tplCards = await h.cards();
    const tRef = tplCards.includes('J1') ? await h.cardText('J1') : '';
    const tTpl = tplCards.includes('J2') ? await h.cardText('J2') : '';
    const rTpl = parseFloat(await h.text('#fscRes'));

    const resWant = 'Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å';
    const ok = JSON.stringify(beforeUp) === JSON.stringify(['J13', 'J14']) &&
      JSON.stringify(afterUp) === JSON.stringify(['J14', 'J13']) && finUp === 'J13' &&
      t14.includes('4,812 micrographs') &&
      t13.includes(EXP.fsc_apix + ' Å/px') && t13.includes('box ' + EXP.fsc_box + ' px') && t13.includes(resWant) &&
      svgAfter === svgBefore && JSON.stringify(cardsAfterRt) === JSON.stringify(['J14', 'J13']) &&
      JSON.stringify(afterDown) === JSON.stringify(['J13', 'J14']) && finDown === 'J14' && srvHidden &&
      JSON.stringify(tplCards) === JSON.stringify(['J1', 'J2']) &&
      tRef.startsWith('Refinement') && tRef.includes('1.06 Å/px') && tRef.includes('box 64 px') && tRef.includes(resWant) &&
      tTpl.startsWith('2D classification') && tTpl.includes('2.12 Å/px') && tTpl.includes('box 32 px') &&
      near(rTpl, EXP.fsc_res_A[EXP.fsc_default], 0.006) && o.errs.length === 0;
    check('manual-reorder-and-templates-mrc', ok, JSON.stringify({beforeUp, afterUp, finUp, t14, t13, sameSvg: svgAfter === svgBefore, afterDown, finDown, srvHidden, tplCards, tRef, tTpl, rTpl, errs: o.errs}));
  });
  await o.close();

  // 7. Appending manual steps (+ Add step) onto a loaded job.json workflow chains onto the final job and supports middle/tail delete
  o = await open(); h = H(o.p);
  await attempt('manual-hybrid-append', async () => {
    await h.loadFiles(allJobs().concat([syn('J13_map_sharp.mrc'), syn('J13_fsc.txt'), syn('model_fit.pdb')]));
    await o.p.click('#stepToggle', {timeout: 2500});
    await o.p.selectOption('#stepStage', 'Post-processing');
    await o.p.fill('#stepTitle', 'Local sharpening');
    await o.p.fill('#stepCount', '256002');
    await o.p.fill('#stepParams', 'local mask');
    await o.p.click('#stepAdd');

    await o.p.selectOption('#stepStage', 'Post-processing');
    await o.p.fill('#stepTitle', 'Local filter');
    await o.p.fill('#stepCount', '');
    await o.p.fill('#stepParams', 'B-factor');
    await o.p.click('#stepAdd');

    const wantFull = EXP.path.concat(['J17', 'J18', 'fit']);
    const cardsAdd = await h.cards();
    const flow9 = await h.flowText('J9'), flow17 = await h.flowText('J17'), flow18 = await h.flowText('J18');
    const card13 = await h.cardText('J13'), card17 = await h.cardText('J17'), card18 = await h.cardText('J18');
    const footAdd = await o.p.$eval('#paper svg text.footnote', t => t.textContent);
    const svgStr = (await h.download('#saveSvg')).buf.toString();
    const svgCards = [...svgStr.matchAll(/<g class="card" data-job="([^"]+)"/g)].map(m => m[1]);

    const beforeSvg = await h.svg(), projDl = await h.download('#projSave');
    const projObj = JSON.parse(projDl.buf.toString());
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'hybrid.json', mimeType: 'application/json', buffer: projDl.buf});
    await o.p.waitForTimeout(300);
    const afterSvg = await h.svg();

    await o.p.click('#jobList li[data-job="J17"]');
    await o.p.click('#stepDel');
    const cardsMid = await h.cards(), warnsMid = await h.warnings();

    await o.p.click('#jobList li[data-job="J18"]');
    await o.p.click('#stepDel');
    const cardsDel = await h.cards(), finDel = await o.p.$eval('#finalSel', s => s.value), warnsDel = await h.warnings();

    const ok = JSON.stringify(cardsAdd) === JSON.stringify(wantFull) &&
      svgStr.startsWith('<?xml') && JSON.stringify(svgCards) === JSON.stringify(wantFull) &&
      flow9 === '912,455 particles (52.3%)' &&
      flow17 === '256,002 particles (50.0%)' && flow18 === null &&
      card13.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      card17.includes('Local sharpening') && card17.includes('local mask') &&
      card18.includes('Local filter') && card18.includes('B-factor') &&
      footAdd.startsWith(EXP.side.length + ' other jobs not on the path to J18') &&
      projObj.schemaVersion === 1 && afterSvg === beforeSvg &&
      JSON.stringify(cardsMid) === JSON.stringify(EXP.path.concat(['J18', 'fit'])) && warnsMid.length === 0 &&
      JSON.stringify(cardsDel) === JSON.stringify(EXP.path.concat(['fit'])) &&
      finDel === EXP.final && warnsDel.length === 0 && o.errs.length === 0;
    check('manual-hybrid-append', ok, [cardsAdd.join(','), flow17, flow18, footAdd, cardsMid.join(','), cardsDel.join(','), finDel, warnsMid.join(';'), warnsDel.join(';')].join(' | '));
  });
  await o.close();

  // 8. Form selection/input hygiene on Add step & Clear, and .cs record cleanup on Delete
  o = await open(); h = H(o.p);
  await attempt('manual-form-and-cs-hygiene', async () => {
    await h.loadFiles([syn('J4_000_exposures_accepted.cs')]);
    await o.p.click('#jobList li[data-job="J4"]', {timeout: 2500});
    await o.p.click('#stepDel', {timeout: 2500});

    if (!(await o.p.$eval('#stepBox', d => d.open))) await o.p.click('#stepToggle', {timeout: 2500});
    await o.p.selectOption('#stepStage', 'Import');
    await o.p.fill('#stepTitle', 'Import movies');
    await o.p.fill('#stepCount', '4812');
    await o.p.click('#stepAdd');

    await o.p.selectOption('#stepStage', 'Exposure curation');
    await o.p.fill('#stepTitle', 'Curate exposures');
    await o.p.fill('#stepCount', '4390');
    await o.p.fill('#stepParams', 'ice < 1.05');
    await o.p.click('#stepAdd');

    await o.p.click('#jobList li[data-job="J2"]');
    const armedBeforeAdd = await o.p.evaluate(() => ({
      cur: document.querySelector('#jobList li.cur')?.dataset.job || '',
      saveHidden: document.getElementById('stepSave').hidden,
      saveText: document.getElementById('stepSave').textContent,
      delHidden: document.getElementById('stepDel').hidden,
    }));

    await o.p.selectOption('#stepStage', 'CTF estimation');
    await o.p.fill('#stepTitle', 'Patch CTF');
    await o.p.fill('#stepCount', '4390');
    await o.p.fill('#stepParams', '');
    await o.p.click('#stepAdd');

    const afterAdd = await o.p.evaluate(() => ({
      cur: document.querySelector('#jobList li.cur')?.dataset.job || '',
      saveHidden: document.getElementById('stepSave').hidden,
      delHidden: document.getElementById('stepDel').hidden,
      title: document.getElementById('stepTitle').value,
      count: document.getElementById('stepCount').value,
      params: document.getElementById('stepParams').value,
    }));

    await o.p.selectOption('#stepStage', 'Exposure curation');
    await o.p.fill('#stepTitle', 'Second curation');
    await o.p.fill('#stepCount', '4390');
    await o.p.fill('#stepParams', 'astig < 500');
    await o.p.click('#stepAdd');

    await o.p.click('#jobList li[data-job="J4"]');
    const warnsJ4 = await h.warnings();
    const detailJ4 = await h.text('#jobDetail');
    const proj = JSON.parse((await h.download('#projSave')).buf.toString());

    await o.p.click('#clearBtn');
    const afterClear = await o.p.evaluate(() => ({
      cur: document.querySelector('#jobList li.cur')?.dataset.job || '',
      saveHidden: document.getElementById('stepSave').hidden,
      delHidden: document.getElementById('stepDel').hidden,
      title: document.getElementById('stepTitle').value,
      count: document.getElementById('stepCount').value,
      params: document.getElementById('stepParams').value,
    }));

    const ok = armedBeforeAdd.cur === 'J2' && !armedBeforeAdd.saveHidden && armedBeforeAdd.saveText === 'Update J2' && !armedBeforeAdd.delHidden &&
      afterAdd.cur === '' && afterAdd.saveHidden && afterAdd.delHidden &&
      afterAdd.title === '' && afterAdd.count === '' && afterAdd.params === '' &&
      warnsJ4.length === 0 && !detailJ4.includes('J4_000_exposures_accepted.cs') && proj.cs.length === 0 &&
      afterClear.cur === '' && afterClear.saveHidden && afterClear.delHidden &&
      afterClear.title === '' && afterClear.count === '' && afterClear.params === '' && o.errs.length === 0;
    check('manual-form-and-cs-hygiene', ok, JSON.stringify({armedBeforeAdd, afterAdd, warnsJ4, detailJ4, csLen: proj.cs.length, afterClear}));
  });
  await o.close();

  // 9. Gzipped (.gz) EMDB map, FSC XML, and wwPDB mmCIF standalone uploads + unsupported upload warning (#69)
  o = await open(); h = H(o.p);
  await attempt('gzip-standalone-and-unsupported-warn', async () => {
    await h.loadFiles([syn('J13_map_sharp.mrc.gz'), syn('J13_fsc_corrected.xml.gz'), syn('model_fit.cif.gz')]);
    const c = await h.cards(), t13 = c.includes('J13') ? await h.cardText('J13') : '', tf = c.includes('fit') ? await h.cardText('fit') : '';
    const r = parseFloat(await h.text('#fscRes')), wGz = await h.warnings();
    const gzOk = JSON.stringify(c) === JSON.stringify(['J13', 'fit']) &&
      t13.includes(EXP.fsc_apix + ' Å/px') && t13.includes('box ' + EXP.fsc_box + ' px') &&
      near(r, EXP.fsc_res_A.fsc_noisesub, 0.006) &&
      tf.includes('Model: ' + P.id) && tf.includes(P.chains.length + ' chains (' + P.chains.join(', ') + ')') &&
      tf.includes(P.residues + ' residues') && tf.includes(P.atoms + ' non-H atoms') &&
      tf.includes('Ligands: ' + P.ligands.join(', ')) && tf.includes('mean B ' + P.mean_b.toFixed(1) + ' Å²') &&
      tf.includes('Map-model CC ' + P.cc.toFixed(2)) && wGz.length === 0;

    // Fresh page: unsupported upload produces a #warnings notice
    const o2 = await open(), h2 = H(o2.p);
    let wZip = [];
    try {
      await o2.p.setInputFiles('#fileIn', {name: 'archive.zip', mimeType: 'application/zip', buffer: Buffer.from('PK\x03\x04fakezip')});
      await o2.p.waitForTimeout(200);
      wZip = await h2.warnings();
    } finally { await o2.close(); }

    check('gzip-standalone-and-unsupported-warn', gzOk && wZip.length === 1 && /archive\.zip/i.test(wZip[0]) && o.errs.length === 0,
      JSON.stringify({c, t13, tf, r, wGz, wZip, errs: o.errs}));
  });
  await o.close();

  // 10. mmCIF loop_ _em_3d_fitting_list CC_mask, wrapped/;...; _atom_site rows, and B = 0.00 mean B (#65)
  o = await open(); h = H(o.p);
  await attempt('cif-loop-cc-wrapped-and-zero-b', async () => {
    const cifHdr = [
      'loop_',
      '_atom_site.group_PDB', '_atom_site.id', '_atom_site.type_symbol', '_atom_site.label_atom_id',
      '_atom_site.label_alt_id', '_atom_site.auth_comp_id', '_atom_site.auth_asym_id',
      '_atom_site.auth_seq_id', '_atom_site.pdbx_PDB_ins_code', '_atom_site.Cartn_x',
      '_atom_site.Cartn_y', '_atom_site.Cartn_z', '_atom_site.occupancy',
      '_atom_site.B_iso_or_equiv', '_atom_site.pdbx_PDB_model_num',
    ];
    // (a1) Synthetic .cif: loop_ _em_3d_fitting_list (id=1, cc=0.842), wrapped + ;...; _atom_site rows,
    // 10 heavy atoms at B=0.00 + 10 heavy atoms at B=40.00 => 20 non-H atoms, 4 residues, mean B 20.0 Å², CC 0.84
    const cifMixed = [
      'data_9WRP', '_entry.id 9WRP',
      'loop_', '_em_3d_fitting_list.id', '_em_3d_fitting_list.pdb_entry_id',
      '_em_3d_fitting_list.details', '_em_3d_fitting_list.correlation_coeff_mask_to_data',
      "1 9WRP 'Rigid-body and real-space fit' 0.842", '#',
      ...cifHdr,
      'ATOM 1 N N . ALA A 1 ? 1.000 0.000 0.000 1.00 0.00 1',
      'ATOM 2 C CA . ALA A 1 ? 1.000 1.200 0.000 1.00 0.00 1',
      'ATOM 3 C C . ALA A 1 ? 1.000 2.400 0.000 1.00 0.00 1',
      'ATOM 4 O O . ALA A 1 ? 1.000 3.600 0.000 1.00 0.00 1',
      'ATOM 5 C CB . ALA A 1 ? 1.000 4.800 0.000 1.00 0.00 1',
      'ATOM 6 H H . ALA A 1 ? 0.500 0.000 0.500 1.00 30.00 1',
      'ATOM 7 N N . GLY A 2 ? 3.000\n  0.000 0.000 1.00 0.00 1',
      'ATOM 8 C CA . GLY A 2 ? 3.000\n  1.200 0.000 1.00 0.00 1',
      'ATOM 9 C C . GLY A 2 ? 3.000\n  2.400 0.000 1.00 0.00 1',
      'ATOM 10 O O . GLY A 2 ? 3.000\n  3.600 0.000 1.00 0.00 1',
      'ATOM 11 N N . ALA B 1 ? 8.000 0.000\n  0.000 1.00 40.00 1',
      'ATOM 12 C CA . ALA B 1 ? 8.000 1.200\n  0.000 1.00 40.00 1',
      'ATOM 13 C C . ALA B 1 ? 8.000 2.400\n  0.000 1.00 40.00 1',
      'ATOM 14 O O . ALA B 1 ? 8.000 3.600\n  0.000 1.00 40.00 1',
      'ATOM 15 C CB A ALA B 1 ? 8.000 4.800\n  0.000 0.60 40.00 1',
      'ATOM 16 C CB B ALA B 1 ? 8.400 4.800\n  0.300 0.40 90.00 1',
      'ATOM 17 N N .\n;GLY\n;\nB 2 ? 10.000 0.000 0.000 1.00 40.00 1',
      'ATOM 18 C CA . GLY B 2 ? 10.000\n  1.200 0.000 1.00 40.00 1',
      'ATOM 19 C C . GLY B 2 ? 10.000\n  2.400 0.000 1.00 40.00 1',
      'ATOM 20 O O . GLY B 2 ? 10.000\n  3.600 0.000 1.00 40.00 1',
      'HETATM 21 MG MG . MG A 101 ? 5.000 5.000 1.000 1.00 0.00 1',
      'HETATM 22 MG MG . MG B 101 ? 6.000 5.000\n  1.000 1.00 40.00 1',
      'HETATM 23 O O . HOH A 201 ? 9.000 9.000 2.000 1.00 55.00 1',
      'ATOM 24 C CA . ALA A 1 ? 0.000 0.000 0.000 1.00 99.00 2',
      '#',
    ].join('\n') + '\n';
    await o.p.setInputFiles('#fileIn', {name: 'wrapped_zero_b.cif', mimeType: 'text/plain', buffer: Buffer.from(cifMixed)});
    await o.p.waitForTimeout(200);
    const tCif = await h.cardText('fit'), fitCc = await o.p.$eval('#fitCC', el => el.value), noteCif = await h.text('#pdbNote');

    // (a2) Synthetic .pdb with mixed B=0.00 (2 atoms) + B=30.00 (2 atoms) => mean B 15.0 Å²
    await o.p.click('#clearBtn');
    const pdbMixed = [
      'HEADER    SYNTHETIC ZERO-B TEST                   01-OCT-26   9ZRB',
      'ATOM      1  N   GLY A   1       1.500   0.000   0.000  1.00  0.00           N',
      'ATOM      2  CA  GLY A   1       1.500   1.200   0.000  1.00  0.00           C',
      'ATOM      3  C   GLY A   1       1.500   2.400   0.000  1.00 30.00           C',
      'ATOM      4  O   GLY A   1       1.500   3.600   0.000  1.00 30.00           O',
      'END',
    ].join('\n') + '\n';
    await o.p.setInputFiles('#fileIn', {name: 'mixed_zero_b.pdb', mimeType: 'text/plain', buffer: Buffer.from(pdbMixed)});
    await o.p.waitForTimeout(200);
    const tPdbMixed = await h.cardText('fit');

    // (b1) All-B=0.00 .cif (with '?' in loop_ _em_3d_fitting_list) => omits mean B and omits Map-model CC
    await o.p.click('#clearBtn');
    const cifZero = [
      'data_9ZRO', '_entry.id 9ZRO',
      'loop_ _em_3d_fitting_list.id _em_3d_fitting_list.correlation_coeff_mask_to_data',
      '1 ?', '#',
      ...cifHdr,
      'ATOM 1 N N . GLY A 1 ? 1.000 0.000 0.000 1.00 0.00 1',
      'ATOM 2 C CA . GLY A 1 ? 1.000 1.200 0.000 1.00 0.00 1',
      'ATOM 3 C C . GLY A 1 ? 1.000\n  2.400 0.000 1.00 0.00 1',
      'ATOM 4 O O . GLY A 1 ? 1.000\n  3.600 0.000 1.00 0.00 1',
      '#',
    ].join('\n') + '\n';
    await o.p.setInputFiles('#fileIn', {name: 'all_zero_b.cif', mimeType: 'text/plain', buffer: Buffer.from(cifZero)});
    await o.p.waitForTimeout(200);
    const tCifZero = await h.cardText('fit'), ccZero = await o.p.$eval('#fitCC', el => el.value);

    // (b2) All-B=0.00 .pdb => omits mean B
    await o.p.click('#clearBtn');
    const pdbZero = pdbMixed.replace(/30\.00/g, ' 0.00');
    await o.p.setInputFiles('#fileIn', {name: 'all_zero_b.pdb', mimeType: 'text/plain', buffer: Buffer.from(pdbZero)});
    await o.p.waitForTimeout(200);
    const tPdbZero = await h.cardText('fit');

    const ok = fitCc === '0.842' &&
      tCif.includes('Model: 9WRP') && tCif.includes('2 chains (A, B)') &&
      tCif.includes('4 residues') && tCif.includes('20 non-H atoms') &&
      tCif.includes('Ligands: MG') && tCif.includes('mean B 20.0 Å²') &&
      tCif.includes('Map-model CC 0.84') && !tCif.includes('Map-model CC 1.00') &&
      noteCif.includes('4 residues, 20 non-H atoms') &&
      tPdbMixed.includes('4 non-H atoms') && tPdbMixed.includes('mean B 15.0 Å²') &&
      tCifZero.includes('4 non-H atoms') && !tCifZero.includes('mean B') && !tCifZero.includes('Map-model CC') && ccZero === '' &&
      tPdbZero.includes('4 non-H atoms') && !tPdbZero.includes('mean B') && o.errs.length === 0;
    check('cif-loop-cc-wrapped-and-zero-b', ok, JSON.stringify({fitCc, tCif, noteCif, tPdbMixed, tCifZero, ccZero, tPdbZero, errs: o.errs}));
  });
  await o.close();
});
