// Job graph from job.json files: the default final job, the path to it, side branches, and the counts on the arrows.
const {suite, fits, overlaps} = require('../lib/harness');
const jbuf = doc => ({name: doc.uid + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc))});
const pairOverlaps = cards => { const out = []; for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) if (overlaps(cards[i], cards[j])) out.push(cards[i].job + 'x' + cards[j].job); return out; };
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
  await attempt('used-group', async () => { const t = await h.cardText('J10'); check('used-group', /class 0 512,004 ✓/.test(t), t); });
  await attempt('omit-incomplete', async () => {
    const t1 = await h.cardText('J1'), t2 = await h.cardText('J2');
    check('omit-incomplete', !/incomplete/i.test(t1) && !/incomplete/i.test(t2) && !/\b0\b/.test(t2), t1 + ' // ' + t2);
  });
  await attempt('plain-curate', async () => {
    const t4 = await h.cardText('J4');
    check('plain-curate', t4.includes('accepted 4,390 ✓ · rejected 422') && !/exposures_/.test(t4), t4);
  });
  await attempt('plain-select2d', async () => {
    const t8 = await h.cardText('J8');
    check('plain-select2d', t8.includes('selected 912,455 ✓ · excluded 831,755') && !/particles_|templates_|classes selected|classes excluded|\b31\b|\b69\b/.test(t8), t8);
  });
  await attempt('plain-classes', async () => {
    const t9 = await h.cardText('J9'), t10 = await h.cardText('J10');
    const ok = t9.includes('class 0 401,233 · class 1 288,112 · class 2 223,110') &&
      t10.includes('class 0 512,004 ✓ · class 1 220,300 · class 2 180,151') && !/class_/.test(t9) && !/class_/.test(t10);
    check('plain-classes', ok, t9 + ' // ' + t10);
  });
  await attempt('export-svg-geometry', async () => {
    const svg183 = await h.exportSvg(), m183 = await h.svgBoxes(svg183), ov183 = pairOverlaps(m183.cards);
    await p.selectOption('#o-widthMM', '89');
    const svg89 = await h.exportSvg(), m89 = await h.svgBoxes(svg89), ov89 = pairOverlaps(m89.cards);
    await p.selectOption('#o-widthMM', '183');
    const cleanText = !/incomplete|class_\d|templates_|classes selected/i.test(svg183) &&
      svg183.includes('accepted 4,390 ✓ · rejected 422') && svg183.includes('selected 912,455 ✓ · excluded 831,755') &&
      svg89.includes('selected 912,455 ✓ · excluded 831,755');
    const geomOk = m183.clipped.length === 0 && ov183.length === 0 && m183.cards.every(c => fits(c, m183.root, 2)) &&
      m89.clipped.length === 0 && ov89.length === 0 && m89.cards.every(c => fits(c, m89.root, 2));
    check('export-svg-geometry', cleanText && geomOk, 'clip183=' + m183.clipped.join('|') + ' clip89=' + m89.clipped.join('|') + ' ov=' + ov183.concat(ov89).join(','));
  });
  await attempt('show-side', async () => { await p.check('#o-showSide'); const c = await h.cards(); check('show-side', EXP.side.every(u => c.includes(u)), c.join(',')); await p.uncheck('#o-showSide'); });
  await attempt('final-change', async () => { await p.selectOption('#finalSel', 'J8'); const c = await h.cards(); check('final-change', JSON.stringify(c) === JSON.stringify(EXP.path.slice(0, 8)), c.join(',')); await p.selectOption('#finalSel', EXP.final); });
  await close();
  // a parent whose job.json is missing is named, not silently dropped
  const o = await open(); const h2 = H(o.p);
  await h2.loadFiles(allJobs().filter(f => !f.includes('/J9/') && !f.includes('\\J9\\')));
  await attempt('missing-parent', async () => { const w = await h2.warnings(); check('missing-parent', w.some(t => t.startsWith('J9 is a parent')), w.join(' / ')); });
  // synthetic edge cases: J1 incomplete 0, single-nonempty curate, picker templates_selected echo, empty 3D class, and all-0 queued/failed jobs
  await o.p.click('#clearBtn');
  await h2.loadFiles([
    jbuf({uid: 'J1', type: 'import_movies', title: 'Import Movies', status: 'completed', parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'imported_movies', type: 'exposure', num_items: 600, passthrough: false}, {name: 'imported_movies_incomplete', type: 'exposure', num_items: 0, passthrough: false}]}),
    jbuf({uid: 'J2', type: 'curate_exposures_v2', title: 'Curate Exposures', status: 'completed', parents: ['J1'],
      input_slot_groups: [{name: 'exposures', type: 'exposure', connections: [{job_uid: 'J1', group_name: 'imported_movies', type: 'exposure'}]}],
      output_result_groups: [{name: 'exposures_accepted', type: 'exposure', num_items: 600, passthrough: false}, {name: 'exposures_rejected', type: 'exposure', num_items: 0, passthrough: false}]}),
    jbuf({uid: 'J3', type: 'template_picker_gpu', title: 'Template Picker', status: 'completed', parents: ['J2'],
      input_slot_groups: [{name: 'micrographs', type: 'exposure', connections: [{job_uid: 'J2', group_name: 'exposures_accepted', type: 'exposure'}]}],
      output_result_groups: [{name: 'particles', type: 'particle', num_items: 120000, passthrough: false}, {name: 'micrographs', type: 'exposure', num_items: 600, passthrough: false}, {name: 'templates_selected', type: 'template', num_items: 24, passthrough: false}]}),
    jbuf({uid: 'J4', type: 'hetero_refine', title: 'Hetero Refine', status: 'completed', parents: ['J3'],
      input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J3', group_name: 'particles', type: 'particle'}]}],
      output_result_groups: [{name: 'particles_class_0', type: 'particle', num_items: 80000, passthrough: false}, {name: 'particles_class_1', type: 'particle', num_items: 40000, passthrough: false}, {name: 'particles_class_2', type: 'particle', num_items: 0, passthrough: false}, {name: 'volume_class_0', type: 'volume', num_items: 1, passthrough: false}]}),
    jbuf({uid: 'J5', type: 'nonuniform_refine_new', title: 'NU Refine', status: 'completed', parents: ['J4'],
      input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J4', group_name: 'particles_class_0', type: 'particle'}]}, {name: 'volume', type: 'volume', connections: [{job_uid: 'J4', group_name: 'volume_class_0', type: 'volume'}]}],
      output_result_groups: [{name: 'particles', type: 'particle', num_items: 80000, passthrough: false}, {name: 'volume', type: 'volume', num_items: 1, passthrough: false}]}),
  ]);
  await attempt('picker-and-zero-groups', async () => {
    const t1 = await h2.cardText('J1'), t2 = await h2.cardText('J2'), t3 = await h2.cardText('J3'), t4 = await h2.cardText('J4'), f5 = await h2.flowText('J5');
    const ok = !/incomplete|\b0\b/i.test(t1) && t2.includes('accepted 600 ✓') && !/rejected/i.test(t2) &&
      !/templates|classes|\b24\b/i.test(t3) && t4.includes('class 0 80,000 ✓ · class 1 40,000') && !/class 2|class_/i.test(t4) &&
      f5 === '80,000 particles (66.7%)';
    check('picker-and-zero-groups', ok, [t1, t2, t3, t4, f5].join(' // '));
  });
  await o.p.click('#clearBtn');
  await h2.loadFiles([
    jbuf({uid: 'J1', type: 'patch_motion_correction_multi', title: 'Patch Motion Correction', status: 'failed', parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'micrographs', type: 'exposure', num_items: 0, passthrough: false}, {name: 'micrographs_incomplete', type: 'exposure', num_items: 0, passthrough: false}]}),
    jbuf({uid: 'J2', type: 'select_2D', title: 'Select 2D', status: 'queued', parents: ['J1'],
      input_slot_groups: [{name: 'exposures', type: 'exposure', connections: [{job_uid: 'J1', group_name: 'micrographs', type: 'exposure'}]}],
      output_result_groups: [{name: 'particles_selected', type: 'particle', num_items: 0, passthrough: false}, {name: 'particles_excluded', type: 'particle', num_items: 0, passthrough: false}, {name: 'templates_selected', type: 'template', num_items: 31, passthrough: false}]}),
  ]);
  await attempt('all-zero-omitted', async () => {
    const t1 = await h2.cardText('J1'), t2 = await h2.cardText('J2');
    const ok = !/\b0\b|incomplete/i.test(t1) && !/\b0\b|\b31\b|\bselected\b|\bexcluded\b|templates|classes/i.test(t2);
    check('all-zero-omitted', ok, t1 + ' // ' + t2);
  });
  await o.p.click('#clearBtn');
  await h2.loadFiles([
    jbuf({uid: 'J1', type: 'select_2D', title: 'Select 2D Templates', status: 'completed', parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'templates_selected', type: 'template', num_items: 12, passthrough: false}, {name: 'templates_excluded', type: 'template', num_items: 38, passthrough: false}, {name: 'templates_empty', type: 'template', num_items: 0, passthrough: false}]}),
    jbuf({uid: 'J2', type: 'template_picker_gpu', title: 'Template Picker', status: 'completed', parents: ['J1'],
      input_slot_groups: [{name: 'templates', type: 'template', connections: [{job_uid: 'J1', group_name: 'templates_selected', type: 'template'}]}],
      output_result_groups: [{name: 'particles', type: 'particle', num_items: 95000, passthrough: false}, {name: 'templates_selected', type: 'template', num_items: 12, passthrough: false}]}),
  ]);
  await attempt('pure-templates', async () => {
    const t1 = await h2.cardText('J1'), t2 = await h2.cardText('J2');
    const ok = t1.includes('selected 12 ✓ · excluded 38') && !/empty|\b0\b|templates_|classes/i.test(t1) && !/templates|classes|\b12\b/i.test(t2);
    check('pure-templates', ok, t1 + ' // ' + t2);
  });
  await o.p.click('#clearBtn');
  await h2.loadFiles([
    jbuf({uid: 'J1', type: 'hetero_refine', title: 'Malformed 1', status: 'completed', parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'particles_', type: 'particle', num_items: 109, passthrough: false}, {name: 'imported__movies_', type: 'particle', num_items: 110, passthrough: false}, {name: '___', type: 'particle', num_items: 111, passthrough: false}, {name: 'PARTICLES_CLASS_0', type: 'particle', num_items: 112, passthrough: false}]}),
    jbuf({uid: 'J2', type: 'hetero_refine', title: 'Malformed 2', status: 'completed', parents: ['J1'],
      input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J1', group_name: 'PARTICLES_CLASS_0', type: 'particle'}]}],
      output_result_groups: [{name: '', type: 'particle', num_items: 113, passthrough: false}, {name: '   ', type: 'particle', num_items: 114, passthrough: false}, {name: 'particles__sub_class_12', type: 'particle', num_items: 115, passthrough: false}, {name: 'volume_map_sharp', type: 'particle', num_items: 116, passthrough: false}]}),
    jbuf({uid: 'J3', type: 'hetero_refine', title: 'Malformed 3', status: 'completed', parents: ['J2'],
      input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J2', group_name: 'volume_map_sharp', type: 'particle'}]}],
      output_result_groups: [{name: '_', type: 'particle', num_items: 117, passthrough: false}, {name: null, type: 'particle', num_items: 118, passthrough: false}]}),
  ]);
  await attempt('malformed-group-names', async () => {
    const t1 = await h2.cardText('J1'), t2 = await h2.cardText('J2'), t3 = await h2.cardText('J3');
    const ok = t1.includes('particles 109 · imported movies 110 · items 111 · CLASS 0 112 ✓') &&
      t2.includes('items 113 · items 114 · sub class 12 115 · map sharp 116 ✓') &&
      t3.includes('items 117 · items 118') &&
      ![t1, t2, t3].some(t => /_|·\s{2,}|\s{2,}\d/.test(t));
    check('malformed-group-names', ok, [t1, t2, t3].join(' // '));
  });
  await o.p.click('#clearBtn');
  o.errs.length = 0;
  await h2.loadFiles([
    jbuf({uid: 'J1', type: 'curate_exposures_v2', title: 'Curate Corrupt', status: 'completed', parents: [], input_slot_groups: [],
      output_result_groups: [
        {name: 'exposures_undef', type: 'exposure', passthrough: false},
        {name: 'exposures_accepted', type: 'exposure', num_items: 500, passthrough: false},
        {name: 'exposures_rejected', type: 'exposure', num_items: 50, passthrough: false},
        {name: 'particles_bogus', type: 'particle', num_items: -10, passthrough: false},
        {name: 'particles_ws', type: 'particle', num_items: '   ', passthrough: false},
        {name: 'particles_empty', type: 'particle', num_items: '', passthrough: false},
        {name: 'particles_null', type: 'particle', num_items: null, passthrough: false},
        {name: 'exposures_bool', type: 'exposure', num_items: true, passthrough: false},
        {name: 'exposures_false', type: 'exposure', num_items: false, passthrough: false},
        {name: 'exposures_zero', type: 'exposure', num_items: 0, passthrough: false},
        {name: 'exposures_pass', type: 'exposure', num_items: 999999, passthrough: true},
      ]}),
  ]);
  await attempt('corrupt-num-items', async () => {
    const t1 = await h2.cardText('J1');
    await o.p.click('#jobList li[data-job="J1"]');
    const det = await h2.text('#jobDetail');
    const ok = t1.includes('accepted 500 · rejected 50') && !/undef|bogus|ws|bool|pass|-10|999|\b1\b|\b0\b/i.test(t1) &&
      det.trim().length > 0 && det.includes('J1 curate_exposures_v2') && o.errs.length === 0;
    check('corrupt-num-items', ok, t1 + ' // det=' + det + ' // errs=' + o.errs.join(';'));
  });
  await attempt('job-json-infinity-nan', async () => {
    const fs = require('fs'), os = require('os'), path = require('path');
    const mkPyJson = f => {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (d.uid === 'J13') d.title = 'Infinity -Infinity NaN literal';
      let raw = JSON.stringify(d);
      raw = raw.replace(/"input_slot_groups":\[/, '"stats_summary":{"min_val":-Infinity,"max_val":+Infinity,"stat":NaN},"input_slot_groups":[');
      raw = raw.replace(/"connections":\[/g, '"count_max":Infinity,"connections":[');
      return {uid: d.uid, raw};
    };
    const pyJobs = allJobs().map(mkPyJson);
    await o.p.click('#clearBtn');
    o.errs.length = 0;
    await h2.loadFiles(pyJobs.map(j => ({name: j.uid + '_job.json', mimeType: 'application/json', buffer: Buffer.from(j.raw)})));
    const wFile = await h2.warnings(), cFile = await h2.cards(), t13 = cFile.includes('J13') ? await h2.cardText('J13') : '';
    let edgesOk = true;
    for (const [edge, n] of Object.entries(EXP.edge_counts)) {
      const ft = await h2.flowText(edge.split('>')[1]);
      if (!(ft && ft.replace(/,/g, '').includes(String(n)))) edgesOk = false;
    }
    const projRaw = cFile.length ? (await h2.download('#projSave')).buf.toString('utf8') : '';
    let strictProj = false;
    try { const po = JSON.parse(projRaw); strictProj = po.schemaVersion === 1 && po.jobs.J13.title === 'Infinity -Infinity NaN literal'; } catch (e) {}

    // Also verify folder upload (#dirIn -> jobFiles batch parser)
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfb-inf-'));
    let wDir = ['untested'], cDir = [];
    try {
      for (const j of pyJobs) { const jd = path.join(tmp, j.uid); fs.mkdirSync(jd, {recursive: true}); fs.writeFileSync(path.join(jd, 'job.json'), j.raw); }
      await o.p.click('#clearBtn');
      await o.p.setInputFiles('#dirIn', tmp);
      await o.p.waitForTimeout(300);
      wDir = await h2.warnings(); cDir = await h2.cards();
    } finally { fs.rmSync(tmp, {recursive: true, force: true}); }

    const ok = wFile.length === 0 && JSON.stringify(cFile) === JSON.stringify(EXP.path) &&
      t13.includes('Infinity -Infinity NaN literal') && edgesOk && strictProj &&
      wDir.length === 0 && JSON.stringify(cDir) === JSON.stringify(EXP.path) && o.errs.length === 0;
    check('job-json-infinity-nan', ok, 'wFile=' + wFile.join(';') + ' cFile=' + cFile.join(',') + ' t13=' + t13 + ' edges=' + edgesOk + ' strict=' + strictProj + ' wDir=' + wDir.join(';') + ' cDir=' + cDir.join(','));
  });
  await attempt('params-base-placeholder-title-and-note', async () => {
    await o.p.click('#clearBtn');
    o.errs.length = 0;
    await h2.loadFiles([
      jbuf({uid: 'J1', type: 'import_movies', title: 'New Job J1', status: 'completed', parents: [], input_slot_groups: [],
        output_result_groups: [{name: 'imported_movies', type: 'exposure', num_items: 2400, passthrough: false}],
        params_spec: {}, params_base: {psize_A: {value: null, title: 'Pixel Size'}, accel_kv: {value: 300}, total_dose_e_per_A2: {value: 52}}}),
      jbuf({uid: 'J2', type: 'patch_motion_correction_multi', title: 'New Job J2', status: 'completed', parents: ['J1'],
        input_slot_groups: [{name: 'movies', type: 'exposure', connections: [{job_uid: 'J1', group_name: 'imported_movies', type: 'exposure'}]}],
        output_result_groups: [{name: 'micrographs', type: 'exposure', num_items: 2400, passthrough: false}],
        params_spec: {compute_num_gpus: {value: 4}}, params_base: {output_fcrop_factor: {value: '1/2'}}}),
      jbuf({uid: 'J6', type: 'extract_micrographs_multi', title: 'New Job J6', status: 'completed', parents: ['J2'],
        input_slot_groups: [{name: 'micrographs', type: 'exposure', connections: [{job_uid: 'J2', group_name: 'micrographs', type: 'exposure'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 180000, passthrough: false}],
        params_spec: {box_size_pix: {value: 256}, bin_size_pix: {value: 128}}, params_base: {}}),
      jbuf({uid: 'J10', type: 'external_job', title: '3D Classification', status: 'completed', parents: ['J6'],
        input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J6', group_name: 'particles', type: 'particle'}]}],
        output_result_groups: [{name: 'particles_class_0', type: 'particle', num_items: 95000, passthrough: false}],
        params_spec: {}, params_base: {}}),
      jbuf({uid: 'J11', type: 'external_job', title: 'New Job J11', status: 'completed', parents: ['J6'],
        input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J6', group_name: 'particles', type: 'particle'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 10000, passthrough: false}],
        params_spec: {}, params_base: {}}),
      jbuf({uid: 'J18', type: 'homo_refine_new', title: 'New Job J18', status: 'completed', parents: ['J10'],
        input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J10', group_name: 'particles_class_0', type: 'particle'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 95000, passthrough: false}, {name: 'volume', type: 'volume', num_items: 1, passthrough: false}],
        params_spec: {}, params_base: {refine_symmetry: {value: 'C1', title: 'Symmetry'}, sigma_prior_r: {value: 15}, sigma_prior_s: {value: 7}}}),
      jbuf({uid: 'J22', type: 'nonuniform_refine_new', title: 'New Job J22', status: 'completed', parents: ['J18'],
        input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J18', group_name: 'particles', type: 'particle'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 95000, passthrough: false}, {name: 'volume', type: 'volume', num_items: 1, passthrough: false}],
        params_spec: {refine_symmetry: {value: 'C2'}}, params_base: {refine_symmetry: {value: 'C1'}}}),
      jbuf({uid: 'J44', type: 'new_local_refine', title: 'New Job J44', status: 'completed', parents: ['J22'],
        input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: 'J22', group_name: 'particles', type: 'particle'}]}],
        output_result_groups: [{name: 'particles', type: 'particle', num_items: 95000, passthrough: false}, {name: 'volume', type: 'volume', num_items: 1, passthrough: false}],
        params_spec: {}, params_base: {refine_symmetry: {value: 'C1'}, sigma_prior_r: {value: 15}, sigma_prior_s: {value: 7}, compute_num_gpus: {value: 4}}}),
    ]);

    const cards = await h2.cards();
    const t1 = cards.includes('J1') ? await h2.cardText('J1') : '';
    const t2 = cards.includes('J2') ? await h2.cardText('J2') : '';
    const t6 = cards.includes('J6') ? await h2.cardText('J6') : '';
    const t10 = cards.includes('J10') ? await h2.cardText('J10') : '';
    const t18 = cards.includes('J18') ? await h2.cardText('J18') : '';
    const t22 = cards.includes('J22') ? await h2.cardText('J22') : '';
    const t44 = cards.includes('J44') ? await h2.cardText('J44') : '';
    const stgs = await o.p.$$eval('#jobList li', ls => Object.fromEntries(ls.map(li => [li.dataset.job, li.querySelector('.stg').textContent])));
    const ph18 = await o.p.$eval('#jobList li[data-job="J18"] input.jobLabel', el => el.placeholder);
    const opt44 = await o.p.$eval('#finalSel option[value="J44"]', el => el.textContent);

    // Custom jobLabel still overrides humanized title, and clearing restores humanized title
    const sel18 = '#jobList li[data-job="J18"] input.jobLabel';
    await o.p.fill(sel18, 'apo C1');
    await o.p.press(sel18, 'Tab');
    const t18Custom = await h2.cardText('J18');
    await o.p.fill(sel18, '');
    await o.p.press(sel18, 'Tab');

    const partABC = JSON.stringify(cards) === JSON.stringify(['J1', 'J2', 'J6', 'J10', 'J18', 'J22', 'J44']) &&
      t1.includes('Import Movies') && !/New Job|\[object/i.test(t1) && t1.includes('300 kV · 52 e⁻/Å²') &&
      t2.includes('Patch Motion Correction') && !/New Job/i.test(t2) && t2.includes('2× F-crop') && !/\b0\b/.test(t2) &&
      t6.includes('Extract From Micrographs') && t6.includes('box 256 px · crop 128 px') &&
      t10.startsWith('3D classification') && stgs.J10 === '3D classification' && stgs.J11 === 'Other' &&
      t18.includes('Homogeneous Refinement') && !/New Job/i.test(t18) && ph18 === 'Homogeneous Refinement' &&
      t18.includes('C1 symmetry') && !/\b15\s*°|\b7\s*Å/.test(t18) &&
      t18Custom.includes('J18 · apo C1') && !t18Custom.includes('Homogeneous Refinement') &&
      t22.includes('Non-uniform Refinement') && t22.includes('C2 symmetry') && !t22.includes('C1 symmetry') &&
      t44.includes('Local Refinement') && !/New Job/i.test(t44) && opt44.includes('Local Refinement') &&
      t44.includes('C1 symmetry') && /\b15\s*°/.test(t44) && /\b7\s*Å/.test(t44);

    // (d) Select J18 in #jobList without stealing jobLabel focus, save #stepParams note via #stepSave, verify invariants & round-trip
    await o.p.click(sel18);
    const uiSel = await o.p.evaluate(() => ({
      focusedLabel: !!(document.activeElement && document.activeElement.matches('#jobList li[data-job="J18"] input.jobLabel')),
      boxOpen: document.getElementById('stepBox').open,
      saveHidden: document.getElementById('stepSave').hidden,
      saveText: document.getElementById('stepSave').textContent,
      delHidden: document.getElementById('stepDel').hidden,
      upHidden: document.getElementById('stepUp').hidden,
      downHidden: document.getElementById('stepDown').hidden,
      paramsVal: document.getElementById('stepParams').value,
    }));
    await o.p.fill('#stepParams', '  catalytic mask  ');
    await o.p.click('#stepSave');
    const t18Note = await h2.cardText('J18');
    const f18 = await h2.flowText('J18'), f22 = await h2.flowText('J22');

    await o.p.selectOption('#o-widthMM', '89');
    const boxes89 = await h2.svgBoxes(await h2.exportSvg());
    await o.p.selectOption('#o-widthMM', '183');
    const svgBefore = await h2.svg();
    const projDl = await h2.download('#projSave');
    const proj = JSON.parse(projDl.buf.toString('utf8'));
    await o.p.click('#clearBtn');
    const afterClear = await o.p.evaluate(() => ({
      saveHidden: document.getElementById('stepSave').hidden,
      paramsVal: document.getElementById('stepParams').value,
      hasSvg: !!document.querySelector('#paper svg'),
    }));

    await o.p.setInputFiles('#projOpen', {name: 'note-roundtrip.json', mimeType: 'application/json', buffer: projDl.buf});
    await o.p.waitForTimeout(300);
    const svgAfter = await h2.svg();
    await o.p.click('#jobList li[data-job="J18"]');
    const reopenedParams = await o.p.$eval('#stepParams', el => el.value);
    const boxes = await h2.svgBoxes(await h2.exportSvg());

    await o.p.fill('#stepParams', '   ');
    await o.p.click('#stepSave');
    const t18Cleared = await h2.cardText('J18');
    const projCleared = JSON.parse((await h2.download('#projSave')).buf.toString('utf8'));

    const j18Proj = proj.jobs && proj.jobs.J18, j44Proj = proj.jobs && proj.jobs.J44;
    const partD = uiSel.focusedLabel && uiSel.boxOpen && !uiSel.saveHidden && uiSel.saveText === 'Update J18 note' &&
      uiSel.delHidden && uiSel.upHidden && uiSel.downHidden && uiSel.paramsVal === '' &&
      t18Note.includes('Homogeneous Refinement') && t18Note.includes('C1 symmetry · catalytic mask') &&
      f18 === '95,000 particles (52.8%)' && f22 === '95,000 particles (100%)' &&
      proj.schemaVersion === 1 && j18Proj && j18Proj.type === 'homo_refine_new' &&
      JSON.stringify(j18Proj.parents) === JSON.stringify(['J10']) &&
      j18Proj.output_result_groups.length === 2 && j18Proj.output_result_groups[0].num_items === 95000 &&
      !j18Proj.manual && !j18Proj.auto && j18Proj.note === 'catalytic mask' &&
      j44Proj && j44Proj.params_base && !('compute_num_gpus' in j44Proj.params_base) &&
      afterClear.saveHidden && afterClear.paramsVal === '' && !afterClear.hasSvg &&
      svgAfter === svgBefore && reopenedParams === 'catalytic mask' &&
      boxes89.clipped.length === 0 && pairOverlaps(boxes89.cards).length === 0 &&
      boxes.clipped.length === 0 && pairOverlaps(boxes.cards).length === 0 &&
      !t18Cleared.includes('catalytic mask') && t18Cleared.includes('C1 symmetry') &&
      projCleared.jobs.J18.note === undefined && o.errs.length === 0;

    check('params-base-placeholder-title-and-note', partABC && partD,
      JSON.stringify({partABC, partD, f18, f22, uiSel, t18Note, afterClear, reopenedParams, clip89: boxes89.clipped, clip: boxes.clipped, errs: o.errs}));
  });
  await o.close();
});
