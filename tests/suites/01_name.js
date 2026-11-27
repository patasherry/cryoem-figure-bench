// The app's name, its settings key and the project file header. These are stored identifiers: renaming them breaks saved work.
const {suite} = require('../lib/harness');
suite('01_name', async ({check, attempt, open, H}) => {
  const {p, close} = await open(); const h = H(p);
  await attempt('title', async () => { check('title', (await p.title()) === 'Cryo-EM Processing Bench', await p.title()); });
  await attempt('header', async () => { check('header', (await h.text('#appName')).trim() === 'Cryo-EM Processing Bench'); });
  await attempt('opt-key', async () => { await p.selectOption('#o-widthMM', '89'); const v = await p.evaluate(() => localStorage.getItem('cfb-opt')); check('opt-key', v && JSON.parse(v).widthMM === 89, v); });
  await attempt('project-header', async () => { await h.example(); const d = await h.download('#projSave'); const o = JSON.parse(d.buf.toString());
    check('project-header', o.app === 'Cryo-EM Processing Bench' && o.schemaVersion === 1, o.app + ' ' + o.schemaVersion); });
  await close();
});
