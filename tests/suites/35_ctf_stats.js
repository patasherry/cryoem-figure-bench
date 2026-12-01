// CTF statistics on CTF estimation and exposure curation cards (#10) and CryoSPARC v5 STAGES coverage (#3).
const {suite, near} = require('../lib/harness');

function makeNpy(n, fields, fillRow, major = 1) {
  const dParts = [], writers = [];
  let stride = 0;
  for (const f of fields) {
    const [name, dt, shape] = f;
    const mult = shape ? shape.reduce((a, x) => a * x, 1) : 1;
    const shapeTxt = shape ? ', (' + shape.join(', ') + (shape.length === 1 ? ',' : '') + ')' : '';
    dParts.push("('" + name + "', '" + dt + "'" + shapeTxt + ")");
    const le = dt[0] !== '>', code = dt.replace(/^[<>=|]/, '');
    const elemSz = code === 'u8' || code === 'f8' ? 8 : 4;
    writers.push({name, code, le, off: stride, mult, elemSz});
    stride += elemSz * mult;
  }
  const dict = "{'descr': [" + dParts.join(', ') + "], 'fortran_order': False, 'shape': (" + n + ",), }";
  const pfx = major === 1 ? 10 : 12;
  const padLen = Math.ceil((pfx + dict.length + 1) / 64) * 64 - pfx;
  const hdr = dict + ' '.repeat(padLen - dict.length - 1) + '\n';
  const buf = Buffer.alloc(pfx + padLen + n * stride);
  buf[0] = 0x93; buf.write('NUMPY', 1, 'ascii'); buf[6] = major; buf[7] = 0;
  if (major === 1) buf.writeUInt16LE(padLen, 8); else buf.writeUInt32LE(padLen, 8);
  buf.write(hdr, pfx, 'ascii');
  const dv = new DataView(buf.buffer, buf.byteOffset + pfx + padLen, n * stride);
  for (let i = 0; i < n; i++) {
    const row = fillRow(i), base = i * stride;
    for (const w of writers) {
      const v = row[w.name];
      if (w.mult > 1) {
        const arr = Array.isArray(v) ? v : new Array(w.mult).fill(v || 0);
        for (let k = 0; k < w.mult; k++) {
          if (w.code === 'u4') dv.setUint32(base + w.off + k * 4, arr[k] || 0, w.le);
          else if (w.code === 'f8') dv.setFloat64(base + w.off + k * 8, arr[k] || 0, w.le);
          else dv.setFloat32(base + w.off + k * 4, arr[k] || 0, w.le);
        }
      } else if (w.code === 'u8') {
        dv.setBigUint64(base + w.off, BigInt(v == null ? i + 1 : v), w.le);
      } else if (w.code === 'u4') {
        dv.setUint32(base + w.off, v || 0, w.le);
      } else if (w.code === 'f8') {
        dv.setFloat64(base + w.off, v == null ? 0 : v, w.le);
      } else {
        dv.setFloat32(base + w.off, v == null ? 0 : v, w.le);
      }
    }
  }
  return buf;
}

function parseCtfCard(txt) {
  const s = String(txt || '');
  const fm = /ctf\s*fit[^0-9]*(\d+(?:\.\d+)?)\s*Å/i.exec(s);
  const dm = /defocus[^0-9]*(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)\s*(?:µm|μm)/i.exec(s);
  return {hasCtf: /ctf\s*fit|defocus/i.test(s), fit: fm ? parseFloat(fm[1]) : NaN, df5: dm ? parseFloat(dm[1]) : NaN, df95: dm ? parseFloat(dm[2]) : NaN};
}

const memFile = (name, buf, mimeType = 'application/octet-stream') => ({name, mimeType, buffer: Buffer.isBuffer(buf) ? buf : Buffer.from(buf)});
const jobBuf = (name, obj) => memFile(name, JSON.stringify(obj), 'application/json');

