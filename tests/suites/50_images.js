// Images: GUI downloads are placed on their job by the Jxx_ prefix; ChimeraX renders go to the model-fit card; reassigning moves them.
const {suite} = require('../lib/harness');
suite('50_images', async ({check, attempt, open, H, allJobs, syn}) => {
  const {p, close} = await open(); const h = H(p);
  await h.loadFiles(allJobs().concat([syn('J7_2D_classes.png'), syn('chimerax_final_fit.png')]));
  const imgsOn = uid => p.$$eval('#paper svg g.card[data-job="' + uid + '"] image', x => x.length);
  await attempt('prefix', async () => { check('prefix', (await imgsOn('J7')) === 1); });
  await attempt('fit-card', async () => { check('fit-card', (await imgsOn('fit')) === 1); });
  await attempt('aspect', async () => { const r = await p.$eval('#paper svg g.card[data-job="J7"] image', i => i.getAttribute('width') / i.getAttribute('height')); check('aspect', Math.abs(r - 200 / 120) < 0.01, r); });
  await attempt('reassign', async () => { await p.selectOption('#imgList select[data-img="0"]', 'J8'); check('reassign', (await imgsOn('J7')) === 0 && (await imgsOn('J8')) === 1); });
  await attempt('fit-stats', async () => { await p.fill('#fitCC', '0.81'); await p.press('#fitCC', 'Tab'); const t = await h.cardText('fit'); check('fit-stats', t.includes('Map-model CC 0.81'), t); });
  await close();
});
