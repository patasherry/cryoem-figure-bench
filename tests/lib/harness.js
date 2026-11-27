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
  return {
    loadFiles: async files => { await p.setInputFiles('#fileIn', files); await p.waitForTimeout(250); },
    example: async () => { await p.click('#exampleBtn'); await p.waitForSelector('#paper svg'); },
    svg: () => p.$eval('#paper', el => { const s = el.querySelector('svg'); return s ? s.outerHTML : ''; }),
    cards: () => p.$$eval('#paper svg g.card', gs => gs.map(g => g.getAttribute('data-job'))),
    cardText: uid => p.$eval('#paper svg g.card[data-job="' + uid + '"]', g => Array.from(g.querySelectorAll('text')).map(t => t.textContent).join(' | ')),
    flowText: uid => p.$eval('#paper svg text.flow[data-job="' + uid + '"]', t => t.textContent).catch(() => null),
    warnings: () => p.$$eval('#warnings li', ls => ls.map(l => l.textContent)),
    text: sel => p.$eval(sel, el => el.textContent),
    download: async sel => { const [dl] = await Promise.all([p.waitForEvent('download', {timeout: 10000}), p.click(sel)]); const f = await dl.path(); return {name: dl.suggestedFilename(), buf: fs.readFileSync(f)}; },
  };
}
/* Check reporter. Each check has a stable id; a thrown error is a failed check, not a crashed suite. */
function suite(name, body) {
  const checks = [], t0 = Date.now();
  const check = (id, ok, detail) => { checks.push({id: name + '/' + id, ok: !!ok, detail: detail == null ? '' : String(detail).slice(0, 300)}); console.log((ok ? 'PASS ' : 'FAIL ') + name + '/' + id + (ok || detail == null ? '' : '  ' + String(detail).slice(0, 200))); };
  const attempt = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, 'threw: ' + (e && e.message || e)); } };
  (async () => {
    try { await body({check, attempt, open, H, syn, jobFile, allJobs, EXP}); } catch (e) { check('suite', false, 'threw: ' + (e && e.stack || e)); }
    const out = {suite: name, app: APP, ms: Date.now() - t0, checks};
    fs.writeFileSync(path.join(RES, name + '.json'), JSON.stringify(out, null, 1));
    const f = checks.filter(c => !c.ok).length; console.log(name + ': ' + (checks.length - f) + ' passed, ' + f + ' failed');
    if (server) server.close(); process.exit(0);
  })();
}
const near = (a, b, tol) => isFinite(a) && Math.abs(a - b) <= tol;
module.exports = {open, H, suite, syn, jobFile, allJobs, EXP, near, APP, RES};
