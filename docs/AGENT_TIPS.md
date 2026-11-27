# Driving the app in a browser: traps that stall agents

Read this before you write any browser test or inspection script.

## Use the harness, don't write your own

`tests/lib/harness.js` does the hard parts. Start every suite from it:

```js
const {suite, near} = require('../lib/harness');
suite('NN_name', async ({check, attempt, open, H, allJobs, syn, EXP}) => {
  const {p, errs, close} = await open();          // a fresh page; open({width: 390}) for a phone, open({hash: '#example'})
  const h = H(p);
  await h.loadFiles(allJobs().concat([syn('J13_fsc.txt')]));   // every synthetic job.json, plus named files from tests/data/synth
  await attempt('my-check', async () => { check('my-check', (await h.cards()).includes('J14'), 'why it failed'); });
  await close();
});
```

`H(p)` gives `loadFiles`, `example`, `svg`, `cards`, `cardText(uid)`, `flowText(uid)`, `warnings`, `text(sel)` and `download(sel)`. `EXP` is `tests/data/synth/expected.json`, the generator's own answers.

## The traps

1. **The app's internals are not on `window`.** Everything lives in a strict-mode IIFE. Read what is on screen: `#paper svg`, element text, attributes.
2. **File inputs are hidden.** Use `p.setInputFiles('#fileIn', paths)` (or `#projOpen` for a project); never click the label.
3. **Downloads need the event first.** `h.download('#saveSvg')` does `Promise.all([p.waitForEvent('download'), p.click(sel)])` for you.
4. **Inputs apply on change.** After `p.fill`, press Tab (`p.press(sel, 'Tab')`) so the change event fires.
5. **Cards are found by `g.card[data-job="J13"]`, arrows by `text.flow[data-job="J13"]`** (the arrow into that job). The model-fit card is `data-job="fit"`.
6. **Synthetic data only.** `syn()` always points at `tests/data/synth`. To add an input, extend `tests/data/gen_synth.py`, put its answer in `expected.json` from the generator, and run it.
7. **CHROME_PATH** lets you use an installed Chrome when Playwright's own browser cannot be downloaded: `CHROME_PATH=/usr/bin/google-chrome node run.js`.

## Don't stall

- Give every step a timeout and every script a limit of a few minutes.
- When something fails twice the same way, stop retrying it, record what failed and why, and report it in the PR.
- Keep inspection scripts in a scratch folder you don't commit.
