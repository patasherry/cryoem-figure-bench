// 2D class montage from cryoSPARC class_averages .mrc stacks (mode 2): tile order, PNG export brightness, and large-stack cap.
const fs = require('fs'); const os = require('os'); const path = require('path'); const zlib = require('zlib');
const {suite, fits, overlaps} = require('../lib/harness');

function decodePng(buf) {
  if (!buf || buf.length < 33 || buf[0] !== 0x89 || buf.slice(1, 4).toString('ascii') !== 'PNG') throw new Error('not a PNG');
  let off = 8, width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  const idats = [];
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off), type = buf.slice(off + 4, off + 8).toString('ascii');
    if (off + 12 + len > buf.length) break;
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; interlace = data[12]; }
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const bpp = {0: 1, 2: 3, 4: 2, 6: 4}[colorType];
  if (bitDepth !== 8 || !bpp || interlace !== 0 || !width || !height || !idats.length) throw new Error('unsupported PNG header');
  const raw = zlib.inflateSync(Buffer.concat(idats)), stride = width * bpp;
  if (raw.length < height * (1 + stride)) throw new Error('truncated IDAT payload');
  const px = new Uint8Array(height * stride);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < height; y++) {
    const flt = raw[y * (1 + stride)], s0 = y * (1 + stride) + 1, d0 = y * stride, u0 = (y - 1) * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[s0 + i], a = i >= bpp ? px[d0 + i - bpp] : 0, b = y > 0 ? px[u0 + i] : 0, c = y > 0 && i >= bpp ? px[u0 + i - bpp] : 0;
      px[d0 + i] = flt === 0 ? x : flt === 1 ? (x + a) & 255 : flt === 2 ? (x + b) & 255 : flt === 3 ? (x + ((a + b) >> 1)) & 255 : (x + paeth(a, b, c)) & 255;
    }
  }
  return {width, height, bpp, px};
}

function countTileLum(png, normBox) {
  const x0 = Math.max(0, Math.floor(normBox.fx0 * png.width)), x1 = Math.min(png.width, Math.ceil(normBox.fx1 * png.width));
  const y0 = Math.max(0, Math.floor(normBox.fy0 * png.height)), y1 = Math.min(png.height, Math.ceil(normBox.fy1 * png.height));
  const mx = Math.max(1, Math.floor((x1 - x0) * 0.06)), my = Math.max(1, Math.floor((y1 - y0) * 0.06));
  let bright = 0, dark = 0, total = 0;
  for (let y = y0 + my; y < y1 - my; y++) {
    for (let x = x0 + mx; x < x1 - mx; x++) {
      const o = (y * png.width + x) * png.bpp;
      const lum = png.bpp >= 3 ? (png.px[o] + png.px[o + 1] + png.px[o + 2]) / 3 : png.px[o];
      total++;
      if (lum >= 128) bright++;
      else if (lum < 64) dark++;
    }
  }
  return {bright, dark, total};
}

async function getCardTiles(p, uid) {
  return p.$eval('#paper svg', (svg, u) => {
    const sr = svg.getBoundingClientRect();
    const g = svg.querySelector('g.card[data-job="' + u + '"]');
    if (!g || !(sr.width > 0 && sr.height > 0)) return [];
    const cr = Array.from(g.querySelectorAll(':scope > rect')).sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0].getBoundingClientRect();
    let els = Array.from(g.querySelectorAll('.tile, [data-tile]'));
    if (!els.length) {
      const imgs = Array.from(g.querySelectorAll('image'));
      if (imgs.length > 1) els = imgs;
    }
    return els.map((el, i) => {
      const r = el.getBoundingClientRect();
      return {
        idx: el.hasAttribute('data-tile') ? +el.getAttribute('data-tile') : i,
        x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom,
        inCard: r.left >= cr.left - 1 && r.top >= cr.top - 1 && r.right <= cr.right + 1 && r.bottom <= cr.bottom + 1,
        fx0: (r.left - sr.left) / sr.width, fy0: (r.top - sr.top) / sr.height,
        fx1: (r.right - sr.left) / sr.width, fy1: (r.bottom - sr.top) / sr.height,
      };
    }).sort((a, b) => a.idx - b.idx);
  }, uid).catch(() => []);
}

