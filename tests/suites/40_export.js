// Exports: SVG and PNG downloads, and a project JSON that reopens to the same figure.
const {suite, overlaps} = require('../lib/harness');
suite('40_export', async ({check, attempt, open, H, allJobs, syn}) => {
  const {p, errs, close} = await open(); const h = H(p);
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

  await attempt('label-focus', async () => {
    const sel12 = '#jobList li[data-job="J12"] input.jobLabel';
    if (!(await p.$(sel12))) return check('label-focus', false, 'missing input.jobLabel');
    await p.click(sel12);
    const st = await p.evaluate(s => {
      const el = document.querySelector(s);
      return {focused: document.activeElement === el && document.contains(el), val: el ? el.value : null, ph: el ? el.placeholder : '', cur: document.querySelector('#jobList li.cur')?.dataset.job || ''};
    }, sel12);
    const det12 = await h.text('#jobDetail');
    await p.click('#jobList li[data-job="J4"]');
    const det4 = await h.text('#jobDetail');
    check('label-focus', st.focused && st.val === '' && st.ph === 'Global CTF Refinement' && st.cur === 'J12' && det12.includes('J12 ctf_refine_global') && det4.includes('J4 curate_exposures_v2'), JSON.stringify({st, det12, det4}));
  });

  await attempt('custom-labels', async () => {
    const sel12 = '#jobList li[data-job="J12"] input.jobLabel', sel13 = '#jobList li[data-job="J13"] input.jobLabel';
    if (!(await p.$(sel13))) return check('custom-labels', false, 'missing input.jobLabel');
    await p.click(sel12); await p.keyboard.type('apo, C1');
    const mid12 = await p.evaluate(s => { const el = document.querySelector(s); return {focused: document.activeElement === el && document.contains(el), val: el ? el.value : ''}; }, sel12);
    await p.keyboard.press('Tab');
    await p.click(sel13); await p.keyboard.type('C2, masked');
    const mid13 = await p.evaluate(s => { const el = document.querySelector(s); return {focused: document.activeElement === el && document.contains(el), val: el ? el.value : ''}; }, sel13);
    await p.keyboard.press('Tab');
    const c12 = await h.cardText('J12'), c13 = await h.cardText('J13'), svgExp = await h.exportSvg();
    const ok = mid12.focused && mid12.val === 'apo, C1' && mid13.focused && mid13.val === 'C2, masked' &&
      c12.includes('CTF / motion refinement') && c12.includes('J12 · apo, C1') && !c12.includes('Global CTF Refinement') &&
      c13.includes('Refinement') && c13.includes('J13 · C2, masked') && !c13.includes('Non-uniform Refinement') && c13.includes('Resolution 2.64 Å') &&
      svgExp.includes('J12 · apo, C1') && svgExp.includes('J13 · C2, masked') && !svgExp.includes('Global CTF Refinement');
    check('custom-labels', ok, c12 + ' || ' + c13);
  });

  await attempt('label-roundtrip', async () => {
    const sel12 = '#jobList li[data-job="J12"] input.jobLabel', sel13 = '#jobList li[data-job="J13"] input.jobLabel';
    if (!(await p.$(sel13))) return check('label-roundtrip', false, 'missing input.jobLabel');
    const svgBefore = await h.svg(), d = await h.download('#projSave'), proj = JSON.parse(d.buf.toString('utf8'));
    await p.click('#clearBtn');
    const cleared = !(await p.$('#paper svg')) && (await p.$$eval('#jobList li', ls => ls.length)) === 0;
    await p.setInputFiles('#projOpen', {name: 'labels.json', mimeType: 'application/json', buffer: d.buf}); await p.waitForTimeout(300);
    const svgAfter = await h.svg(), svgExp = await h.exportSvg();
    const v12 = await p.$eval(sel12, e => e.value), v13 = await p.$eval(sel13, e => e.value);
    const c12 = await h.cardText('J12'), c13 = await h.cardText('J13');
    const ok = proj.app === 'Cryo-EM Processing Bench' && proj.schemaVersion === 1 && cleared &&
      svgAfter === svgBefore && v12 === 'apo, C1' && v13 === 'C2, masked' &&
      c12.includes('J12 · apo, C1') && c13.includes('J13 · C2, masked') && svgExp.includes('J13 · C2, masked');
    check('label-roundtrip', ok, [proj.schemaVersion, cleared, v12, v13, c12, c13].join(' | '));
  });

  await attempt('label-reset-and-edge', async () => {
    const sel12 = '#jobList li[data-job="J12"] input.jobLabel', sel13 = '#jobList li[data-job="J13"] input.jobLabel', sel16 = '#jobList li[data-job="J16"] input.jobLabel';
    if (!(await p.$(sel12))) return check('label-reset-and-edge', false, 'missing input.jobLabel');
    await p.fill(sel12, ''); await p.press(sel12, 'Tab');
    await p.fill(sel13, '   '); await p.press(sel13, 'Tab');
    const def12 = await h.cardText('J12'), def13 = await h.cardText('J13');
    const empty13 = await p.$eval(sel13, e => e.value);

    // Legacy schemaVersion: 1 JSON without labels opens cleanly and clears stale in-memory labels
    const legacy = JSON.parse((await h.download('#projSave')).buf.toString('utf8'));
    delete legacy.labels;
    await p.fill(sel12, 'stale label'); await p.press(sel12, 'Tab');
    await p.setInputFiles('#projOpen', {name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy))}); await p.waitForTimeout(300);
    const legVal12 = await p.$eval(sel12, e => e.value), legCard12 = await h.cardText('J12');

    // Non-completed status suffix preserved on J16 ("failed")
    await p.check('#o-showSide');
    await p.fill(sel16, 'alt class'); await p.press(sel16, 'Tab');
    const failed16 = await h.cardText('J16');
    await p.fill(sel16, ''); await p.press(sel16, 'Tab');
    await p.uncheck('#o-showSide');

    // XML special characters escape cleanly & responsive svgBoxes pass
    const xmlLabel = 'apo <C1> & "lig"';
    await p.fill(sel12, xmlLabel); await p.press(sel12, 'Tab');
    await p.selectOption('#o-widthMM', '89');
    const boxes89 = await h.svgBoxes(await h.exportSvg());
    await p.selectOption('#o-widthMM', '183');
    const xmlInputVal = await p.$eval(sel12, e => e.value), xmlCard = await h.cardText('J12'), xmlSvg = await h.exportSvg();
    const xmlValid = await p.evaluate(s => !new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror'), xmlSvg);
    const boxes = await h.svgBoxes(xmlSvg);
    let pairOverlaps = 0;
    for (let i = 0; i < boxes.cards.length; i++) for (let j = i + 1; j < boxes.cards.length; j++) if (overlaps(boxes.cards[i], boxes.cards[j])) pairOverlaps++;

    // #stepDel cleans deleted step's custom label so fresh J17 does not inherit it
    if (!(await p.$eval('#stepBox', d => d.open))) await p.click('#stepToggle');
    await p.selectOption('#stepStage', 'Post-processing');
    await p.fill('#stepTitle', 'Local sharpen'); await p.fill('#stepCount', ''); await p.click('#stepAdd');
    const sel17 = '#jobList li[data-job="J17"] input.jobLabel';
    await p.fill(sel17, 'old J17 label'); await p.press(sel17, 'Tab');
    const labeled17 = await h.cardText('J17');
    await p.click('#jobList li[data-job="J17"]'); await p.click('#stepDel');
    await p.selectOption('#stepStage', 'Post-processing');
    await p.fill('#stepTitle', 'Fresh sharpen'); await p.fill('#stepCount', ''); await p.click('#stepAdd');
    const fresh17 = await h.cardText('J17'), freshVal17 = await p.$eval(sel17, e => e.value);

    const ok = def12.includes('J12 · Global CTF Refinement') && def13.includes('J13 · Non-uniform Refinement') && empty13 === '' &&
      !('labels' in legacy) && legVal12 === '' && legCard12.includes('J12 · Global CTF Refinement') &&
      failed16.includes('J16 · alt class (failed)') &&
      xmlValid && xmlInputVal === xmlLabel && xmlCard.includes('J12 · ' + xmlLabel) &&
      boxes89.clipped.length === 0 && boxes.clipped.length === 0 && pairOverlaps === 0 &&
      labeled17.includes('J17 · old J17 label') && fresh17.includes('J17 · Fresh sharpen') && !fresh17.includes('old J17 label') && freshVal17 === '' &&
      errs.length === 0;
    check('label-reset-and-edge', ok, [def12, def13, legCard12, failed16, xmlValid, boxes89.clipped.length, boxes.clipped.length, pairOverlaps, labeled17, fresh17, errs.join(';')].join(' | '));
  });

  const zlib = require('zlib');
  const readPhys = buf => {
    if (!buf || buf.length < 33 || buf.slice(1, 4).toString() !== 'PNG') return null;
    let p = 8, sawIdat = false;
    while (p + 12 <= buf.length) {
      const len = buf.readUInt32BE(p), type = buf.slice(p + 4, p + 8).toString('ascii');
      if (p + 12 + len > buf.length) return null;
      if (type === 'IDAT') sawIdat = true;
      if (type === 'pHYs') {
        if (len !== 9 || sawIdat) return null;
        const crcGot = buf.readUInt32BE(p + 8 + len), crcExp = zlib.crc32(buf.slice(p + 4, p + 8 + len)) >>> 0;
        const ppuX = buf.readUInt32BE(p + 8), ppuY = buf.readUInt32BE(p + 12), unit = buf[p + 16];
        return {ppuX, ppuY, unit, crcOk: crcGot === crcExp, dpi: ppuX * 0.0254};
      }
      if (type === 'IEND') break;
      p += 12 + len;
    }
    return null;
  };

  await attempt('png-phys-dpi', async () => {
    await p.selectOption('#o-widthMM', '183');
    await p.selectOption('#o-dpi', '300');
    const d300 = await h.download('#savePng'), p300 = readPhys(d300.buf);
    await p.selectOption('#o-dpi', '600');
    const d600 = await h.download('#savePng'), p600 = readPhys(d600.buf);
    const ok = !!p300 && p300.unit === 1 && p300.crcOk && p300.ppuX === p300.ppuY && Math.abs(p300.dpi - 300) <= 0.5 &&
      !!p600 && p600.unit === 1 && p600.crcOk && p600.ppuX === p600.ppuY && Math.abs(p600.dpi - 600) <= 0.5;
    check('png-phys-dpi', ok, JSON.stringify({p300, p600}));
  });

  await attempt('png-canvas-limit-guard', async () => {
    const o2 = await open(), h2 = H(o2.p);
    try {
      await h2.example();
      await o2.p.selectOption('#o-widthMM', '183');
      await o2.p.check('#o-showSide');
      await o2.p.fill('#o-fs', '14'); await o2.p.press('#o-fs', 'Tab');
      await o2.p.selectOption('#o-dpi', '1200');
      const [dl] = await Promise.all([
        Promise.race([
          o2.p.waitForEvent('download', {timeout: 25000}),
          o2.p.waitForEvent('pageerror', {timeout: 25000}).then(e => { throw e; }),
        ]),
        o2.p.click('#savePng'),
      ]);
      const fs = require('fs'), buf = fs.readFileSync(await dl.path());
      const w = buf.readUInt32BE(16), ht = buf.readUInt32BE(20), ph = readPhys(buf);
      const toastTxt = await h2.text('#toast');
      const ok = o2.errs.length === 0 && w > 0 && w <= 32767 && ht > 0 && ht <= 32767 && w * ht <= 268435456 &&
        !!ph && ph.unit === 1 && ph.crcOk && ph.dpi > 900 && ph.dpi < 1200 && /capped/i.test(toastTxt);
      check('png-canvas-limit-guard', ok, JSON.stringify({w, ht, ph, toastTxt, errs: o2.errs}));
    } finally { await o2.close(); }
  });

  await close();
});
