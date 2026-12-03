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

  await attempt('card-image-padding', async () => {
    const zlib = require('zlib');
    const mkPng = (w, ht) => {
      const row = Buffer.alloc(1 + w * 3, 180); row[0] = 0;
      const raw = Buffer.concat(Array.from({length: ht}, () => row));
      const chunk = (t, d) => {
        const tb = Buffer.from(t, 'ascii'), len = Buffer.alloc(4), crc = Buffer.alloc(4);
        len.writeUInt32BE(d.length, 0); crc.writeUInt32BE(zlib.crc32(Buffer.concat([tb, d])) >>> 0, 0);
        return Buffer.concat([len, tb, d, crc]);
      };
      const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(ht, 4); ihdr[8] = 8; ihdr[9] = 2;
      return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
    };
    await p.click('#clearBtn');
    await h.loadFiles(allJobs().concat([syn('model_fit.cif')]));
    await p.setInputFiles('#fileIn', [
      {name: 'J7_wide_plot.png', mimeType: 'image/png', buffer: mkPng(360, 100)},
      {name: 'chimerax_square_fit.png', mimeType: 'image/png', buffer: mkPng(200, 200)},
    ]);
    await p.waitForTimeout(250);

    const measureAt = async widthMM => {
      await p.selectOption('#o-widthMM', String(widthMM));
      const svg = await h.exportSvg();
      const boxes = await h.svgBoxes(svg);
      const pg = await p.context().newPage();
      try {
        await pg.setContent('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0}svg{display:block}</style><body>' + svg.replace(/^\s*<\?xml[^?]*\?>\s*/i, '') + '</body>');
        await pg.waitForSelector('svg');
        const clearances = await pg.evaluate(() => ['J7', 'fit'].map(uid => {
          const g = document.querySelector('g.card[data-job="' + uid + '"]');
          const rect = Array.from(g.querySelectorAll(':scope > rect')).sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0].getBoundingClientRect();
          const img = g.querySelector('image').getBoundingClientRect();
          const txtRight = Math.max(...Array.from(g.querySelectorAll(':scope > text')).map(t => t.getBoundingClientRect().right));
          return {uid, rightGap: +(rect.right - img.right).toFixed(2), gutter: +(img.x - txtRight).toFixed(2)};
        }));
        return {clipped: boxes.clipped, clearances};
      } finally { await pg.close(); }
    };

    const m89 = await measureAt(89);
    const m183 = await measureAt(183);
    const okAt = m => m.clipped.length === 0 && m.clearances.every(c => c.rightGap >= 5 && c.gutter >= 5);
    check('card-image-padding', okAt(m89) && okAt(m183), JSON.stringify({m89, m183}));
  });

  await attempt('pxx-and-cryosparc-prefix-images', async () => {
    const fs = require('fs');
    const png = fs.readFileSync(syn('J7_2D_classes.png'));
    await p.click('#clearBtn');
    await p.selectOption('#o-widthMM', '183');
    await h.loadFiles(allJobs());
    await h.loadFiles([
      {name: 'P1_J7_2D_classes.png', mimeType: 'image/png', buffer: png},
      {name: 'cryosparc_P1_J13_005_real_space_slices.png', mimeType: 'image/png', buffer: png},
      {name: 'P1_S2_J11_vs_J13_comparison.png', mimeType: 'image/png', buffer: png},
      {name: 'pdb_fit_vs_J14.png', mimeType: 'image/png', buffer: png},
    ]);
    const sels1 = await p.$$eval('#imgList select', ss => ss.map(s => s.value));
    const counts1 = [await imgsOn('J7'), await imgsOn('J13'), await imgsOn('J11'), await imgsOn('J14'), await imgsOn('fit')];
    const proj = await h.download('#projSave');
    await p.click('#clearBtn');
    await p.setInputFiles('#projOpen', {name: 'img-pref.json', mimeType: 'application/json', buffer: proj.buf});
    await p.waitForTimeout(250);
    const sels2 = await p.$$eval('#imgList select', ss => ss.map(s => s.value));
    const counts2 = [await imgsOn('J7'), await imgsOn('J13'), await imgsOn('J11'), await imgsOn('J14'), await imgsOn('fit')];
    const ok = JSON.stringify(sels1) === JSON.stringify(['J7', 'J13', 'J11', 'fit']) &&
      JSON.stringify(counts1) === JSON.stringify([1, 1, 1, 0, 1]) &&
      JSON.stringify(sels2) === JSON.stringify(sels1) &&
      JSON.stringify(counts2) === JSON.stringify(counts1);
    check('pxx-and-cryosparc-prefix-images', ok, JSON.stringify({sels1, counts1, sels2, counts2}));
  });

  await close();
});
