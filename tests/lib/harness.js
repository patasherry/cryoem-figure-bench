// Shared harness for the browser suites. Point it at any build with APP=/path/to/app.html.
// Every suite drives the page only through its UI and DOM, never its internals.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..'), DATA = path.join(ROOT, 'data'), SYN = path.join(DATA, 'synth'), RES = process.env.RESULTS_DIR ? path.resolve(process.env.RESULTS_DIR) : path.join(ROOT, 'results');
const APP = require('./app');
const EXP = JSON.parse(fs.readFileSync(path.join(SYN, 'expected.json'), 'utf8'));
fs.mkdirSync(RES, {recursive: true});

/* Synthetic inputs by short name. Never point a suite at real lab files. */
const syn = (...p) => path.join(SYN, ...p);
const jobFile = uid => syn('P1', uid, 'job.json');
const allJobs = () => fs.readdirSync(syn('P1')).filter(d => /^J\d+$/.test(d)).sort((a, b) => +a.slice(1) - +b.slice(1)).map(jobFile);

let server, port;
function serve() {
  if (server) return Promise.resolve(port);
  server = http.createServer((req, res) => { const u = req.url.split('?')[0];
    if (u === '/' || u === '/index.html') { res.writeHead(200, {'content-type': 'text/html'}); return res.end(fs.readFileSync(APP)); }
    res.writeHead(404); res.end(); });
  return new Promise(r => server.listen(0, '127.0.0.1', () => { port = server.address().port; r(port); }));
}
/* A fresh browser page on the app. CHROME_PATH uses an installed Chrome instead of Playwright's download. */
async function open(o = {}) {
  await serve();
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined});
  const ctx = await browser.newContext({viewport: {width: o.width || 1280, height: 900}, acceptDownloads: true});
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://127.0.0.1:' + port + '/' + (o.hash || ''));
  return {p, errs, close: async () => { await browser.close(); }};
}
/* UI helpers. Everything goes through the page's controls. */
function H(p) {
  const dl = async sel => { const [d] = await Promise.all([p.waitForEvent('download', {timeout: 10000}), p.click(sel)]); const f = await d.path(); return {name: d.suggestedFilename(), buf: fs.readFileSync(f)}; };
  return {
    loadFiles: async files => { await p.setInputFiles('#fileIn', files); await p.waitForTimeout(250); },
    example: async () => { await p.click('#exampleBtn'); await p.waitForSelector('#paper svg'); },
    svg: () => p.$eval('#paper', el => { const s = el.querySelector('svg'); return s ? s.outerHTML : ''; }),
    cards: () => p.$$eval('#paper svg g.card', gs => gs.map(g => g.getAttribute('data-job'))),
    cardText: uid => p.$eval('#paper svg g.card[data-job="' + uid + '"]', g => Array.from(g.querySelectorAll('text')).map(t => t.textContent).join(' | ')),
    flowText: uid => p.$eval('#paper svg text.flow[data-job="' + uid + '"]', t => t.textContent).catch(() => null),
    warnings: () => p.$$eval('#warnings li', ls => ls.map(l => l.textContent)),
    text: sel => p.$eval(sel, el => el.textContent),
    download: dl,
    exportSvg: async () => (await dl('#saveSvg')).buf.toString('utf8'),
    svgBoxes: async (svg, tol = 2, sel = null) => {
      if (typeof tol === 'string') { const s = tol; tol = sel == null ? 2 : sel; sel = s; }
      const tTol = tol == null ? 2 : tol, pg = await p.context().newPage();
      try {
        const body = String(svg || '').replace(/^\s*<\?xml[^?]*\?>\s*/i, '');
        await pg.setContent('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0}svg{display:block}</style><body>' + body + '</body>');
        await pg.waitForSelector('svg', {timeout: 5000});
        return await pg.evaluate(([tTol, qSel]) => {
          const svgEl = document.querySelector('svg');
          const bb = el => { const r = el.getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom}; };
          const fits = (a, b, t) => a.x >= b.x - t && a.y >= b.y - t && a.right <= b.right + t && a.bottom <= b.bottom + t;
          const root = bb(svgEl), cardMap = new Map();
          const cards = Array.from(svgEl.querySelectorAll('g.card')).map(g => {
            const rs = Array.from(g.querySelectorAll(':scope > rect'));
            const rEl = rs.length ? rs.reduce((m, r) => { const a = bb(r), b = bb(m); return a.w * a.h > b.w * b.h ? r : m; }) : (g.querySelector('rect') || g);
            const cb = Object.assign({job: g.getAttribute('data-job') || ''}, bb(rEl));
            cardMap.set(g, cb); return cb;
          });
          const texts = [], clipped = [];
          Array.from(svgEl.querySelectorAll('text')).forEach(el => {
            const s = el.textContent || ''; if (!s.trim() || el.closest('defs,clipPath,mask,symbol,pattern')) return;
            const b = bb(el); if (!(b.w > 0 && b.h > 0)) return;
            const cg = el.closest('g.card'), cb = cg ? cardMap.get(cg) : null;
            const tb = Object.assign({t: s, text: s, job: (cg && cg.getAttribute('data-job')) || el.getAttribute('data-job') || '', cls: el.getAttribute('class') || ''}, b);
            texts.push(tb);
            if (!fits(tb, root, tTol) || (cb && !fits(tb, cb, tTol))) clipped.push(s);
          });
          const box = qSel ? (one => one ? bb(one) : null)(svgEl.querySelector(qSel)) : null;
          return {root, svg: root, cards, texts, clipped, box};
        }, [tTol, sel || null]);
      } finally { await pg.close(); }
    },
  };
}
/* Check reporter. Each check has a stable id; a thrown error is a failed check, not a crashed suite. */
function suite(name, body) {
  const checks = [], t0 = Date.now();
  const check = (id, ok, detail) => { checks.push({id: name + '/' + id, ok: !!ok, detail: detail == null ? '' : String(detail).slice(0, 300)}); console.log((ok ? 'PASS ' : 'FAIL ') + name + '/' + id + (ok || detail == null ? '' : '  ' + String(detail).slice(0, 200))); };
  const attempt = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, 'threw: ' + (e && e.message || e)); } };
  (async () => {
    try { await body({check, attempt, open, H, syn, jobFile, allJobs, EXP, fits, overlaps}); } catch (e) { check('suite', false, 'threw: ' + (e && e.stack || e)); }
    const out = {suite: name, app: APP, ms: Date.now() - t0, checks};
    fs.writeFileSync(path.join(RES, name + '.json'), JSON.stringify(out, null, 1));
    const f = checks.filter(c => !c.ok).length; console.log(name + ': ' + (checks.length - f) + ' passed, ' + f + ' failed');
    if (server) server.close(); process.exit(0);
  })();
}
const near = (a, b, tol) => isFinite(a) && Math.abs(a - b) <= tol;
const fits = (a, b, tol = 0) => a.x >= b.x - tol && a.y >= b.y - tol && a.right <= b.right + tol && a.bottom <= b.bottom + tol;
const overlaps = (a, b, tol = 0.01) => Math.min(a.right, b.right) - Math.max(a.x, b.x) > tol && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > tol;
module.exports = {open, H, suite, syn, jobFile, allJobs, EXP, near, fits, overlaps, APP, RES};
