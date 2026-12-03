// .cs row counts (NumPy header) and the MRC header: counts are cross-checked against the job document, never silently used.
const fs = require('fs');
const {suite, near} = require('../lib/harness');

function npyBuf(rows) {
  const d = "{'descr': [('uid', '<u8')], 'fortran_order': False, 'shape': (" + rows + ",), }";
  const hl = 118, pad = d.padEnd(hl - 1, ' ') + '\n', b = Buffer.alloc(10 + hl);
  b[0] = 0x93; b.write('NUMPY', 1, 'ascii'); b[6] = 1; b[7] = 0; b.writeUInt16LE(hl, 8); b.write(pad, 10, 'ascii');
  return b;
}
const csPayload = (name, rows) => ({name, mimeType: 'application/octet-stream', buffer: npyBuf(rows)});

suite('30_cs_mrc', async ({check, attempt, open, H, allJobs, syn, EXP}) => {
  const {p, close} = await open(); const h = H(p);
  await h.loadFiles(allJobs().concat([syn('J4_exposures_accepted.cs'), syn('J4_000_exposures_accepted.cs'), syn('J13_map_sharp.mrc'), syn('J13_fsc.txt')]));
  await attempt('cs-rows', async () => { await p.click('#jobList li[data-job="J4"]'); const t = await h.text('#jobDetail'); check('cs-rows', t.includes('J4_exposures_accepted.cs: 4,390 rows') && t.includes('J4_000_exposures_accepted.cs: 4,000 rows'), t); });
  await attempt('cs-mismatch', async () => { const w = await h.warnings(); check('cs-mismatch', w.some(t => t.startsWith('J4_000_exposures_accepted.cs has 4,000 rows, but J4 reports 4,390')), w.join(' / ')); });
  await attempt('cs-match-quiet', async () => { const w = await h.warnings(); check('cs-match-quiet', !w.some(t => t.startsWith('J4_exposures_accepted.cs')), w.join(' / ')); });
  await attempt('count-unchanged', async () => { const t = await h.flowText('J5'); check('count-unchanged', t && t.startsWith('4,390 micrographs'), t); });
  await attempt('mrc-header', async () => { const t = await h.text('#fscNote'); check('mrc-header', t.includes('box ' + EXP.fsc_box + ' px, ' + EXP.fsc_apix + ' Å/px from map J13_map_sharp.mrc'), t); });
  await attempt('not-npy', async () => { await h.loadFiles([syn('J13_fsc.txt')].map(f => f)); await p.setInputFiles('#fileIn', {name: 'J2_fake.cs', mimeType: 'application/octet-stream', buffer: Buffer.from('not numpy at all')}); await p.waitForTimeout(200);
    const w = await h.warnings(); check('not-npy', w.some(t => t.startsWith('J2_fake.cs is not a NumPy')), w.join(' / ')); });
  await close();

  const o = await open(), h2 = H(o.p), j8Sel = EXP.edge_counts['J8>J9'], j7All = EXP.edge_counts['J6>J7'];
  await h2.loadFiles(allJobs());
  await h2.loadFiles([csPayload('J8_002_particles_selected.cs', j8Sel)]);
  await attempt('cs-versioned-match', async () => {
    await o.p.click('#jobList li[data-job="J8"]');
    const det = await h2.text('#jobDetail'), w = await h2.warnings(), fl = await h2.flowText('J9');
    check('cs-versioned-match', det.includes('J8_002_particles_selected.cs: 912,455 rows') && w.length === 0 && !!(fl && fl.startsWith('912,455 particles')), det + ' | warns=' + w.join(' / '));
  });
  await h2.loadFiles([csPayload('J8_002_particles_selected.cs', 800000)]);
  await attempt('cs-versioned-mismatch', async () => {
    const w = await h2.warnings(), fl = await h2.flowText('J9');
    const ok = w.length === 1 && w.some(t => t.startsWith('J8_002_particles_selected.cs has 800,000 rows, but J8 reports 912,455 in particles_selected') && /version\s+002\b/i.test(t)) &&
      !!(fl && fl.startsWith('912,455 particles (52.3%)'));
    check('cs-versioned-mismatch', ok, w.join(' / ') + ' | flow=' + fl);
  });
  await attempt('cs-metafiles-and-stem', async () => {
    await o.p.click('#clearBtn');
    await h2.loadFiles(allJobs().filter(f => !/[\/\\]J8[\/\\]/.test(f)));
    const j8 = JSON.parse(fs.readFileSync(syn('P1', 'J8', 'job.json'), 'utf8'));
    j8.output_result_groups.unshift({uid: 'J8-G0', name: 'particles', title: 'Particles', type: 'particle', num_items: j7All, passthrough: true});
    j8.output_results = [
      {uid: 'J8-R1', group_name: 'particles_selected', name: 'blob', type: 'particle.blob', versions: [2, 5], metafiles: ['J8/J8_particles_export.cs', 'J8/J8_blob_custom.cs']},
      {uid: 'J8-R2', group_name: 'particles_excluded', name: 'alignments2D', type: 'particle.alignments2D', metafiles: ['J8/J8_excl_a.cs', 'J8/J8_excl_b.cs', 'J8/J8_excl_c.cs']},
    ];
    await h2.loadFiles([
      {name: 'J8_job.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(j8))},
      csPayload('J8_particles_export.cs', j8Sel),
      csPayload('J8_blob_custom.cs', 800000),
      csPayload('J8_excl_c.cs', 700000),
      csPayload('J8_002_particles.cs', j7All),
    ]);
    const w1 = await h2.warnings();
    const proj = await h2.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'cs-meta.json', mimeType: 'application/json', buffer: proj.buf});
    await o.p.waitForTimeout(250);
    const w2 = await h2.warnings(), fl = await h2.flowText('J9');
    const matchW = w => w.length === 2 &&
      !w.some(t => t.includes('J8_particles_export.cs') || t.includes('J8_002_particles.cs')) &&
      w.some(t => t.startsWith('J8_blob_custom.cs has 800,000 rows, but J8 reports 912,455 in particles_selected') && /version\s+005\b/i.test(t)) &&
      w.some(t => t.startsWith('J8_excl_c.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded') && /version\s+002\b/i.test(t));
    check('cs-metafiles-and-stem', matchW(w1) && matchW(w2) && !!(fl && fl.startsWith('912,455 particles (52.3%)')), 'w1=' + w1.join(' / ') + ' | w2=' + w2.join(' / '));
  });
  await attempt('cs-unversioned-mismatch', async () => {
    await o.p.click('#clearBtn');
    await h2.loadFiles(allJobs());
    await h2.loadFiles([csPayload('J8_particles_selected.cs', 800000)]);
    const w = await h2.warnings(), fl = await h2.flowText('J9');
    const ok = w.length === 1 && w.some(t => t.startsWith('J8_particles_selected.cs has 800,000 rows, but J8 reports 912,455 in particles_selected.') && !/\(version\b|version\s+\d|undefined|null/i.test(t)) &&
      !!(fl && fl.startsWith('912,455 particles (52.3%)')) && o.errs.length === 0;
    check('cs-unversioned-mismatch', ok, w.join(' / ') + ' | errs=' + o.errs.join(';'));
  });
  await attempt('cs-adversarial-edges', async () => {
    await o.p.click('#clearBtn');
    await h2.loadFiles(allJobs());
    await h2.loadFiles([csPayload('J10_004_particles_class_10.cs', 40000)]);
    const wCls = await h2.warnings();
    await o.p.click('#clearBtn');
    await h2.loadFiles(allJobs().filter(f => !/[\/\\]J8[\/\\]/.test(f)));
    const j8 = JSON.parse(fs.readFileSync(syn('P1', 'J8', 'job.json'), 'utf8'));
    j8.output_results = [
      null, 123,
      {group_name: 'nonexistent', metafiles: ['J8/J8_bad.cs']},
      {group_name: 'particles_selected', name: 'blob', versions: [false, '', null, null, 0], metafiles: [null, {}, 'J8/J8_a.cs', 'J8/J8_b.cs', 'J8/J8_zero.cs']},
      {group_name: 'particles_excluded', name: 'alignments2D', metafiles: [null, null, 'P1/J8/J8_cleared_custom.cs']},
      {group_name: 'particles_selected', name: 'ctf', passthrough: true, versions: [0], metafiles: ['P1/J8/J8_passthrough_blob.cs', 'P1/J8/J8_002_passthrough_particles_selected.cs']},
      {group_name: 'particles_excluded', name: 'pick', versions: ['   ', -1, [5], ' 2 '], metafiles: ['J8/J8_ws.cs', 'J8/J8_neg.cs', 'J8/J8_arr5.cs', 'J8/J8_pad2.cs']},
    ];
    await h2.loadFiles([
      {name: 'J8_job.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(j8))},
      csPayload('J8_zero.cs', 800000),
      csPayload('J8_cleared_custom.cs', 700000),
      csPayload('J8_passthrough_blob.cs', 800000),
      csPayload('J8_002_passthrough_particles_selected.cs', 800000),
      csPayload('J8_ws.cs', 700000),
      csPayload('J8_neg.cs', 700000),
      csPayload('J8_arr5.cs', 700000),
      csPayload('J8_pad2.cs', 700000),
    ]);
    const wA1 = await h2.warnings();
    const proj = await h2.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'cs-adv.json', mimeType: 'application/json', buffer: proj.buf});
    await o.p.waitForTimeout(250);
    const wA2 = await h2.warnings();
    const exp = [
      'J8_zero.cs has 800,000 rows, but J8 reports 912,455 in particles_selected (version 000). The figure uses the job document.',
      'J8_cleared_custom.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded (version 002). The figure uses the job document.',
      'J8_passthrough_blob.cs has 800,000 rows, but J8 reports 912,455 in particles_selected. The figure uses the job document.',
      'J8_002_passthrough_particles_selected.cs has 800,000 rows, but J8 reports 912,455 in particles_selected (version 002). The figure uses the job document.',
      'J8_ws.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded (version 000). The figure uses the job document.',
      'J8_neg.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded (version 001). The figure uses the job document.',
      'J8_arr5.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded (version 002). The figure uses the job document.',
      'J8_pad2.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded (version 002). The figure uses the job document.',
    ];
    const matchAdv = w => w.length === exp.length && exp.every(e => w.includes(e));
    check('cs-adversarial-edges', wCls.length === 0 && matchAdv(wA1) && matchAdv(wA2) && o.errs.length === 0,
      'wCls=' + wCls.join(' / ') + ' | wA1=' + wA1.join(' / ') + ' | wA2=' + wA2.join(' / ') + ' | errs=' + o.errs.join(';'));
  });
  await attempt('cs-gt-sigil-and-malformed-groups', async () => {
    await o.p.click('#clearBtn');
    await h2.loadFiles(allJobs().filter(f => !/[\/\\]J8[\/\\]/.test(f)));
    const j8 = JSON.parse(fs.readFileSync(syn('P1', 'J8', 'job.json'), 'utf8'));
    j8.input_slot_groups = [null, 99, {name: 'particles', type: 'particle', connections: 42}, ...j8.input_slot_groups];
    j8.output_result_groups = [null, 42, [], ...j8.output_result_groups];
    j8.output_results = [
      {group_name: 'particles_selected', name: 'blob', versions: [null, '007'], metafiles: [null, '>J8_particles_selected.cs']},
      {group: 'particles_excluded', name: 'alignments2D', versions: [null, '009'], metafiles: [null, '>J8_custom_excl.cs']},
    ];
    await h2.loadFiles([
      {name: 'J8_job.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(j8))},
      csPayload('J8_particles_selected.cs', 800000),
      csPayload('J8_custom_excl.cs', 700000),
    ]);
    await o.p.click('#jobList li[data-job="J8"]');
    const det1 = await h2.text('#jobDetail'), w1 = await h2.warnings(), cards1 = await h2.cards();
    const proj = await h2.download('#projSave');
    const rawProj = JSON.parse(proj.buf.toString('utf8'));
    rawProj.jobs.J8.input_slot_groups = [null, {name: 'bad', connections: 42}, ...rawProj.jobs.J8.input_slot_groups];
    rawProj.jobs.J8.output_result_groups = [null, 42, ...rawProj.jobs.J8.output_result_groups];
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'cs-gt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rawProj))});
    await o.p.waitForTimeout(250);
    await o.p.click('#jobList li[data-job="J8"]');
    const det2 = await h2.text('#jobDetail'), w2 = await h2.warnings(), cards2 = await h2.cards();
    const expGt = [
      'J8_particles_selected.cs has 800,000 rows, but J8 reports 912,455 in particles_selected (version 007). The figure uses the job document.',
      'J8_custom_excl.cs has 700,000 rows, but J8 reports 831,755 in particles_excluded (version 009). The figure uses the job document.',
    ];
    const okW = w => w.length === 2 && expGt.every(e => w.includes(e));
    const okDet = d => d.includes('particles_selected 912,455') && !d.includes('undefined');
    check('cs-gt-sigil-and-malformed-groups',
      cards1.includes('J8') && cards2.includes('J8') && okW(w1) && okW(w2) && okDet(det1) && okDet(det2) && o.errs.length === 0,
      JSON.stringify({w1, w2, det1, det2, errs: o.errs}));
  });
  await attempt('pxx-and-cryosparc-prefix-cs-mrc', async () => {
    const mkCtfCs = (rows, fitA) => {
      const d = "{'descr': [('ctf/ctf_fit_to_A', '<f4')], 'fortran_order': False, 'shape': (" + rows + ",), }";
      const hl = 118, pad = d.padEnd(hl - 1, ' ') + '\n', b = Buffer.alloc(10 + hl + rows * 4);
      b[0] = 0x93; b.write('NUMPY', 1, 'ascii'); b[6] = 1; b[7] = 0; b.writeUInt16LE(hl, 8); b.write(pad, 10, 'ascii');
      for (let i = 0; i < rows; i++) b.writeFloatLE(fitA, 10 + hl + i * 4);
      return b;
    };
    await o.p.click('#clearBtn');
    await h2.loadFiles(allJobs());
    await h2.loadFiles([
      {name: 'cryosparc_P1_J13_005_volume_map_sharp.mrc', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J13_map_sharp.mrc'))},
      {name: 'P1_J13_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: 'cryosparc_P1_J4_000_exposures_accepted.cs', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J4_000_exposures_accepted.cs'))},
      {name: 'P1_J4_exposures_accepted.cs', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J4_exposures_accepted.cs'))},
      {name: 'cryosparc_P1_J4_001_exposures_accepted.cs', mimeType: 'application/octet-stream', buffer: mkCtfCs(4390, 9.0)},
      csPayload('cryosparc_P1_J8_002_particles_selected.cs', 800000),
    ]);
    await o.p.click('#jobList li[data-job="J4"]');
    const det4 = await h2.text('#jobDetail'), w = await h2.warnings();
    const c4 = await h2.cardText('J4'), c13 = await h2.cardText('J13'), c14 = await h2.cardText('J14');
    const fscRes = parseFloat(await h2.text('#fscRes')), fscNote = await h2.text('#fscNote');
    const mainOk = det4.includes('cryosparc_P1_J4_000_exposures_accepted.cs: 4,000 rows') &&
      det4.includes('P1_J4_exposures_accepted.cs: 4,390 rows') &&
      w.length === 2 &&
      w.includes('cryosparc_P1_J4_000_exposures_accepted.cs has 4,000 rows, but J4 reports 4,390 in exposures_accepted (version 000). The figure uses the job document.') &&
      w.includes('cryosparc_P1_J8_002_particles_selected.cs has 800,000 rows, but J8 reports 912,455 in particles_selected (version 002). The figure uses the job document.') &&
      c4.includes('CTF fit ' + EXP.ctf.fit_median_A.toFixed(2) + ' Å') &&
      c13.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      !c14.includes('Resolution') &&
      near(fscRes, EXP.fsc_res_A[EXP.fsc_default], 0.006) &&
      fscNote.includes('box ' + EXP.fsc_box + ' px, ' + EXP.fsc_apix + ' Å/px from map cryosparc_P1_J13_005_volume_map_sharp.mrc');

    const mkTplHdr = (box, apix) => {
      const b = Buffer.alloc(1024);
      b.writeInt32LE(box, 0); b.writeInt32LE(box, 4); b.writeInt32LE(10, 8); b.writeInt32LE(2, 12);
      b.writeInt32LE(box, 28); b.writeInt32LE(box, 32); b.writeInt32LE(10, 36);
      b.writeFloatLE(box * apix, 40); b.writeFloatLE(box * apix, 44); b.writeFloatLE(10 * apix, 48);
      b.write('MAP ', 208, 'ascii'); b[212] = 0x44; b[213] = 0x44;
      return b;
    };
    await o.p.click('#clearBtn');
    await h2.loadFiles([
      {name: 'P1_J8_templates_selected.mrc', mimeType: 'application/octet-stream', buffer: mkTplHdr(32, 2.12)},
      {name: 'cryosparc_P1_J13_005_volume_map_sharp.mrc.gz', mimeType: 'application/gzip', buffer: fs.readFileSync(syn('J13_map_sharp.mrc.gz'))},
    ]);
    const preCards = await h2.cards(), preJ8 = preCards.includes('J8') ? await h2.cardText('J8') : '';
    await h2.loadFiles(allJobs());
    await h2.loadFiles([
      {name: 'P1_J13_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
    ]);
    const postRes = parseFloat(await h2.text('#fscRes')), post13 = await h2.cardText('J13');
    const gzReconcileOk = JSON.stringify(preCards) === JSON.stringify(['J8', 'J13']) &&
      preJ8.startsWith('2D classification') &&
      near(postRes, EXP.fsc_res_A[EXP.fsc_default], 0.006) &&
      post13.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å');

    check('pxx-and-cryosparc-prefix-cs-mrc', mainOk && gzReconcileOk && o.errs.length === 0,
      JSON.stringify({w, det4, c4, c13, c14, fscRes, fscNote, preCards, preJ8, postRes, errs: o.errs}));
  });
  await o.close();
});

