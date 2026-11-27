// Prints only the failed checks from the last run (results/*.json). Read this, not the full logs.
const fs = require('fs'); const path = require('path'); const dir = path.join(__dirname, 'results');
if (!fs.existsSync(dir)) { console.log('No results yet. Run node run.js first.'); process.exit(0); }
let n = 0;
for (const f of fs.readdirSync(dir).filter(f => /\.json$/.test(f)).sort()) {
  let r; try { r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
  if (!r.checks) continue;
  r.checks.filter(c => !c.ok).forEach(c => { n++; console.log(c.id + (c.detail ? '  ' + c.detail : '')); });
}
console.log(n ? '\n' + n + ' failed checks' : 'No failed checks.');