suite('45_mrc_images', async ({check, attempt, open, H, allJobs, syn, EXP}) => {
  const C2D = EXP.class2d || {file: 'J7_class_averages.mrc', job: 'J7', classes: 6};

  // 1. 6-class mode-2 stack renders 6 ordered tiles on J7, fits card geometry, and survives project JSON round-trip
  const o = await open(); const h = H(o.p);
  await h.loadFiles(allJobs().concat([syn(C2D.file)]));
  await o.p.waitForSelector('#paper svg g.card[data-job="' + C2D.job + '"]', {timeout: 10000});

  await attempt('montage-6-tiles-and-roundtrip', async () => {
    const tiles = await getCardTiles(o.p, C2D.job);
    if (tiles.length !== C2D.classes) return check('montage-6-tiles-and-roundtrip', false, 'expected ' + C2D.classes + ' tiles on ' + C2D.job + ', got ' + tiles.length);
    // CryoSPARC row-major reading order: tile i+1 is either to the right on the same row or below on a later row
    const ordered = tiles.every((t, i) => i === 0 || t.y > tiles[i - 1].y + t.h * 0.4 || (Math.abs(t.y - tiles[i - 1].y) <= 1.5 && t.x > tiles[i - 1].x));
    const allInCard = tiles.every(t => t.w > 2 && t.h > 2 && t.inCard);
    const svgExp = await h.exportSvg(), boxes = await h.svgBoxes(svgExp);
    const proj = await h.download('#projSave');
    await o.p.click('#clearBtn');
    await o.p.setInputFiles('#projOpen', {name: 'montage-rt.json', mimeType: 'application/json', buffer: proj.buf});
    await o.p.waitForSelector('#paper svg g.card[data-job="' + C2D.job + '"]', {timeout: 10000});
    const tilesAfter = await getCardTiles(o.p, C2D.job);
    const ok = tiles.length === C2D.classes && ordered && allInCard && boxes.clipped.length === 0 &&
      tilesAfter.length === C2D.classes && o.errs.length === 0;
    check('montage-6-tiles-and-roundtrip', ok, JSON.stringify({n: tiles.length, ordered, allInCard, clipped: boxes.clipped, after: tilesAfter.length, errs: o.errs}));
  });

  // 2. Saved PNG check: class 5 tile (index 4, radius 5) has strictly more bright pixels than class 1 tile (index 0, radius 1)
  await attempt('png-class5-brighter-than-class1', async () => {
    await o.p.selectOption('#o-dpi', '300');
    const tiles = await getCardTiles(o.p, C2D.job);
    if (tiles.length < 5) return check('png-class5-brighter-than-class1', false, 'tiles=' + tiles.length);
    const dl = await h.download('#savePng'), png = decodePng(dl.buf);
    const c1 = countTileLum(png, tiles[0]), c5 = countTileLum(png, tiles[4]);
    const ok = c1.total > 50 && c5.total > 50 && c1.bright > 0 && c1.dark > c1.bright &&
      c5.dark > c5.bright && c5.bright > c1.bright * 4 && o.errs.length === 0;
    check('png-class5-brighter-than-class1', ok, JSON.stringify({c1, c5, w: png.width, h: png.height}));
  });
  await o.close();

  // 3. Large stack (500 classes, 256x256, mode 2 = ~125 MB): single bounded read, capped tile count, and footnote
  const o2 = await open(), h2 = H(o2.p);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cfb-mrc500-'));
  try {
    await attempt('large-stack-cap-and-footnote', async () => {
      const nx = 256, ny = 256, nz = 500, preSlices = 80;
      const hdr = Buffer.alloc(1024);
      hdr.writeInt32LE(nx, 0); hdr.writeInt32LE(ny, 4); hdr.writeInt32LE(nz, 8); hdr.writeInt32LE(2, 12);
      hdr.writeInt32LE(nx, 28); hdr.writeInt32LE(ny, 32); hdr.writeInt32LE(1, 36);
      hdr.writeFloatLE(nx * 1.06, 40); hdr.writeFloatLE(ny * 1.06, 44); hdr.writeFloatLE(1.06, 48);
      hdr.writeFloatLE(90, 52); hdr.writeFloatLE(90, 56); hdr.writeFloatLE(90, 60);
      hdr.writeInt32LE(1, 64); hdr.writeInt32LE(2, 68); hdr.writeInt32LE(3, 72);
      hdr.write('MAP ', 208, 'ascii'); hdr[212] = 0x44; hdr[213] = 0x44;
      const sliceBytes = nx * ny * 4, prefix = Buffer.alloc(sliceBytes * preSlices);
      for (let s = 0; s < preSlices; s++) {
        const r2 = (8 + (s % 20)) * (8 + (s % 20)), baseOff = s * sliceBytes;
        for (let y = 96; y < 160; y++) for (let x = 96; x < 160; x++) {
          if ((x - 127.5) * (x - 127.5) + (y - 127.5) * (y - 127.5) <= r2) prefix.writeFloatLE(1.0, baseOff + (y * nx + x) * 4);
        }
      }
      const bigPath = path.join(tmp, 'J7_020_class_averages.mrc');
      const fd = fs.openSync(bigPath, 'w');
      try {
        fs.writeSync(fd, hdr, 0, 1024, 0);
        fs.writeSync(fd, prefix, 0, prefix.length, 1024);
        fs.ftruncateSync(fd, 1024 + nz * sliceBytes);
      } finally { fs.closeSync(fd); }

      await h2.loadFiles(allJobs().concat([bigPath]));
      await o2.p.waitForSelector('#paper svg g.card[data-job="J7"]', {timeout: 15000});
      const tiles = await getCardTiles(o2.p, 'J7');
      const foot = await o2.p.$$eval('#paper svg text.footnote', ts => ts.map(t => t.textContent).join(' | '));
      const boxes = await h2.svgBoxes(await h2.exportSvg());
      let pairOverlaps = 0;
      for (let i = 0; i < boxes.cards.length; i++) for (let j = i + 1; j < boxes.cards.length; j++) if (overlaps(boxes.cards[i], boxes.cards[j])) pairOverlaps++;
      const ok = tiles.length > 0 && tiles.length < nz && /\b500\b/.test(foot) && foot.includes(String(tiles.length)) &&
        boxes.clipped.length === 0 && pairOverlaps === 0 && o2.errs.length === 0;
      check('large-stack-cap-and-footnote', ok, JSON.stringify({tiles: tiles.length, foot, clipped: boxes.clipped, pairOverlaps, errs: o2.errs}));
    });
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
    await o2.close();
  }

  // 4. Extended header (nsymbt > 0) + gzipped .mrc.gz + standalone upload without job.json
  const o3 = await open(), h3 = H(o3.p);
  try {
    await attempt('nsymbt-and-gzip-standalone', async () => {
      const src = fs.readFileSync(syn(C2D.file));
      const nsymbt = 256, ext = Buffer.alloc(nsymbt);
      for (let i = 0; i < nsymbt; i += 4) ext.writeFloatLE(9999.0, i); // poison extended header to catch missing nsymbt offset
      const hdr = Buffer.from(src.subarray(0, 1024));
      hdr.writeInt32LE(nsymbt, 92);
      const gzBuf = zlib.gzipSync(Buffer.concat([hdr, ext, src.subarray(1024)]));

      await o3.p.setInputFiles('#fileIn', {name: 'J7_class_averages.mrc.gz', mimeType: 'application/gzip', buffer: gzBuf});
      await o3.p.waitForSelector('#paper svg g.card[data-job="J7"]', {timeout: 10000});
      const cards = await h3.cards(), tiles = await getCardTiles(o3.p, 'J7');
      if (tiles.length !== C2D.classes) return check('nsymbt-and-gzip-standalone', false, 'cards=' + cards.join(',') + ' tiles=' + tiles.length);
      await o3.p.selectOption('#o-dpi', '300');
      const png = decodePng((await h3.download('#savePng')).buf);
      const c1 = countTileLum(png, tiles[0]), c5 = countTileLum(png, tiles[4]);
      const ok = JSON.stringify(cards) === JSON.stringify(['J7']) && tiles.length === C2D.classes &&
        c1.bright > 0 && c1.dark > c1.bright && c5.bright > c1.bright * 4 && o3.errs.length === 0;
      check('nsymbt-and-gzip-standalone', ok, JSON.stringify({cards, n: tiles.length, c1, c5, errs: o3.errs}));
    });
  } finally { await o3.close(); }
});
