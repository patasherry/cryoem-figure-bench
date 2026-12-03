// FSC: resolution at 0.143 from the [txt] layout (needs box and pixel size) and from EMDB XML (does not), against known answers.
const {suite, near} = require('../lib/harness');
const res = async p => { const t = await p.$eval('#fscRes', e => e.textContent); return parseFloat(t); };
function parseFscSvg(svg) {
  const unesc = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const attr = (tag, k) => { const m = new RegExp('\\b' + k + '="([^"]*)"').exec(tag); return m ? m[1] : null; };
  const num = (tag, k) => { const v = attr(tag, k); return v == null ? NaN : parseFloat(v); };
  const scanGroup = (re, src) => {
    const gm = re.exec(src); if (!gm) return null;
    let depth = 1, end = src.length; const gre = /<\/?g\b[^>]*>/g; gre.lastIndex = gm.index + gm[0].length;
    let gt; while ((gt = gre.exec(src))) { if (gt[0][1] === '/') { if (--depth === 0) { end = gt.index + gt[0].length; break; } } else if (!/\/>$/.test(gt[0])) depth++; }
    return src.slice(gm.index, end);
  };
  const cardG = scanGroup(/<g\b[^>]*\bclass="card"[^>]*\bdata-job="J13"[^>]*>/, svg);
  const cardRect = cardG ? [...cardG.matchAll(/<rect\b[^>]*>/g)].map(m => ({x: num(m[0], 'x'), y: num(m[0], 'y'), w: num(m[0], 'width'), h: num(m[0], 'height')})).find(r => r.w > 20) : null;
  const g = scanGroup(/<g\b[^>]*\bclass="[^"]*\bfsc\b[^"]*"[^>]*>/, svg);
  if (!g) return null;
  const rects = [...g.matchAll(/<rect\b[^>]*>/g)].map(m => ({x: num(m[0], 'x'), y: num(m[0], 'y'), w: num(m[0], 'width'), h: num(m[0], 'height')})).filter(r => r.w > 0 && r.h > 0).sort((a, b) => b.w * b.h - a.w * a.h);
  if (!rects.length) return null;
  const box = rects[0], xL = box.x, yT = box.y, xR = box.x + box.w, yB = box.y + box.h;
  const texts = [...g.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].map(m => ({
    x: num(m[1], 'x'), y: num(m[1], 'y'), fs: num(m[1], 'font-size') || 7,
    cls: attr(m[1], 'class') || '', anc: attr(m[1], 'text-anchor') || 'start', tr: attr(m[1], 'transform') || '',
    text: unesc(m[2].replace(/<[^>]+>/g, '')).trim()
  }));
  const botCand = texts.filter(t => t.y > yB + 0.5 && t.x >= xL - 2 && t.x <= xR + 2 && /^\d+(?:\.\d+)?$/.test(t.text));
  const botY = botCand.length ? Math.min(...botCand.map(t => t.y)) : NaN;
  const botTicks = botCand.filter(t => Math.abs(t.y - botY) < 1.5).map(t => ({...t, val: parseFloat(t.text)})).sort((a, b) => a.x - b.x);
  const topTicks = texts.filter(t => t.y <= yT + 0.5 && t.x >= xL - 2 && t.x <= xR + 2 && /^(\d+(?:\.\d+)?)\s*Å?$/.test(t.text))
    .map(t => ({...t, d: parseFloat(t.text)})).sort((a, b) => a.x - b.x);
  const topTitle = texts.find(t => t.y < yT && /Resolution/i.test(t.text)) || null;
  const curves = [...g.matchAll(/<path\b[^>]*>/g)].map(m => m[0]).filter(p => ((attr(p, 'd') || '').match(/L/g) || []).length >= 2)
    .map(p => ({stroke: attr(p, 'stroke') || '', dash: attr(p, 'stroke-dasharray') || '', w: num(p, 'stroke-width')}));
  const fscLabel = texts.find(t => /\bfscLabel\b/.test(t.cls)) || null;
  const legend = texts.some(t => /\bfscLeg\b/.test(t.cls))
    ? texts.filter(t => /\bfscLeg\b/.test(t.cls))
    : texts.filter(t => !/\bfscLabel\b/.test(t.cls) && !t.tr.includes('rotate') && t.x > xL - 0.5 && t.y > yT + 0.5 && t.y <= yB + 0.5);
  const inCard = !cardRect || texts.filter(t => !t.tr.includes('rotate')).every(t => {
    const tw = t.text.length * t.fs * 0.48, lx = t.anc === 'end' ? t.x - tw : t.anc === 'middle' ? t.x - tw / 2 : t.x, rx = lx + tw;
    return lx >= cardRect.x - 0.5 && rx <= cardRect.x + cardRect.w + 0.5 && t.y - t.fs * 0.8 >= cardRect.y - 0.5 && t.y + t.fs * 0.2 <= cardRect.y + cardRect.h + 0.5;
  });
  return {box, cardRect, botTicks, topTicks, topTitle, curves, legend, fscLabel, inCard};
}
function checkTopAxis(info) {
  if (!info || info.topTicks.length < 3 || info.botTicks.length < 2) return 'too few ticks: top=' + (info && info.topTicks.length);
  const b0 = info.botTicks[0], bRef = info.botTicks[info.botTicks.length - 1];
  if (!(b0.val === 0 && bRef.val > 0 && bRef.x > b0.x)) return 'bad bottom ticks';
  const X = f => b0.x + (f / bRef.val) * (bRef.x - b0.x);
  for (let i = 0; i < info.topTicks.length; i++) {
    const t = info.topTicks[i], err = Math.abs(t.x - X(1 / t.d));
    if (!(t.d > 0) || t.x < info.box.x - 0.5 || t.x > info.box.x + info.box.w + 0.5) return 'out of plot bounds: ' + t.text;
    if (err >= 0.5) return 'tick ' + t.text + ' Å off by ' + err.toFixed(3) + ' pt';
    if (i > 0) {
      const prev = info.topTicks[i - 1], minGap = (t.text.length + prev.text.length) * t.fs * 0.28 + 2;
      if (!(t.x > prev.x && t.d < prev.d && t.x - prev.x >= minGap)) return 'tick collision: ' + prev.text + ' vs ' + t.text;
    }
  }
  if (!info.inCard) return 'text clipped outside card';
  return '';
}
suite('20_fsc', async ({check, attempt, open, H, allJobs, syn, EXP}) => {
  let o = await open(), h = H(o.p);
  await h.loadFiles(allJobs().concat([syn('J13_fsc.txt'), syn('J13_map_sharp.mrc')]));
  await attempt('default-curve', async () => { const v = await o.p.$eval('#fscCurve', s => s.value); check('default-curve', v === EXP.fsc_default, v); });
  await attempt('txt+map', async () => { const r = await res(o.p); check('txt+map', near(r, EXP.fsc_res_A[EXP.fsc_default], 0.006), r + ' vs ' + EXP.fsc_res_A[EXP.fsc_default]); });
  for (const c of Object.keys(EXP.fsc_res_A)) await attempt('curve/' + c, async () => { await o.p.selectOption('#fscCurve', c); const r = await res(o.p); check('curve/' + c, near(r, EXP.fsc_res_A[c], 0.006), r + ' vs ' + EXP.fsc_res_A[c]); });
  await o.p.selectOption('#fscCurve', EXP.fsc_default);
  await attempt('on-card', async () => { const t = await h.cardText('J13'); check('on-card', t.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å'), t); });
  await attempt('panel', async () => { const t = await o.p.$eval('#paper svg g.fsc text.fscLabel', e => e.textContent); check('panel', t === EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å', t); });
  // typed values win over the map header: doubling the pixel size doubles the resolution value
  await attempt('typed-apix', async () => { await o.p.fill('#fscApix', String(EXP.fsc_apix * 2)); await o.p.press('#fscApix', 'Tab'); const r = await res(o.p); check('typed-apix', near(r, 2 * EXP.fsc_res_A[EXP.fsc_default], 0.012), r); });
  await o.p.fill('#fscApix', ''); await o.p.press('#fscApix', 'Tab');
  await attempt('top-axis-svg', async () => {
    const s183 = parseFscSvg((await h.download('#saveSvg')).buf.toString()), e183 = checkTopAxis(s183);
    await o.p.selectOption('#o-widthMM', '89');
    const s89 = parseFscSvg((await h.download('#saveSvg')).buf.toString()), e89 = checkTopAxis(s89);
    await o.p.selectOption('#o-widthMM', '183');
    await o.p.fill('#fscApix', '0.5'); await o.p.press('#fscApix', 'Tab');
    const eHi = checkTopAxis(parseFscSvg((await h.download('#saveSvg')).buf.toString()));
    await o.p.fill('#fscApix', '3.5'); await o.p.press('#fscApix', 'Tab');
    const eLo = checkTopAxis(parseFscSvg((await h.download('#saveSvg')).buf.toString()));
    await o.p.fill('#fscApix', ''); await o.p.press('#fscApix', 'Tab');
    const bad = e183 || e89 || eHi || eLo;
    check('top-axis-svg', !bad && !!s183.topTitle, bad || 'no topTitle');
  });
  await attempt('legend-4', async () => {
    const info = parseFscSvg((await h.download('#saveSvg')).buf.toString());
    const keys = Object.keys(EXP.fsc_res_A), styles = new Set((info ? info.curves : []).map(c => c.stroke + '|' + c.dash));
    const allNamed = info && info.legend.length === 4 && keys.every(k => info.legend.some(l => l.text.includes(k.replace(/^fsc_/, ''))));
    const noOverlap = info && info.fscLabel && info.legend.every(l => Math.abs(l.y - info.fscLabel.y) > info.fscLabel.fs);
    check('legend-4', !!info && info.curves.length === 4 && styles.size === 4 && allNamed && info.fscLabel.text === '2.64 Å' && noOverlap && info.inCard,
      info ? 'curves=' + info.curves.length + ' styles=' + styles.size + ' leg=' + info.legend.length : 'no fsc');
  });
  await attempt('main-only', async () => {
    if (!(await o.p.$('#o-fscMainOnly'))) return check('main-only', false, 'missing #o-fscMainOnly');
    const initOff = !(await o.p.$eval('#o-fscMainOnly', e => e.checked));
    await o.p.check('#o-fscMainOnly');
    const s1 = parseFscSvg((await h.download('#saveSvg')).buf.toString());
    const savedOpt = await o.p.evaluate(() => JSON.parse(localStorage.getItem('cfb-opt') || '{}').fscMainOnly);
    await o.p.selectOption('#fscCurve', 'fsc_tightmask');
    const s2 = parseFscSvg((await h.download('#saveSvg')).buf.toString());
    await o.p.selectOption('#fscCurve', EXP.fsc_default);
    const beforeSvg = await h.svg(), pj = await h.download('#projSave');
    await o.p.click('#clearBtn'); await o.p.uncheck('#o-fscMainOnly');
    await o.p.setInputFiles('#projOpen', {name: 'p.json', mimeType: 'application/json', buffer: pj.buf}); await o.p.waitForTimeout(250);
    const rtChecked = await o.p.$eval('#o-fscMainOnly', e => e.checked), afterSvg = await h.svg();
    await o.p.uncheck('#o-fscMainOnly');
    const s4 = parseFscSvg((await h.download('#saveSvg')).buf.toString());
    const ok = initOff && savedOpt === true && s1.curves.length === 1 && s1.legend.length === 1 && s1.legend[0].text.includes('noisesub') && s1.fscLabel.text === '2.64 Å'
      && s2.curves.length === 1 && s2.legend.length === 1 && s2.legend[0].text.includes('tightmask') && s2.fscLabel.text === '2.70 Å'
      && rtChecked && afterSvg === beforeSvg && s4.curves.length === 4 && s4.legend.length === 4;
    check('main-only', ok, 's1=' + s1.curves.length + '/' + s1.legend.length + ' s2=' + s2.curves.length + '/' + s2.legend.length + ' rt=' + rtChecked);
  });
  await o.close();
  // without box and pixel size the resolution is withheld, not guessed
  o = await open(); h = H(o.p); await h.loadFiles(allJobs().concat([syn('J13_fsc.txt')]));
  await attempt('withheld', async () => { const t = await o.p.$eval('#fscRes', e => e.textContent); check('withheld', t === 'not reported', t); });
  await attempt('withheld-card', async () => { const t = await h.cardText('J13'); check('withheld-card', t.includes('Resolution not reported'), t); });
  await attempt('top-axis-withheld', async () => {
    const info = parseFscSvg((await h.download('#saveSvg')).buf.toString());
    check('top-axis-withheld', !!info && info.topTicks.length === 0 && !info.topTitle && info.legend.length === 4 && info.inCard,
      info ? 'topTicks=' + info.topTicks.length + ' leg=' + info.legend.length : 'no fsc');
  });
  await o.close();
  // the XML is in 1/A and needs nothing else; it agrees with the txt
  o = await open(); h = H(o.p); await h.loadFiles(allJobs().concat([syn('J13_fsc_corrected.xml')]));
  await attempt('xml', async () => { const r = await res(o.p); check('xml', near(r, EXP.fsc_res_A.fsc_noisesub, 0.006), r); });
  await attempt('xml-axis-legend', async () => {
    const info = parseFscSvg((await h.download('#saveSvg')).buf.toString()), err = checkTopAxis(info);
    check('xml-axis-legend', !err && info.curves.length === 1 && info.legend.length === 1 && info.legend[0].text.includes('corrected') && info.fscLabel && info.fscLabel.text === '2.64 Å',
      err || ('curves=' + info.curves.length + ' leg=' + info.legend.length));
  });
  await o.close();

  // Hidden/spike negative values do not crush y-axis; y=0 baseline, unique per-panel clipPath, and 0.143 halo (#75)
  o = await open(); h = H(o.p);
  await attempt('fsc-ymin-clip-and-halo', async () => {
    const fs = require('fs');
    const lines = fs.readFileSync(syn('J13_fsc.txt'), 'utf8').trim().split(/\r?\n/);
    const hdr = lines[0] + '\tfsc_noisesub_true';
    const rows = lines.slice(1).map((l, idx) => {
      const p = l.split('\t');
      if (idx === lines.length - 2) p[p.length - 1] = '-0.028000'; // gentle negative tail on fsc_noisesub after 0.143 crossing
      const spike = idx === 3 ? '-1.500000' : p[p.length - 1];
      return p.join('\t') + '\t' + spike;
    });
    const spikeFsc = [hdr].concat(rows).join('\n') + '\n';
    await h.loadFiles(allJobs().concat([syn('J13_map_sharp.mrc')]));
    await o.p.setInputFiles('#fileIn', [{name: 'J13_spike_fsc.txt', mimeType: 'text/plain', buffer: Buffer.from(spikeFsc)}]);
    await o.p.waitForTimeout(250);
    await o.p.selectOption('#o-widthMM', '89');
    await o.p.selectOption('#fscCurve', 'fsc_noisesub');
    await o.p.check('#o-fscMainOnly');
    const r = await res(o.p);
    const svgMain = await h.exportSvg();

    // Uncheck #o-fscMainOnly (so -1.5 spike is visible -> clamped to -0.2) and add a second FSC panel on J13
    await o.p.uncheck('#o-fscMainOnly');
    await o.p.setInputFiles('#fileIn', [syn('J13_fsc_corrected.xml')]);
    await o.p.waitForTimeout(250);
    const svgDual = await h.exportSvg();

    const inspectSvg = s => o.p.evaluate(xml => {
      const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
      const panels = Array.from(doc.querySelectorAll('g.fsc')).map(g => {
        const frame = Array.from(g.querySelectorAll(':scope > rect'))[0];
        const fy = +frame.getAttribute('y'), fh = +frame.getAttribute('height');
        const yTicks = Object.fromEntries(Array.from(g.querySelectorAll(':scope > text')).filter(t => ['0', '0.5', '1'].includes(t.textContent.trim())).map(t => [t.textContent.trim(), +t.getAttribute('y')]));
        // Tick y has +fsz*0.28 offset on both 0 and 1, so yTicks['0'] - yTicks['1'] equals exact Y(0) - Y(1)
        const span01 = (yTicks['0'] - yTicks['1']) / fh;
        const zeroLine = g.querySelector('line.fscZero');
        const clipEl = g.querySelector('defs clipPath');
        const clipRect = clipEl && clipEl.querySelector('rect');
        const clipGrp = g.querySelector('g[clip-path]');
        const paths = clipGrp ? Array.from(clipGrp.querySelectorAll('path')) : [];
        const lbl = g.querySelector('text.fscLabel');
        return {
          fh, span01,
          hasZero: !!zeroLine,
          clipId: clipEl ? clipEl.getAttribute('id') : null,
          clipRef: clipGrp ? clipGrp.getAttribute('clip-path') : null,
          clipMatchesFrame: !!(clipRect && clipRect.getAttribute('x') === frame.getAttribute('x') && clipRect.getAttribute('y') === frame.getAttribute('y') && clipRect.getAttribute('width') === frame.getAttribute('width') && clipRect.getAttribute('height') === frame.getAttribute('height')),
          roundJoin: paths.length > 0 && paths.every(p => p.getAttribute('stroke-linejoin') === 'round'),
          halo: !!(lbl && lbl.getAttribute('paint-order') === 'stroke' && lbl.getAttribute('stroke') === '#fff'),
        };
      });
      return panels;
    }, s);

    const pMain = (await inspectSvg(svgMain))[0];
    const pDual = await inspectSvg(svgDual);
    const uniqueClips = pDual.length === 2 && pDual[0].clipId && pDual[1].clipId && pDual[0].clipId !== pDual[1].clipId &&
      pDual[0].clipRef === 'url(#' + pDual[0].clipId + ')' && pDual[1].clipRef === 'url(#' + pDual[1].clipId + ')' &&
      pDual[0].clipMatchesFrame && pDual[1].clipMatchesFrame;
    const ok = near(r, EXP.fsc_res_A.fsc_noisesub, 0.006) &&
      pMain && pMain.span01 >= 0.95 && pMain.hasZero && pMain.clipMatchesFrame && pMain.roundJoin && pMain.halo &&
      uniqueClips && pDual[0].span01 >= 0.80 && pDual[0].hasZero && o.errs.length === 0;
    check('fsc-ymin-clip-and-halo', ok, JSON.stringify({r, pMain, pDual, errs: o.errs}));
  });
  await o.close();

  // Pxx_Jyy_ / cryosparc_Pxx_Jyy_ prefix routing, #fscList job assignment & (not shown), multi-FSC stem disambiguation, and per-FSC box/apix/curve isolation (#68)
  o = await open(); h = H(o.p);
  await attempt('pxx-prefix-and-multi-fsc-assign', async () => {
    const fs = require('fs');
    // (a) Pxx_Jyy_ FSC + cryosparc_Pxx_Jyy_ .mrc attach to J13 even though finalUid = J14
    await h.loadFiles(allJobs());
    await h.loadFiles([
      {name: 'P1_J13_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: 'cryosparc_P1_J13_005_volume_map_sharp.mrc', mimeType: 'application/octet-stream', buffer: fs.readFileSync(syn('J13_map_sharp.mrc'))},
    ]);
    const c13a = await h.cardText('J13'), c14a = await h.cardText('J14'), noteA = await h.text('#fscNote');
    const j13Panels = await o.p.$$eval('#paper svg g.card[data-job="J13"] g.fsc', x => x.length);
    const j14Panels = await o.p.$$eval('#paper svg g.card[data-job="J14"] g.fsc', x => x.length);
    const okA = c13a.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      j13Panels === 1 && j14Panels === 0 && !c14a.includes('Resolution') &&
      noteA.includes('P1_J13_fsc.txt → J13') && noteA.includes('from map cryosparc_P1_J13_005_volume_map_sharp.mrc');

    // (b) #fscList reassigns two unprefixed XMLs to J11 and J13, disambiguates multi-FSC stems on one card, and preserves (not shown)
    await o.p.click('#clearBtn');
    const xmlRaw = fs.readFileSync(syn('J13_fsc_corrected.xml'), 'utf8');
    const xmlHalf = xmlRaw.replace(/<x>([^<]+)<\/x>/g, (_, v) => '<x>' + (+v * 0.5).toFixed(6) + '</x>');
    await h.loadFiles(allJobs());
    await h.loadFiles([
      {name: 'emd_a_fsc.xml', mimeType: 'application/xml', buffer: Buffer.from(xmlHalf)},
      {name: 'emd_b_fsc.xml', mimeType: 'application/xml', buffer: Buffer.from(xmlRaw)},
    ]);
    const resHalfStr = (2 * EXP.fsc_res_A.fsc_noisesub).toFixed(2) + ' Å', resFullStr = EXP.fsc_res_A.fsc_noisesub.toFixed(2) + ' Å';
    const c14Both = await h.cardText('J14');
    if (!(await o.p.$('#fscList select[data-fsc="0"]'))) return check('pxx-prefix-and-multi-fsc-assign', false, 'missing #fscList');
    await o.p.selectOption('#fscList select[data-fsc="0"]', 'J11');
    await o.p.selectOption('#fscList select[data-fsc="1"]', 'J13');
    const c11b = await h.cardText('J11'), c13b = await h.cardText('J13'), c14b = await h.cardText('J14');

    // Unassign index 0 to (not shown), trigger afterLoad via another file upload + project round-trip -> stays (not shown)
    await o.p.selectOption('#fscList select[data-fsc="0"]', '');
    const noteUn = await h.text('#fscNote');
    await h.loadFiles([syn('chimerax_final_fit.png')]);
    const selAfterLoad = await o.p.$eval('#fscList select[data-fsc="0"]', s => s.value);
    const c11Un = await h.cardText('J11'), c14Un = await h.cardText('J14');
    const pjUn = await h.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'unassigned.json', mimeType: 'application/json', buffer: pjUn.buf});
    await o.p.waitForTimeout(250);
    const selAfterRt = await o.p.$eval('#fscList select[data-fsc="0"]', s => s.value);
    const okB = c14Both.includes(resHalfStr) && c14Both.includes('emd_a_fsc') && c14Both.includes(resFullStr) && c14Both.includes('emd_b_fsc') &&
      c11b.includes('Resolution ' + resHalfStr) && !c11b.includes('emd_a_fsc') &&
      c13b.includes('Resolution ' + resFullStr) && !c13b.includes('emd_b_fsc') &&
      !c14b.includes('Resolution') &&
      noteUn.includes('emd_a_fsc.xml → (not shown)') && selAfterLoad === '' && selAfterRt === '' &&
      !c11Un.includes(resHalfStr) && !c14Un.includes(resHalfStr);

    // (c) Per-FSC isolated box/apix/curve overrides + #fscList click-to-focus + round-trip + legacy schemaVersion 1 S.fscUser fallback
    await o.p.click('#clearBtn');
    const mrc11 = Buffer.from(fs.readFileSync(syn('J13_map_sharp.mrc')));
    mrc11.writeFloatLE(64 * 2.12, 40); mrc11.writeFloatLE(64 * 2.12, 44); mrc11.writeFloatLE(64 * 2.12, 48);
    await h.loadFiles(allJobs());
    await h.loadFiles([
      {name: 'J11_map.mrc', mimeType: 'application/octet-stream', buffer: mrc11},
      {name: 'J11_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
      {name: 'J13_fsc.txt', mimeType: 'text/plain', buffer: fs.readFileSync(syn('J13_fsc.txt'))},
    ]);
    await o.p.fill('#fscBox', '64'); await o.p.press('#fscBox', 'Tab');
    await o.p.fill('#fscApix', '1.06'); await o.p.press('#fscApix', 'Tab');
    const c11c = await h.cardText('J11'), c13c = await h.cardText('J13');
    await o.p.click('#fscList li[data-fsc="0"]');
    const r0 = await res(o.p);
    const st0 = await o.p.evaluate(() => ({
      cur0: document.querySelector('#fscList li[data-fsc="0"]').classList.contains('cur'),
      cur1: document.querySelector('#fscList li[data-fsc="1"]').classList.contains('cur'),
      vBox: document.getElementById('fscBox').value, phBox: document.getElementById('fscBox').placeholder,
      vApix: document.getElementById('fscApix').value, phApix: document.getElementById('fscApix').placeholder,
    }));
    await o.p.selectOption('#fscCurve', 'fsc_tightmask');
    await o.p.click('#fscList li[data-fsc="1"]');
    const r1 = await res(o.p), c1Val = await o.p.$eval('#fscCurve', s => s.value);
    const b1Val = await o.p.$eval('#fscBox', e => e.value), a1Val = await o.p.$eval('#fscApix', e => e.value);
    const svgBefore = await h.svg(), pjIso = await h.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'iso.json', mimeType: 'application/json', buffer: pjIso.buf});
    await o.p.waitForTimeout(250);
    const svgAfter = await h.svg(), c11Rt = await h.cardText('J11'), c13Rt = await h.cardText('J13');

    // Legacy schemaVersion 1 project lacking per-FSC box/apix/curve falls back to S.fscUser
    const leg = JSON.parse(pjIso.buf.toString('utf8'));
    leg.fsc = [Object.assign({}, leg.fsc[1])];
    delete leg.fsc[0].box; delete leg.fsc[0].apix; delete leg.fsc[0].curve;
    leg.fscUser = {box: '64', apix: '2.12', curve: 'fsc_tightmask'};
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(leg))});
    await o.p.waitForTimeout(250);
    const rLeg = await res(o.p), cLeg = await o.p.$eval('#fscCurve', s => s.value);

    const resJ11Default = (2 * EXP.fsc_res_A[EXP.fsc_default]).toFixed(2) + ' Å';
    const resJ11Tight = (2 * EXP.fsc_res_A.fsc_tightmask).toFixed(2) + ' Å';
    const okC = c11c.includes('Resolution ' + resJ11Default) && c13c.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      st0.cur0 && !st0.cur1 && near(r0, 2 * EXP.fsc_res_A[EXP.fsc_default], 0.012) &&
      st0.vBox === '' && st0.phBox === '64' && st0.vApix === '' && st0.phApix === '2.12' &&
      near(r1, EXP.fsc_res_A[EXP.fsc_default], 0.006) && c1Val === EXP.fsc_default && b1Val === '64' && a1Val === '1.06' &&
      svgAfter === svgBefore && c11Rt.includes('Resolution ' + resJ11Tight) && c13Rt.includes('Resolution ' + EXP.fsc_res_A[EXP.fsc_default].toFixed(2) + ' Å') &&
      near(rLeg, 2 * EXP.fsc_res_A.fsc_tightmask, 0.012) && cLeg === 'fsc_tightmask';

    check('pxx-prefix-and-multi-fsc-assign', okA && okB && okC && o.errs.length === 0,
      JSON.stringify({okA, okB, okC, c13a, c14Both, c11b, c13b, noteUn, selAfterLoad, selAfterRt, c11c, c13c, st0, r0, r1, rLeg, errs: o.errs}));
  });
  await o.close();
});
