// .cs row counts (NumPy header) and the MRC header: counts are cross-checked against the job document, never silently used.
const {suite} = require('../lib/harness');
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
});
