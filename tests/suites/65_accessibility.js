// Keyboard navigation, focus rings, and screen-reader ARIA live regions (#73).
const {suite} = require('../lib/harness');

suite('65_accessibility', async ({check, attempt, open, H, allJobs}) => {
  const {p, errs, close} = await open();
  const h = H(p);

  await attempt('header-upload-tab-order', async () => {
    const want = ['exampleBtn', 'fileIn', 'dirIn', 'projSave', 'projOpen', 'clearBtn'];
    const got = [], labelRings = {};
    for (let i = 0; i < want.length; i++) {
      await p.keyboard.press('Tab');
      const st = await p.evaluate(() => {
        const a = document.activeElement, id = a ? a.id : '';
        const lbl = id ? document.querySelector('label.btn[for="' + id + '"]') : null;
        const cs = lbl ? getComputedStyle(lbl) : (a ? getComputedStyle(a) : null);
        return {id, labelFound: !!lbl, outlineStyle: cs ? cs.outlineStyle : 'none', outlineWidth: cs ? parseFloat(cs.outlineWidth) : 0};
      });
      got.push(st.id);
      if (['fileIn', 'dirIn', 'projOpen'].includes(st.id)) labelRings[st.id] = st;
    }
    const ringsOk = ['fileIn', 'dirIn', 'projOpen'].every(id => labelRings[id] && labelRings[id].labelFound && labelRings[id].outlineStyle !== 'none' && labelRings[id].outlineWidth >= 2);
    check('header-upload-tab-order', JSON.stringify(got) === JSON.stringify(want) && ringsOk, JSON.stringify({got, labelRings}));
  });

  await attempt('joblist-keyboard-select-and-focus-ring', async () => {
    await h.example();
    await p.focus('#o-showSide');
    await p.keyboard.press('Tab');
    const j1 = await p.evaluate(() => {
      const a = document.activeElement, cs = a ? getComputedStyle(a) : null;
      return {
        isInput: !!(a && a.matches('#jobList li[data-job="J1"] input.jobLabel')),
        outlineStyle: cs ? cs.outlineStyle : 'none',
        outlineWidth: cs ? parseFloat(cs.outlineWidth) : 0,
        cur: document.querySelector('#jobList li.cur')?.dataset.job || '',
        detail: document.getElementById('jobDetail').textContent,
      };
    });
    await p.keyboard.press('Tab');
    const j2 = await p.evaluate(() => {
      const a = document.activeElement, cs = a ? getComputedStyle(a) : null;
      return {
        isInput: !!(a && a.matches('#jobList li[data-job="J2"] input.jobLabel')),
        outlineStyle: cs ? cs.outlineStyle : 'none',
        outlineWidth: cs ? parseFloat(cs.outlineWidth) : 0,
        cur: document.querySelector('#jobList li.cur')?.dataset.job || '',
        detail: document.getElementById('jobDetail').textContent,
      };
    });
    const ok = j1.isInput && j1.outlineStyle !== 'none' && j1.outlineWidth >= 2 && j1.cur === 'J1' && j1.detail.includes('J1 import_movies') &&
      j2.isInput && j2.outlineStyle !== 'none' && j2.outlineWidth >= 2 && j2.cur === 'J2' && j2.detail.includes('J2 patch_motion_correction_multi');
    check('joblist-keyboard-select-and-focus-ring', ok, JSON.stringify({j1, j2}));
  });

  await attempt('warnings-aria-live', async () => {
    await p.click('#clearBtn');
    await h.loadFiles(allJobs().filter(f => !f.includes('/J9/') && !f.includes('\\J9\\')));
    const st = await p.evaluate(() => {
      const u = document.getElementById('warnings');
      return {
        ariaLive: u ? u.getAttribute('aria-live') : null,
        role: u ? u.getAttribute('role') : null,
        items: Array.from(u ? u.querySelectorAll('li') : []).map(l => l.textContent),
      };
    });
    const ok = st.ariaLive === 'polite' && st.role === 'status' && st.items.some(t => t.startsWith('J9 is a parent')) && errs.length === 0;
    check('warnings-aria-live', ok, JSON.stringify({st, errs}));
  });

  await close();
});
