// FSC: resolution at 0.143 from the [txt] layout (needs box and pixel size) and from EMDB XML (does not), against known answers.
const {suite, near} = require('../lib/harness');
const res = async p => { const t = await p.$eval('#fscRes', e => e.textContent); return parseFloat(t); };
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
  await o.close();
  // without box and pixel size the resolution is withheld, not guessed
  o = await open(); h = H(o.p); await h.loadFiles(allJobs().concat([syn('J13_fsc.txt')]));
  await attempt('withheld', async () => { const t = await o.p.$eval('#fscRes', e => e.textContent); check('withheld', t === 'not reported', t); });
  await attempt('withheld-card', async () => { const t = await h.cardText('J13'); check('withheld-card', t.includes('Resolution not reported'), t); });
  await o.close();
  // the XML is in 1/A and needs nothing else; it agrees with the txt
  o = await open(); h = H(o.p); await h.loadFiles(allJobs().concat([syn('J13_fsc_corrected.xml')]));
  await attempt('xml', async () => { const r = await res(o.p); check('xml', near(r, EXP.fsc_res_A.fsc_noisesub, 0.006), r); });
  await o.close();
});