suite('35_ctf_stats', async ({check, attempt, open, H, allJobs, syn, EXP, overlaps}) => {
  // 1. Baseline without .cs files: J3 and J4 show no CTF stats in allJobs() or #example
  let o = await open(), h = H(o.p);
  await attempt('baseline-no-cs', async () => {
    await h.loadFiles(allJobs());
    const cards1 = await h.cards();
    const c3a = parseCtfCard(await h.cardText('J3')), c4a = parseCtfCard(await h.cardText('J4'));
    await h.example();
    const cards2 = await h.cards();
    const c3b = parseCtfCard(await h.cardText('J3')), c4b = parseCtfCard(await h.cardText('J4'));
    check('baseline-no-cs', cards1.includes('J3') && cards1.includes('J4') && !c3a.hasCtf && !c4a.hasCtf &&
      cards2.length === 15 && !c3b.hasCtf && !c4b.hasCtf && o.errs.length === 0,
      JSON.stringify({c3a, c4a, c3b, c4b, errs: o.errs}));
  });

  // 2. Primary synthetic check: J4 displays expected median CTF fit (A) and 5th-95th pct mean defocus (um)
  await attempt('j4-ctf-stats', async () => {
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('J4_exposures_accepted.cs')]));
    const txt4 = await h.cardText('J4'), txt3 = await h.cardText('J3');
    const c4 = parseCtfCard(txt4), c3 = parseCtfCard(txt3);
    const warns = await h.warnings(), flow5 = await h.flowText('J5');
    check('j4-ctf-stats',
       EXP.ctf && near(c4.fit, EXP.ctf.fit_median_A, 0.05) &&
      near(c4.df5, EXP.ctf.defocus_p5_um, 0.05) && near(c4.df95, EXP.ctf.defocus_p95_um, 0.05) &&
      !c3.hasCtf && warns.length === 0 && flow5 && flow5.startsWith('4,390 micrographs') && o.errs.length === 0,
      JSON.stringify({txt4, c4, exp: EXP.ctf, warns, flow5, errs: o.errs}));
  });

  // 3. Row-count preference in both load orders: 4,390-row accepted .cs beats 4,000-row J4_000 .cs
  await attempt('row-count-preference', async () => {
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('J4_000_exposures_accepted.cs'), syn('J4_exposures_accepted.cs')]));
    const cA = parseCtfCard(await h.cardText('J4')), wA = await h.warnings();

    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('J4_exposures_accepted.cs'), syn('J4_000_exposures_accepted.cs')]));
    const cB = parseCtfCard(await h.cardText('J4')), wB = await h.warnings();

    const ok = near(cA.fit, EXP.ctf.fit_median_A, 0.05) && near(cA.df5, EXP.ctf.defocus_p5_um, 0.05) && near(cA.df95, EXP.ctf.defocus_p95_um, 0.05) &&
      near(cB.fit, EXP.ctf.fit_median_A, 0.05) && near(cB.df5, EXP.ctf.defocus_p5_um, 0.05) && near(cB.df95, EXP.ctf.defocus_p95_um, 0.05) &&
      wA.some(t => t.startsWith('J4_000_exposures_accepted.cs has 4,000 rows')) &&
      wB.some(t => t.startsWith('J4_000_exposures_accepted.cs has 4,000 rows')) && o.errs.length === 0;
    check('row-count-preference', ok, JSON.stringify({cA, cB, wA, wB, errs: o.errs}));
  });

  // 4. J3 (CTF estimation) card and standalone .cs without job.json
  await attempt('j3-and-standalone-ctf', async () => {
    await o.p.click('#clearBtn');
    const j3Buf = makeNpy(4812, [['uid', '<u8'], ['ctf/ctf_fit_to_A', '<f4'], ['ctf/df1_A', '<f4'], ['ctf/df2_A', '<f4']], i => {
      const df1 = 7500 + (i / 4811) * 14000;
      return {'uid': i + 1, 'ctf/ctf_fit_to_A': 3.20, 'ctf/df1_A': df1, 'ctf/df2_A': df1 + 1000};
    });
    await h.loadFiles(allJobs().concat([syn('J4_exposures_accepted.cs')]));
    await o.p.setInputFiles('#fileIn', [memFile('J3_exposures.cs', j3Buf)]);
    await o.p.waitForTimeout(250);
    const c3 = parseCtfCard(await h.cardText('J3')), c4 = parseCtfCard(await h.cardText('J4')), warns = await h.warnings();

    await o.p.click('#clearBtn');
    const soloBuf = makeNpy(200, [['uid', '<u8'], ['ctf/ctf_fit_to_A', '<f4'], ['ctf/df1_A', '<f4'], ['ctf/df2_A', '<f4']], i => {
      const df = 10000 + (i / 199) * 12000;
      return {'uid': i + 1, 'ctf/ctf_fit_to_A': 2.90, 'ctf/df1_A': df, 'ctf/df2_A': df};
    });
    await o.p.setInputFiles('#fileIn', [memFile('exposures_accepted.cs', soloBuf)]);
    await o.p.waitForTimeout(250);
    const soloCards = await h.cards(), cSolo = parseCtfCard(await h.cardText('J1'));

    const ok = near(c3.fit, 3.20, 0.05) && near(c3.df5, 0.87, 0.05) && near(c3.df95, 2.13, 0.05) &&
      near(c4.fit, EXP.ctf.fit_median_A, 0.05) && warns.length === 0 &&
      JSON.stringify(soloCards) === JSON.stringify(['J1']) &&
      near(cSolo.fit, 2.90, 0.05) && near(cSolo.df5, 1.06, 0.05) && near(cSolo.df95, 2.14, 0.05) && o.errs.length === 0;
    check('j3-and-standalone-ctf', ok, JSON.stringify({c3, c4, warns, soloCards, cSolo, errs: o.errs}));
  });

  // 5. Large (> 300 KB) accepted exposures .cs beyond the 128 KB header probe
  await attempt('large-cs-beyond-128kb', async () => {
    await o.p.click('#clearBtn');
    const bigJ4 = {
      uid: 'J4', type: 'curate_exposures_v2', title: 'Curate Large Dataset', status: 'completed',
      parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'exposures_accepted', type: 'exposure', num_items: 12000, passthrough: false}],
      params_spec: {}
    };
    const bigCs = makeNpy(12000, [['uid', '<u8'], ['pad', '<u8'], ['ctf/ctf_fit_to_A', '<f4'], ['ctf/df1_A', '<f4'], ['ctf/df2_A', '<f4']], i => (
      i < 6000
        ? {'uid': i + 1, 'pad': 0, 'ctf/ctf_fit_to_A': 2.50, 'ctf/df1_A': 8000, 'ctf/df2_A': 8000}
        : {'uid': i + 1, 'pad': 0, 'ctf/ctf_fit_to_A': 5.50, 'ctf/df1_A': 24000, 'ctf/df2_A': 24000}
    ));
    await o.p.setInputFiles('#fileIn', [jobBuf('J4_job.json', bigJ4), memFile('J4_exposures_accepted.cs', bigCs)]);
    await o.p.waitForTimeout(300);
    const c = parseCtfCard(await h.cardText('J4')), warns = await h.warnings();
    check('large-cs-beyond-128kb', bigCs.length > 300000 && near(c.fit, 4.00, 0.05) && near(c.df5, 0.80, 0.05) && near(c.df95, 2.40, 0.05) && warns.length === 0 && o.errs.length === 0,
      JSON.stringify({bytes: bigCs.length, c, warns, errs: o.errs}));
  });

  // 6. .npy v2.0 header, 3-tuple subshape column, <f8 float64, NaN/Inf filtering, and df1_A-only fallback
  await attempt('dtype-v2-f8-subshape-nan-df1only', async () => {
    await o.p.click('#clearBtn');
    const j4v2 = {
      uid: 'J4', type: 'curate_exposures_v2', title: 'Curate v2', status: 'completed',
      parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'exposures_accepted', type: 'exposure', num_items: 210, passthrough: false}],
      params_spec: {}
    };
    const v2Cs = makeNpy(210, [
      ['micrograph_blob/shape', '<u4', [2]],
      ['pose', '<f4', [3]],
      ['ctf/ctf_fit_to_A', '<f8'],
      ['ctf/df1_A', '<f8'],
      ['ctf/df2_A', '<f8']
    ], i => {
      if (i < 10) return {'micrograph_blob/shape': [4096, 4096], 'pose': [1, 2, 3], 'ctf/ctf_fit_to_A': i % 2 ? NaN : Infinity, 'ctf/df1_A': NaN, 'ctf/df2_A': Infinity};
      const k = i - 10, df = 10000 + (k / 199) * 12000;
      return {'micrograph_blob/shape': [4096, 4096], 'pose': [0.1, 0.2, 0.3], 'ctf/ctf_fit_to_A': 3.40, 'ctf/df1_A': df - 500, 'ctf/df2_A': df + 500};
    }, 2);
    await o.p.setInputFiles('#fileIn', [jobBuf('J4_job.json', j4v2), memFile('J4_exposures_accepted.cs', v2Cs)]);
    await o.p.waitForTimeout(250);
    const txtA = await h.cardText('J4'), cA = parseCtfCard(txtA);

    await o.p.click('#clearBtn');
    const j3df1 = {
      uid: 'J3', type: 'patch_ctf_estimation_multi', title: 'Patch CTF', status: 'completed',
      parents: [], input_slot_groups: [],
      output_result_groups: [{name: 'exposures', type: 'exposure', num_items: 100, passthrough: false}],
      params_spec: {}
    };
    const df1OnlyCs = makeNpy(100, [['uid', '<u8'], ['ctf/ctf_fit_to_A', '<f4'], ['ctf/df1_A', '<f4']], i => ({
      'uid': i + 1, 'ctf/ctf_fit_to_A': 4.25, 'ctf/df1_A': 9000 + (i / 99) * 12000
    }));
    await o.p.setInputFiles('#fileIn', [jobBuf('J3_job.json', j3df1), memFile('J3_exposures.cs', df1OnlyCs)]);
    await o.p.waitForTimeout(250);
    const cB = parseCtfCard(await h.cardText('J3'));

    await o.p.click('#clearBtn');
    const bigF8Cs = makeNpy(2, [['ctf/ctf_fit_to_A', '<f8'], ['ctf/df1_A', '<f8'], ['ctf/df2_A', '<f8']], () => ({
      'ctf/ctf_fit_to_A': 3.50, 'ctf/df1_A': 1e308, 'ctf/df2_A': 1e308
    }));
    await o.p.setInputFiles('#fileIn', [jobBuf('J3_job.json', {...j3df1, output_result_groups: [{name: 'exposures', type: 'exposure', num_items: 2, passthrough: false}]}), memFile('J3_exposures.cs', bigF8Cs)]);
    await o.p.waitForTimeout(200);
    const txtBig = await h.cardText('J3');

    const ok = !txtA.includes('NaN') && near(cA.fit, 3.40, 0.05) && near(cA.df5, 1.06, 0.05) && near(cA.df95, 2.14, 0.05) &&
      near(cB.fit, 4.25, 0.05) && near(cB.df5, 0.96, 0.05) && near(cB.df95, 2.04, 0.05) &&
      !txtBig.includes('NaN') && !txtBig.includes('Infinity') && /1e\+304/.test(txtBig) && o.errs.length === 0;
    check('dtype-v2-f8-subshape-nan-df1only', ok, JSON.stringify({txtA, cA, cB, txtBig, errs: o.errs}));
  });

  // 7. Rejected, incomplete, and particle .cs files never show CTF stats on cards
  await attempt('non-exposure-ignored', async () => {
    await o.p.click('#clearBtn');
    const mk = n => makeNpy(n, [['uid', '<u8'], ['ctf/ctf_fit_to_A', '<f4'], ['ctf/df1_A', '<f4'], ['ctf/df2_A', '<f4']], i => ({
      'uid': i + 1, 'ctf/ctf_fit_to_A': 3.50, 'ctf/df1_A': 12000, 'ctf/df2_A': 14000
    }));
    await h.loadFiles(allJobs());
    await o.p.setInputFiles('#fileIn', [
      memFile('J4_exposures_rejected.cs', mk(422)),
      memFile('J2_micrographs_incomplete.cs', mk(10)),
      memFile('J8_particles_selected.cs', mk(100)),
      memFile('J8_particles_excluded.cs', mk(100)),
    ]);
    await o.p.waitForTimeout(250);
    const anyCtf = [];
    for (const u of ['J2', 'J3', 'J4', 'J8']) {
      if (parseCtfCard(await h.cardText(u)).hasCtf) anyCtf.push(u);
    }
    check('non-exposure-ignored', anyCtf.length === 0 && o.errs.length === 0, JSON.stringify({anyCtf, errs: o.errs}));
  });

  // 8. Exported SVG geometry (183 mm & 89 mm, including media on J4) and project JSON round-trip
  await attempt('project-roundtrip-and-geometry', async () => {
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('J4_exposures_accepted.cs'), syn('J13_fsc.txt'), syn('J13_map_sharp.mrc'), syn('J7_2D_classes.png')]));
    const box183 = await h.svgBoxes(await h.exportSvg(), 2);
    await o.p.selectOption('#o-widthMM', '89');
    const box89 = await h.svgBoxes(await h.exportSvg(), 2);
    // Also attach image to J4 at 89 mm so narrow half-width card layout (tw = cw * 0.5) never clips 'um'
    await o.p.selectOption('#imgList select[data-img="0"]', 'J4');
    const box89Media = await h.svgBoxes(await h.exportSvg(), 2);
    const c89Media = parseCtfCard(await h.cardText('J4'));
    await o.p.selectOption('#imgList select[data-img="0"]', 'J7');
    await o.p.selectOption('#o-widthMM', '183');

    const countOverlaps = cards => {
      let n = 0;
      for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) if (overlaps(cards[i], cards[j])) n++;
      return n;
    };

    const beforeSvg = await h.svg();
    const saved = await h.download('#projSave');
    const proj = JSON.parse(saved.buf.toString('utf8'));
    await o.p.click('#clearBtn');
    const cleared = !(await o.p.$('#paper svg'));
    await o.p.setInputFiles('#projOpen', [memFile(saved.name, saved.buf, 'application/json')]);
    await o.p.waitForTimeout(250);
    const afterSvg = await h.svg();
    const cAfter = parseCtfCard(await h.cardText('J4'));

    const ok = box183.clipped.length === 0 && countOverlaps(box183.cards) === 0 &&
      box89.clipped.length === 0 && countOverlaps(box89.cards) === 0 &&
      box89Media.clipped.length === 0 && countOverlaps(box89Media.cards) === 0 &&
      near(c89Media.fit, EXP.ctf.fit_median_A, 0.05) && near(c89Media.df5, EXP.ctf.defocus_p5_um, 0.05) && near(c89Media.df95, EXP.ctf.defocus_p95_um, 0.05) &&
      proj.schemaVersion === 1 && cleared && afterSvg === beforeSvg &&
      near(cAfter.fit, EXP.ctf.fit_median_A, 0.05) && near(cAfter.df5, EXP.ctf.defocus_p5_um, 0.05) && near(cAfter.df95, EXP.ctf.defocus_p95_um, 0.05) &&
      o.errs.length === 0;
    check('project-roundtrip-and-geometry', ok, JSON.stringify({
      clip183: box183.clipped, clip89: box89.clipped, clip89Media: box89Media.clipped,
      c89Media, schema: proj.schemaVersion, cleared, sameSvg: afterSvg === beforeSvg, cAfter, errs: o.errs
    }));
  });

  // 9. P1 stages unchanged and CryoSPARC v5 job families (#3 O-3) map cleanly without falling into Other
  await attempt('p1-stages-unchanged', async () => {
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs());
    const stgs = await o.p.$$eval('#jobList li', ls => Object.fromEntries(ls.map(li => [li.dataset.job, li.querySelector('.stg').textContent])));
    const fin = await o.p.$eval('#finalSel', el => el.value);
    const want = {
      J1: 'Import', J2: 'Motion correction', J3: 'CTF estimation', J4: 'Exposure curation',
      J5: 'Particle picking', J6: 'Extraction', J7: '2D classification', J8: '2D classification',
      J9: 'Ab-initio', J10: '3D classification', J11: 'Refinement', J12: 'CTF / motion refinement',
      J13: 'Refinement', J14: 'Post-processing', J15: '2D classification', J16: 'Refinement'
    };
    check('p1-stages-unchanged', JSON.stringify(stgs) === JSON.stringify(want) && fin === 'J14' && o.errs.length === 0,
      JSON.stringify({stgs, fin, errs: o.errs}));
  });

  await attempt('v5-stages', async () => {
    await o.p.click('#clearBtn');
    const v5Types = [
      ['J1', 'rtp_exposure_export', 'Exposure curation'],
      ['J2', 'micrograph_denoiser', 'Motion correction'],
      ['J3', 'micrograph_junk_detector', 'Exposure curation'],
      ['J4', 'topaz_denoise', 'Particle picking'],
      ['J5', 'rtp_particle_export', 'Extraction'],
      ['J6', 'particle_sets', 'Extraction'],
      ['J7', 'remove_duplicates', 'Extraction'],
      ['J8', 'subset_particles_by_stat', 'Extraction'],
      ['J9', 'homo_abinit_refine', 'Ab-initio'],
      ['J10', 'var_3D_disp', '3D classification'],
      ['J11', 'flex_data_prep', '3D classification'],
      ['J12', 'flex_train', '3D classification'],
      ['J13', 'flex_reconstruct', 'Refinement'],
      ['J14', 'flex_highres_reconstruct', 'Refinement'],
      ['J15', 'ews_correct', 'Refinement'],
      ['J16', 'orientation_diagnostics', 'Post-processing'],
      ['J17', 'volume_denoiser', 'Post-processing'],
      ['J18', 'sym_expand', '3D classification'],
      ['J19', 'particle_subtract', '3D classification'],
    ];
    const files = v5Types.map(([uid, type], idx) => jobBuf(uid + '_job.json', {
      uid, type, title: type, status: 'completed',
      parents: idx ? [v5Types[idx - 1][0]] : [],
      input_slot_groups: [], output_result_groups: [{name: 'particles', type: 'particle', num_items: 1000, passthrough: false}],
      params_spec: {}
    }));
    await o.p.setInputFiles('#fileIn', files);
    await o.p.waitForTimeout(300);
    const stgs = await o.p.$$eval('#jobList li', ls => Object.fromEntries(ls.map(li => [li.dataset.job, li.querySelector('.stg').textContent])));
    const fin = await o.p.$eval('#finalSel', el => el.value);
    const bad = v5Types.filter(([uid, , expStg]) => stgs[uid] !== expStg || stgs[uid] === 'Other');
    // J18 (sym_expand) and J19 (particle_subtract) are not in LATE, so defaultFinal picks J17 (volume_denoiser, Post-processing)
    check('v5-stages', Object.keys(stgs).length === v5Types.length && bad.length === 0 && fin === 'J17' && o.errs.length === 0,
      JSON.stringify({stgs, bad, fin, errs: o.errs}));
  });

  // 11. 4-column .cs with per-row ctf/df2_A = NaN fallback and null/nameless output_result_groups guard
  await attempt('df2-nan-and-null-group-guard', async () => {
    await o.p.click('#clearBtn');
    const j4 = {
      uid: 'J4', type: 'curate_exposures_v2', title: 'Curate Partial Defocus', status: 'completed',
      parents: [], input_slot_groups: [],
      output_result_groups: [{type: 'exposure'}, {name: 'exposures_accepted', type: 'exposure', num_items: 110, passthrough: false}],
      params_spec: {}
    };
    const j14 = {
      uid: 'J14', type: 'sharpen', title: 'Sharpen', status: 'completed',
      parents: ['J4'], input_slot_groups: [{name: 'exposures', type: 'exposure', connections: [{job_uid: 'J4', group_name: 'exposures_accepted', type: 'exposure'}]}],
      output_result_groups: [{name: 'volume', type: 'volume', num_items: 1, passthrough: false}],
      params_spec: {}
    };
    const j20Side = {
      uid: 'J20', type: 'curate_exposures_v2', title: 'Side Malformed Groups', status: 'completed',
      parents: [], input_slot_groups: [],
      output_result_groups: [null, {name: 'exposures_accepted', type: 'exposure', num_items: 999, passthrough: false}],
      params_spec: {}
    };
    const nanDf2Cs = makeNpy(110, [['uid', '<u8'], ['ctf/ctf_fit_to_A', '<f4'], ['ctf/df1_A', '<f4'], ['ctf/df2_A', '<f4']], i => {
      if (i < 10) return {'uid': i + 1, 'ctf/ctf_fit_to_A': i % 2 ? NaN : -1, 'ctf/df1_A': NaN, 'ctf/df2_A': Infinity};
      const k = i - 10;
      return {'uid': i + 1, 'ctf/ctf_fit_to_A': 3.50, 'ctf/df1_A': 10000 + (k / 99) * 10000, 'ctf/df2_A': NaN};
    });
    await o.p.setInputFiles('#fileIn', [
      jobBuf('J4_job.json', j4),
      jobBuf('J14_job.json', j14),
      jobBuf('J20_job.json', j20Side),
      memFile('exposures_accepted.cs', nanDf2Cs),
    ]);
    await o.p.waitForTimeout(250);
    const txt4 = await h.cardText('J4'), c4 = parseCtfCard(txt4), warns = await h.warnings();
    check('df2-nan-and-null-group-guard',
      !txt4.includes('NaN') && near(c4.fit, 3.50, 0.05) && near(c4.df5, 1.05, 0.05) && near(c4.df95, 1.95, 0.05) &&
      warns.length === 0 && o.errs.length === 0,
      JSON.stringify({txt4, c4, warns, errs: o.errs}));
  });

  await o.close();
});
