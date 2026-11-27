// Smoke: the page loads without errors, the example data draws a figure, and the empty state is clean.
const {suite} = require('../lib/harness');
suite('00_smoke', async ({check, attempt, open, H}) => {
  const {p, errs, close} = await open(); const h = H(p);
  await attempt('empty', async () => { check('empty', (await p.$('#empty')) && !(await p.$('#paper svg')), 'figure area should start empty'); });
  await attempt('example', async () => { await h.example(); const cards = await h.cards(); check('example', cards.length >= 10 && cards.includes('J14'), cards.join(',')); });
  await attempt('hash', async () => { const o = await open({hash: '#example'}); await o.p.waitForSelector('#paper svg', {timeout: 5000}); check('hash', true); await o.close(); });
  check('no-errors', errs.length === 0, errs.join(' / '));
  await close();
});
