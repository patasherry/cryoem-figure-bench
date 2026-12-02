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

  // 10. WCAG 2.1 AA contrast in light & dark schemes + side-branch SVG text, and long underscore filename wrapping (#74)
  o = await open(); h = H(o.p);
  await attempt('wcag-contrast-light-dark-and-sidebranch', async () => {
    await h.loadFiles(allJobs().filter(f => !f.includes('/J9/') && !f.includes('\\J9\\')));
    await o.p.check('#o-showSide');
    if (!(await o.p.$eval('#stepBox', d => d.open))) await o.p.click('#stepToggle');

    const measureScheme = async scheme => {
      await o.p.emulateMedia({colorScheme: scheme});
      await o.p.waitForTimeout(50);
      return o.p.evaluate(() => {
        const parseRgb = s => {
          const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\/\s]+([\d.]+))?/.exec(s || '');
          return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null;
        };
        const bgOf = el => {
          for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
            const c = parseRgb(getComputedStyle(n).backgroundColor);
            if (c && c[3] > 0.01) return c;
          }
          return [255, 255, 255, 1];
        };
        const lum = ([r, g, b]) => {
          const f = v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const ratio = (c1, c2) => { const l1 = lum(c1), l2 = lum(c2); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
        const txtRatio = sel => {
          const el = document.querySelector(sel), cs = getComputedStyle(el);
          return ratio(parseRgb(cs.color), bgOf(el));
        };
        const bdrRatio = sel => {
          const el = document.querySelector(sel), cs = getComputedStyle(el);
          return ratio(parseRgb(cs.borderTopColor), bgOf(el.parentElement));
        };
        const sbText = document.querySelector('#paper svg g.card[data-job="J15"] text');
        const sbRect = document.querySelector('#paper svg g.card[data-job="J15"] > rect');
        const sbFill = parseRgb(getComputedStyle(sbText).fill), sbBg = parseRgb(getComputedStyle(sbRect).fill) || [255, 255, 255, 1];
        return {
          stepAdd: txtRatio('#stepAdd'),
          rowLabel: txtRatio('.row label'),
          warnLi: txtRatio('#warnings li'),
          paper: txtRatio('#paper'),
          sideText: ratio(sbFill, sbBg),
          bdrExample: bdrRatio('#exampleBtn'),
          bdrFinal: bdrRatio('#finalSel'),
          bdrDrop: bdrRatio('#drop'),
        };
      });
    };

    const light = await measureScheme('light');
    const dark = await measureScheme('dark');
    await o.p.emulateMedia({colorScheme: 'light'});

    const okScheme = m => m.stepAdd >= 4.5 && m.rowLabel >= 4.5 && m.warnLi >= 4.5 && m.paper >= 4.5 && m.sideText >= 4.5 &&
      m.bdrExample >= 3.0 && m.bdrFinal >= 3.0 && m.bdrDrop >= 3.0;
    check('wcag-contrast-light-dark-and-sidebranch', okScheme(light) && okScheme(dark), JSON.stringify({light, dark}));
  });

  await attempt('sidebar-long-filename-wrap', async () => {
    await o.p.click('#clearBtn');
    const stem85 = 'J13_' + 'iteration_005_after_fsc_mask_auto_tightening_cryosparc_nonuniform_refinement_map_'.slice(0, 77);
    const fscName = stem85 + '.txt'; // 85 chars with underscores, zero spaces
    const pdbName = stem85 + '.pdb';
    const csName = stem85 + '.cs';
    await o.p.setInputFiles('#fileIn', [
      {name: 'J13_job.json', mimeType: 'application/json', buffer: fs.readFileSync(syn('P1', 'J13', 'job.json'))},
      {name: fscName, mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: pdbName, mimeType: 'text/plain', buffer: fs.readFileSync(syn('model_fit.pdb'))},
      {name: csName, mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J4_000_exposures_accepted.cs'))},
    ]);
    await o.p.waitForTimeout(250);
    await o.p.fill('#fscBox', '256'); await o.p.press('#fscBox', 'Tab');
    await o.p.fill('#fscApix', '1.027344'); await o.p.press('#fscApix', 'Tab');
    await o.p.click('#jobList li[data-job="J13"]');

    const checkWidths = async (w, ht) => {
      await o.p.setViewportSize({width: w, height: ht});
      await o.p.waitForTimeout(50);
      return o.p.evaluate(() => ['side', 'fscNote', 'pdbNote', 'warnings', 'jobDetail'].map(id => {
        const el = document.getElementById(id);
        return {id, sw: el.scrollWidth, cw: el.clientWidth, ok: el.scrollWidth <= el.clientWidth};
      }));
    };
    const w1280 = await checkWidths(1280, 900);
    const w390 = await checkWidths(390, 844);
    const ok = fscName.length === 85 && w1280.every(x => x.ok) && w390.every(x => x.ok) && o.errs.length === 0;
    check('sidebar-long-filename-wrap', ok, JSON.stringify({len: fscName.length, w1280, w390, errs: o.errs}));
  });
  await o.close();
});
