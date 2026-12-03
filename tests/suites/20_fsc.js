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

  // #-commented FSC header with a nan cell, direct Angstrom Resolution_A column, and EMDB <fsc title="..."> (#64)
  o = await open(); h = H(o.p);
  await attempt('commented-header-fsc', async () => {
    const L = Math.log(1 / 0.143 - 1), fscAt = (k, r, w) => (1 / (1 + Math.exp((k - (EXP.fsc_box * EXP.fsc_apix / r - L * w)) / w))).toFixed(6);
    const rows = Array.from({length: 32}, (_, i) => {
      const k = i + 0.5;
      return k + '\t' + (i === 0 ? 'nan' : fscAt(k, 3.40, 1.6)) + '\t' + fscAt(k, 2.65, 1.3);
    });
    const commentedTsv = '# CryoSPARC FSC export\n# wave_number\tfsc_nomask\tfsc_noisesub\n' + rows.join('\n') + '\n';
    await h.loadFiles(allJobs().concat([syn('J13_map_sharp.mrc')]));
    await o.p.setInputFiles('#fileIn', [{name: 'J13_commented_fsc.tsv', mimeType: 'text/tab-separated-values', buffer: Buffer.from(commentedTsv)}]);
    await o.p.waitForTimeout(250);
    const cur = await o.p.$eval('#fscCurve', s => s.value), r = await res(o.p), card = await h.cardText('J13');
    await o.p.selectOption('#fscCurve', 'fsc_nomask');
    const rNo = await res(o.p);
    const pj = await h.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'p64.json', mimeType: 'application/json', buffer: pj.buf});
    await o.p.waitForTimeout(250);
    const rNoRt = await res(o.p);
    // CSV with #-header and empty ,, cell must pad NaN rather than shifting columns
    const csvRows = Array.from({length: 32}, (_, i) => (i + 0.5) + ',' + (i === 0 ? '' : fscAt(i + 0.5, 3.40, 1.6)) + ',' + fscAt(i + 0.5, 2.65, 1.3));
    const commentedCsv = '# wave_number,fsc_nomask,fsc_noisesub\n' + csvRows.join('\n') + '\n';
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('J13_map_sharp.mrc')]));
    await o.p.setInputFiles('#fileIn', [{name: 'J13_commented_fsc.csv', mimeType: 'text/csv', buffer: Buffer.from(commentedCsv)}]);
    await o.p.waitForTimeout(250);
    const curCsv = await o.p.$eval('#fscCurve', s => s.value), rCsv = await res(o.p);
    check('commented-header-fsc', cur === 'fsc_noisesub' && near(r, 2.65, 0.01) && card.includes('fsc_noisesub') &&
      near(rNo, 3.40, 0.02) && near(rNoRt, 3.40, 0.02) && curCsv === 'fsc_noisesub' && near(rCsv, 2.65, 0.01) && o.errs.length === 0,
      JSON.stringify({cur, r, rNo, rNoRt, curCsv, rCsv, card, errs: o.errs}));
  });
  await o.close();

  o = await open(); h = H(o.p);
  await attempt('angstrom-column-fsc', async () => {
    const fs = require('fs');
    const xml = fs.readFileSync(syn('J13_fsc_corrected.xml'), 'utf8');
    const pts = [...xml.matchAll(/<coordinate>\s*<x>\s*([^<]+)<\/x>\s*<y>\s*([^<]+)<\/y>\s*<\/coordinate>/g)];
    const resATsv = 'Resolution_A\tfsc_corrected\n' + pts.filter(m => +m[1] > 0).map(m => (1 / +m[1]).toFixed(6) + '\t' + m[2].trim()).join('\n') + '\n';
    await h.loadFiles(allJobs());
    await o.p.setInputFiles('#fileIn', [{name: 'J13_resA_fsc.tsv', mimeType: 'text/tab-separated-values', buffer: Buffer.from(resATsv)}]);
    await o.p.waitForTimeout(250);
    const cur = await o.p.$eval('#fscCurve', s => s.value), r = await res(o.p), card = await h.cardText('J13');
    const axErr = checkTopAxis(parseFscSvg((await h.download('#saveSvg')).buf.toString()));
    // Inverse-Angstrom header containing "Resolution" (1/A) must stay spatial frequency without double-inversion
    const invATsv = 'Resolution (1/A)\tfsc_corrected\n' + pts.map(m => m[1].trim() + '\t' + m[2].trim()).join('\n') + '\n';
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs());
    await o.p.setInputFiles('#fileIn', [{name: 'J13_invA_fsc.tsv', mimeType: 'text/tab-separated-values', buffer: Buffer.from(invATsv)}]);
    await o.p.waitForTimeout(250);
    const rInv = await res(o.p);
    check('angstrom-column-fsc', cur === 'fsc_corrected' && near(r, 2.64, 0.01) && card.includes('Resolution 2.64 Å') && !axErr && near(rInv, 2.64, 0.01) && o.errs.length === 0,
      JSON.stringify({cur, r, rInv, axErr, card, errs: o.errs}));
  });
  await o.close();

  o = await open(); h = H(o.p);
  await attempt('xml-title-curve', async () => {
    const fs = require('fs');
    const baseXml = fs.readFileSync(syn('J13_fsc_corrected.xml'), 'utf8');
    const tightXml = baseXml.replace(/title="[^"]*"/, 'title="cryoSPARC GSFSC Tight Mask"');
    await h.loadFiles(allJobs());
    await o.p.setInputFiles('#fileIn', [{name: 'J13_emd_tight.xml', mimeType: 'application/xml', buffer: Buffer.from(tightXml)}]);
    await o.p.waitForTimeout(250);
    const curTight = await o.p.$eval('#fscCurve', s => s.value), rTight = await res(o.p), cardTight = await h.cardText('J13');

    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('J13_fsc_corrected.xml')]));
    const curCorr = await o.p.$eval('#fscCurve', s => s.value), rCorr = await res(o.p);

    const c1Xml = baseXml.replace(/title="[^"]*"/, 'title="C1_FSC"');
    await o.p.click('#clearBtn');
    await h.loadFiles(allJobs());
    await o.p.setInputFiles('#fileIn', [{name: 'J13_emd_c1.xml', mimeType: 'application/xml', buffer: Buffer.from(c1Xml)}]);
    await o.p.waitForTimeout(250);
    const curC1 = await o.p.$eval('#fscCurve', s => s.value);

    check('xml-title-curve', curTight === 'fsc_tightmask' && near(rTight, 2.64, 0.01) && cardTight.includes('fsc_tightmask') &&
      curCorr === 'fsc_corrected' && near(rCorr, 2.64, 0.01) && curC1 === 'C1_FSC' && o.errs.length === 0,
      JSON.stringify({curTight, rTight, curCorr, rCorr, curC1, errs: o.errs}));
  });
  await o.close();
});
