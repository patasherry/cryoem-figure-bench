// Runs suites on your working copy and on a baseline (BASE, default origin/main), check by check.
// Writes results/compare.md and exits 1 when a check that passed on the baseline fails here (a regression).
//   node compare.js              every suite
//   node compare.js 20_fsc.js    named suites
//   BASE=<git ref or file> node compare.js
const {execFileSync, execSync} = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os');
const APP = require('./lib/app'), dir = path.join(__dirname, 'suites'), RES = path.join(__dirname, 'results');
const all = fs.readdirSync(dir).filter(f => /^(\d+_|test_).*\.js$/.test(f)).sort();
const args = process.argv.slice(2), pick = args.length ? all.filter(f => args.some(a => f === a || f.startsWith(a.replace(/\.js$/, '')))) : all;
const BASE = process.env.BASE || 'origin/main';
let baseApp = BASE, baseDir = null;
if (!fs.existsSync(BASE)) {
  const top = execSync('git rev-parse --show-toplevel', {cwd: __dirname}).toString().trim();
  let rel = path.relative(top, APP).split(path.sep).join('/');
  if (rel.startsWith('..')) rel = fs.existsSync(path.join(top, 'cryoem-processing-bench.html')) ? 'cryoem-processing-bench.html' : (fs.readdirSync(top).find(f => f !== 'index.html' && /\.html$/.test(f)) || rel);   // APP outside the repo: compare with the repo's app on BASE
  baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfb-base-'));
  baseApp = path.join(baseDir, path.basename(rel));
  try { fs.writeFileSync(baseApp, execSync('git show ' + BASE + ':' + rel, {cwd: __dirname, maxBuffer: 1 << 28})); }
  catch (e) { console.log('No baseline at ' + BASE + ':' + rel + ' (new file?). Comparing against nothing.'); baseApp = null; }
  if (baseApp && path.basename(rel) !== 'index.html') {
    try { fs.writeFileSync(path.join(baseDir, 'index.html'), execSync('git show ' + BASE + ':index.html', {cwd: __dirname, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore']})); } catch (e) {}
  }
}
const runAll = (app, out) => { fs.mkdirSync(out, {recursive: true}); const res = {};
  for (const f of pick) { const env = Object.assign({}, process.env, {APP: app, RESULTS_DIR: out});
    try { execFileSync(process.execPath, [path.join(dir, f)], {stdio: 'ignore', env, timeout: 600000}); } catch (e) {}
    const r = path.join(out, f.replace(/\.js$/, '.json')); res[f] = fs.existsSync(r) ? JSON.parse(fs.readFileSync(r, 'utf8')).checks : [{id: f + '/suite', ok: false, detail: 'no result'}]; }
  return res; };
console.log('Running ' + pick.length + ' suites on the working copy…'); const head = runAll(APP, path.join(RES, 'head'));
let base = {}; if (baseApp) { console.log('…and on ' + BASE); base = runAll(baseApp, path.join(RES, 'base')); }
const rows = [], regress = [], fixed = [], newFail = [];
for (const f of pick) {
  const h = head[f] || [], b = new Map((base[f] || []).map(c => [c.id, c.ok]));
  const hp = h.filter(c => c.ok).length; rows.push('| ' + f + ' | ' + hp + ' | ' + (h.length - hp) + ' | ' + (base[f] ? base[f].filter(c => c.ok).length + '/' + base[f].length : '–') + ' |');
  h.forEach(c => { if (b.get(c.id) === true && !c.ok) regress.push(c); else if (b.get(c.id) === false && c.ok) fixed.push(c.id); else if (!b.has(c.id) && c.ok && baseApp) fixed.push(c.id + ' (new)'); else if (!b.has(c.id) && !c.ok) newFail.push(c); });
}
const md = ['## Test suite: this branch vs ' + BASE, '', '| Suite | Pass | Fail | Base pass |', '|---|---|---|---|'].concat(rows,
  ['', '**Regressions (passed on base, fail here): ' + regress.length + '**'], regress.map(c => '- `' + c.id + '` ' + c.detail),
  ['', '**Checks this branch fixes or adds (fail or absent on base, pass here): ' + fixed.length + '**'], fixed.map(id => '- `' + id + '`'),
  ['', '**New checks that fail here: ' + newFail.length + '**'], newFail.map(c => '- `' + c.id + '` ' + c.detail)).join('\n');
fs.writeFileSync(path.join(RES, 'compare.md'), md + '\n'); console.log('\n' + md);
if (baseDir) try { fs.rmSync(baseDir, {recursive: true, force: true}); } catch (e) {}
else if (baseApp && baseApp !== BASE) try { fs.unlinkSync(baseApp); } catch (e) {}
process.exit(regress.length || newFail.length ? 1 : 0);
