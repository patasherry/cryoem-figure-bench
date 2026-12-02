// Project folder loading: 300 jobs + 3,000 other files in < 3 s, skipping nested non-job files without reading them, keeping top-level FSC/image/PDB, and showing "Read N jobs" progress.
const fs = require('fs');
const os = require('os');
const path = require('path');
const {suite, near} = require('../lib/harness');

suite('15_folder', async ({check, attempt, open, H, syn, EXP}) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cfb-folder-'));
  try {
    const projDir = path.join(tmpRoot, 'P99');
    fs.mkdirSync(projDir, {recursive: true});
    const tinyPng = fs.readFileSync(syn('J7_2D_classes.png'));
    const fscXml299 = fs.readFileSync(syn('J13_fsc_corrected.xml'), 'utf8').replace(/J13/g, 'J299');
    const fscXml300 = fscXml299.replace(/J299/g, 'J300');
    const jobDocs = [];

    for (let i = 1; i <= 300; i++) {
      const uid = 'J' + i, jDir = path.join(projDir, uid);
      fs.mkdirSync(jDir, {recursive: true});
      let doc;
      if (i <= 13) {
        doc = JSON.parse(fs.readFileSync(syn('P1', uid, 'job.json'), 'utf8'));
        doc.project_uid = 'P99';
        if (i === 13) doc.children = ['J299'];
      } else if (i <= 298) {
        const par = i % 3 === 0 ? 'J10' : i % 3 === 1 ? 'J8' : 'J6';
        const grp = par === 'J10' ? 'particles_class_0' : 'particles';
        doc = {
          project_uid: 'P99', uid, uid_num: i,
          type: i % 5 === 0 ? 'hetero_refine' : 'class_2D',
          title: 'Exploratory branch ' + uid,
          status: i % 17 === 0 ? 'failed' : 'completed',
          parents: [par], children: [],
          input_slot_groups: [{name: 'particles', type: 'particle', connections: [{job_uid: par, group_name: grp, type: 'particle'}]}],
          output_result_groups: [{uid: uid + '-G1', name: 'particles', title: 'Particles', type: 'particle', num_items: 120000 + i, passthrough: false}],
          params_spec: {class2D_K: {value: 50}},
        };
      } else if (i === 299) {
        doc = {
          project_uid: 'P99', uid: 'J299', uid_num: 299,
          type: 'nonuniform_refine_new', title: 'Final Non-uniform Refinement', status: 'completed',
          parents: ['J11', 'J13'], children: ['J300'],
          input_slot_groups: [
            {name: 'particles', type: 'particle', connections: [{job_uid: 'J13', group_name: 'particles', type: 'particle'}]},
            {name: 'volume', type: 'volume', connections: [{job_uid: 'J11', group_name: 'volume', type: 'volume'}]},
          ],
          output_result_groups: [
            {uid: 'J299-G1', name: 'particles', title: 'Particles', type: 'particle', num_items: 512004, passthrough: false},
            {uid: 'J299-G2', name: 'volume', title: 'Volume', type: 'volume', num_items: 1, passthrough: false},
          ],
          params_spec: {refine_symmetry: {value: 'C2'}},
        };
      } else {
        doc = {
          project_uid: 'P99', uid: 'J300', uid_num: 300,
          type: 'sharpen', title: 'Sharpening Tools', status: 'completed',
          parents: ['J299'], children: [],
          input_slot_groups: [{name: 'volume', type: 'volume', connections: [{job_uid: 'J299', group_name: 'volume', type: 'volume'}]}],
          output_result_groups: [{uid: 'J300-G1', name: 'volume', title: 'Volume', type: 'volume', num_items: 1, passthrough: false}],
          params_spec: {sharpen_bfactor: {value: -85}},
        };
      }
      const txt = JSON.stringify(doc);
      jobDocs.push({uid, txt});
      fs.writeFileSync(path.join(jDir, 'job.json'), txt);

      // 10 nested non-job files per job x 300 jobs = 3,000 nested junk files
      fs.writeFileSync(path.join(jDir, uid + '_001_particles.cs'), 'not-npy');
      fs.writeFileSync(path.join(jDir, uid + '_passthrough_particles.cs'), 'not-npy');
      fs.writeFileSync(path.join(jDir, uid + '_001_volume_map.mrc'), 'not-mrc');
      fs.writeFileSync(path.join(jDir, uid + '_001_volume_mask.mrc'), 'not-mrc');
      fs.writeFileSync(path.join(jDir, uid + '_stream.txt'), 'stream log line\n');
      if (i <= 50) {
        fs.writeFileSync(path.join(jDir, uid + '_thumb.png'), tinyPng);
        fs.writeFileSync(path.join(jDir, uid + '_draft.pdb'), 'REMARK empty\nEND\n');
        fs.writeFileSync(path.join(jDir, 'events.json'), '{corrupt');
      } else {
        fs.writeFileSync(path.join(jDir, uid + '_fsc_iteration.txt'), 'iter log\n');
        fs.writeFileSync(path.join(jDir, uid + '_stats.csv'), 'col1,col2\na,b\n');
        fs.writeFileSync(path.join(jDir, uid + '_trace.dat'), 'raw trace\n');
      }
      if (i <= 10) {
        const gDir = path.join(jDir, 'gridfs_data');
        fs.mkdirSync(gDir, {recursive: true});
        fs.writeFileSync(path.join(gDir, 'gridfsdata_0.dat'), 'gridfs');
        fs.writeFileSync(path.join(gDir, 'events.json'), '{corrupt');
      } else {
        fs.writeFileSync(path.join(jDir, uid + '_half_map_A.mrc'), 'not-mrc');
        fs.writeFileSync(path.join(jDir, uid + '_half_map_B.mrc'), 'not-mrc');
      }
    }

    // Non-job subdirectory and top-level files (valid FSC, PNG, PDB, manifest + skipped .mrc/.cs/.DS_Store)
    const expDir = path.join(projDir, 'exports', 'J1');
    fs.mkdirSync(expDir, {recursive: true});
    fs.writeFileSync(path.join(expDir, 'job.json'), '{corrupt');
    fs.writeFileSync(path.join(projDir, '.DS_Store'), 'junk');
    fs.writeFileSync(path.join(projDir, 'J299_volume.mrc'), 'not-mrc');
    fs.writeFileSync(path.join(projDir, 'J299_particles.cs'), 'not-npy');
    fs.writeFileSync(path.join(projDir, 'J299_fsc_corrected.xml'), fscXml299);
    fs.copyFileSync(syn('J7_2D_classes.png'), path.join(projDir, 'J7_2D_classes.png'));
    fs.copyFileSync(syn('model_fit.pdb'), path.join(projDir, 'model_fit.pdb'));
    fs.writeFileSync(path.join(projDir, 'project.json'), JSON.stringify({uid: 'P99', title: 'Synthetic cryoSPARC project'}));

    // 1–6. Project folder upload via #dirIn
    let o = await open(), h = H(o.p);
    await o.p.evaluate(() => {
      window.__observedToasts = [];
      const el = document.getElementById('toast');
      new MutationObserver(() => {
        const t = el.textContent.trim();
        if (t && window.__observedToasts[window.__observedToasts.length - 1] !== t) window.__observedToasts.push(t);
      }).observe(el, {childList: true, characterData: true, subtree: true});
    });
    const t0 = Date.now();
    await o.p.setInputFiles('#dirIn', projDir);
    await o.p.waitForFunction(() => document.querySelectorAll('#paper svg g.card').length > 0 && document.querySelectorAll('#jobList li').length === 300, null, {timeout: 25000});
    const elapsed = Date.now() - t0;
    const jobCount = await o.p.$$eval('#jobList li', els => els.length);

    await attempt('folder-under-3s', async () => {
      check('folder-under-3s', elapsed < 3000 && jobCount === 300, elapsed + 'ms, jobs=' + jobCount);
    });
    await attempt('folder-jobs-and-path', async () => {
      const fin = await o.p.$eval('#finalSel', s => s.value);
      const cards = await h.cards();
      const want = EXP.path.slice(0, 13).concat(['J299', 'J300', 'fit']);
      const foot = await o.p.$eval('#paper svg text.footnote', t => t.textContent);
      const flow = await h.flowText('J299');
      const ok = jobCount === 300 && fin === 'J300' && JSON.stringify(cards) === JSON.stringify(want) &&
        foot.startsWith('285 other jobs not on the path to J300') && !!(flow && flow.includes('512,004'));
      check('folder-jobs-and-path', ok, 'fin=' + fin + ' cards=' + cards.join(',') + ' foot=' + foot);
    });
    await attempt('progress-toast', async () => {
      const finalToast = await h.text('#toast');
      const seen = await o.p.evaluate(() => window.__observedToasts || []);
      const ok = finalToast === 'Read 300 jobs' && seen.length >= 2 &&
        seen.every(t => /^Read \d+ jobs?$/.test(t)) && seen.some(t => t !== 'Read 300 jobs');
      check('progress-toast', ok, 'final=' + finalToast + ' seen=' + seen.join(' | '));
    });
    await attempt('skip-nested-junk', async () => {
      const w = await h.warnings();
      check('skip-nested-junk', w.length === 0 && o.errs.length === 0, 'warns=' + w.length + ' errs=' + o.errs.length);
    });
    await attempt('skip-nested-images', async () => {
      const imgs = await o.p.$$eval('#imgList li > span', els => els.map(e => e.textContent.trim()));
      const nJ7 = await o.p.$$eval('#paper svg g.card[data-job="J7"] image', els => els.length);
      check('skip-nested-images', JSON.stringify(imgs) === JSON.stringify(['J7_2D_classes.png']) && nJ7 === 1, imgs.join(','));
    });
    await attempt('top-level-fsc-and-pdb', async () => {
      const r = parseFloat(await h.text('#fscRes'));
      const c299 = await h.cardText('J299'), cFit = await h.cardText('fit');
      const ok = near(r, EXP.fsc_res_A.fsc_noisesub, 0.006) &&
        c299.includes('Resolution ' + EXP.fsc_res_A.fsc_noisesub.toFixed(2) + ' Å') &&
        cFit.includes(EXP.pdb.residues + ' residues') && cFit.includes(EXP.pdb.atoms + ' non-H atoms');
      check('top-level-fsc-and-pdb', ok, 'res=' + r + ' | ' + c299);
    });
    await o.close();

    // 7. Single Jxx folder selected directly via #dirIn
    o = await open(); h = H(o.p);
    await o.p.setInputFiles('#dirIn', path.join(projDir, 'J1'));
    await o.p.waitForFunction(() => document.querySelectorAll('#jobList li').length === 1, null, {timeout: 10000});
    await attempt('single-job-folder', async () => {
      const uids = await o.p.$$eval('#jobList li .uid', els => els.map(e => e.textContent.trim()));
      const w = await h.warnings(), t = await h.text('#toast');
      check('single-job-folder', JSON.stringify(uids) === JSON.stringify(['J1']) && w.length === 0 && t === 'Read 1 job', 'uids=' + uids.join(',') + ' warns=' + w.length + ' toast=' + t);
    });
    await o.close();

    // 8. Drag-and-drop project folder on #drop (300 jobs + 3,000 nested junk entries)
    o = await open(); h = H(o.p);
    const tDrop0 = Date.now();
    await o.p.evaluate(({jobs, fscXml}) => {
      window.__dropFileCalls = 0;
      const mkFile = (name, txt) => ({
        isFile: true, isDirectory: false, name,
        file(cb) { window.__dropFileCalls++; cb(new File([txt], name)); },
      });
      const mkDir = (name, children) => ({
        isFile: false, isDirectory: true, name,
        createReader() {
          let idx = 0;
          return {readEntries(cb) { const s = children.slice(idx, idx + 100); idx += s.length; cb(s); }};
        },
      });
      const rootKids = jobs.map(({uid, txt}, idx) => {
        const kids = [
          mkFile('job.json', txt),
          mkFile(uid + '_001_particles.cs', 'not-npy'),
          mkFile(uid + '_passthrough_particles.cs', 'not-npy'),
          mkFile(uid + '_001_volume_map.mrc', 'not-mrc'),
          mkFile(uid + '_001_volume_mask.mrc', 'not-mrc'),
          mkFile(uid + '_stream.txt', 'stream log\n'),
          mkFile('events.json', '{corrupt'),
          mkFile('job.log', 'log\n'),
          mkFile('events.bson', 'bson'),
          mkFile('job.manifest', 'manifest'),
        ];
        if (idx < 10) kids.push(mkDir('gridfs_data', [mkFile('gridfsdata_0', 'gridfs'), mkFile('events.json', '{corrupt')]));
        else kids.push(mkFile('lock', ''));
        return mkDir(uid, kids);
      });
      rootKids.push(
        mkDir('exports', [mkFile('job.json', '{corrupt')]),
        mkFile('.DS_Store', 'junk'),
        mkFile('J300_volume.mrc', 'not-mrc'),
        mkFile('J300_particles.cs', 'not-npy'),
        mkFile('J300_fsc_corrected.xml', fscXml)
      );
      const root = mkDir('P99', rootKids);
      const ev = new Event('drop', {bubbles: true, cancelable: true});
      Object.defineProperty(ev, 'dataTransfer', {value: {items: [{webkitGetAsEntry: () => root}], files: []}});
      document.getElementById('drop').dispatchEvent(ev);
    }, {jobs: jobDocs, fscXml: fscXml300});
    await o.p.waitForFunction(() => document.querySelectorAll('#paper svg g.card').length > 0 && document.querySelectorAll('#jobList li').length === 300, null, {timeout: 25000});
    const dropElapsed = Date.now() - tDrop0;
    await attempt('drop-folder-fast', async () => {
      const w = await h.warnings(), t = await h.text('#toast'), r = parseFloat(await h.text('#fscRes'));
      const calls = await o.p.evaluate(() => window.__dropFileCalls);
      const ok = dropElapsed < 3000 && w.length === 0 && t === 'Read 300 jobs' && calls === 301 && near(r, EXP.fsc_res_A.fsc_noisesub, 0.006);
      check('drop-folder-fast', ok, dropElapsed + 'ms, calls=' + calls + ', warns=' + w.length + ', toast=' + t);
    });
    await o.close();

    // 9. Drag-and-drop flat standalone files on #drop preserves direct .mrc + FSC behavior
    o = await open(); h = H(o.p);
    const mrcBytes = Array.from(fs.readFileSync(syn('J13_map_sharp.mrc')));
    const fscTxt = fs.readFileSync(syn('J13_fsc.txt'), 'utf8');
    await o.p.evaluate(({mrc, fsc}) => {
      const f1 = new File([new Uint8Array(mrc)], 'J13_map_sharp.mrc');
      const f2 = new File([fsc], 'J13_fsc.txt');
      const mk = f => ({isFile: true, isDirectory: false, name: f.name, file: cb => cb(f)});
      const ev = new Event('drop', {bubbles: true, cancelable: true});
      Object.defineProperty(ev, 'dataTransfer', {value: {items: [{webkitGetAsEntry: () => mk(f1)}, {webkitGetAsEntry: () => mk(f2)}], files: [f1, f2]}});
      document.getElementById('drop').dispatchEvent(ev);
    }, {mrc: mrcBytes, fsc: fscTxt});
    await o.p.waitForFunction(() => document.querySelectorAll('#paper svg g.card').length > 0, null, {timeout: 10000});
    await attempt('drop-flat-files-compat', async () => {
      const c = await h.cards(), r = parseFloat(await h.text('#fscRes'));
      check('drop-flat-files-compat', JSON.stringify(c) === JSON.stringify(['J13']) && near(r, EXP.fsc_res_A[EXP.fsc_default], 0.006), c.join(',') + ' res=' + r);
    });
    await o.close();

    // 10. Outer wrapper directory (tmpRoot/P99/J1..J300/job.json) via #dirIn and #drop (#69)
    o = await open(); h = H(o.p);
    await attempt('outer-wrapper-folder', async () => {
      const tOuter0 = Date.now();
      await o.p.setInputFiles('#dirIn', tmpRoot);
      await o.p.waitForFunction(() => document.querySelectorAll('#jobList li').length === 300, null, {timeout: 5000});
      const dirMs = Date.now() - tOuter0;
      const dirJobs = await o.p.$$eval('#jobList li', els => els.length);
      const dirWarns = await h.warnings();
      const dirHint = (await o.p.$('#dropNote')) ? await h.text('#dropNote') : '';

      await o.p.click('#clearBtn');
      const hintCleared = (await o.p.$('#dropNote')) ? await h.text('#dropNote') : '';
      const tDropOuter0 = Date.now();
      await o.p.evaluate(({jobs}) => {
        const mkFile = (name, txt) => ({isFile: true, isDirectory: false, name, file(cb) { cb(new File([txt], name)); }});
        const mkDir = (name, children) => ({
          isFile: false, isDirectory: true, name,
          createReader() { let idx = 0; return {readEntries(cb) { const s = children.slice(idx, idx + 100); idx += s.length; cb(s); }}; },
        });
        const p99Kids = jobs.map(({uid, txt}) => mkDir(uid, [mkFile('job.json', txt), mkFile(uid + '_001_volume_map.mrc', 'not-mrc'), mkFile('events.json', '{corrupt')]));
        p99Kids.push(mkDir('exports', [mkDir('J1', [mkFile('job.json', '{corrupt')])]), mkFile('J300_volume.mrc', 'not-mrc'));
        const outer = mkDir('archive_wrapper', [mkDir('P99', p99Kids), mkDir('other_dir', [mkDir('J1', [mkFile('job.json', '{corrupt')])])]);
        const ev = new Event('drop', {bubbles: true, cancelable: true});
        Object.defineProperty(ev, 'dataTransfer', {value: {items: [{webkitGetAsEntry: () => outer}], files: []}});
        document.getElementById('drop').dispatchEvent(ev);
      }, {jobs: jobDocs});
      await o.p.waitForFunction(() => document.querySelectorAll('#jobList li').length === 300, null, {timeout: 5000});
      const dropOuterMs = Date.now() - tDropOuter0;
      const dropJobs = await o.p.$$eval('#jobList li', els => els.length);
      const dropWarns = await h.warnings();
      const dropHintTxt = (await o.p.$('#dropNote')) ? await h.text('#dropNote') : '';

      const ok = dirJobs === 300 && dirMs < 3000 && dirWarns.length === 0 && /Add files.*\.mrc/i.test(dirHint) &&
        hintCleared === '' && dropJobs === 300 && dropOuterMs < 3000 && dropWarns.length === 0 && /Add files.*\.mrc/i.test(dropHintTxt) && o.errs.length === 0;
      check('outer-wrapper-folder', ok, JSON.stringify({dirJobs, dirMs, dirWarns, dirHint, hintCleared, dropJobs, dropOuterMs, dropWarns, dropHintTxt, errs: o.errs}));
    });
    await o.close();
  } finally {
    fs.rmSync(tmpRoot, {recursive: true, force: true});
  }
});
