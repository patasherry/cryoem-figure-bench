// Runs suites one after another against APP (default: the app in the repository root).
//   node run.js               every suite
//   node run.js 10_ 20_fsc    suites whose file names contain these
//   ONLY=fsc node run.js      the same, by pattern
const {execFileSync} = require('child_process'); const fs = require('fs'); const path = require('path');
const dir = path.join(__dirname, 'suites'), pats = process.argv.slice(2).concat(process.env.ONLY ? [process.env.ONLY] : []);
const all = fs.readdirSync(dir).filter(f => /^(\d+_|test_).*\.js$/.test(f)).sort();
const pick = pats.length ? all.filter(f => pats.some(p => f.includes(p) || new RegExp(p).test(f))) : all;
let pass = 0, fail = 0;
for (const f of pick) {
  try { execFileSync(process.execPath, [path.join(dir, f)], {stdio: 'inherit', env: process.env, timeout: 600000}); } catch (e) { console.log('FAIL ' + f + '/suite  exited: ' + e.message); }
  const r = path.join(__dirname, 'results', f.replace(/\.js$/, '.json'));
  if (fs.existsSync(r)) JSON.parse(fs.readFileSync(r, 'utf8')).checks.forEach(c => c.ok ? pass++ : fail++);
}
console.log('\nTotal: ' + pass + ' passed, ' + fail + ' failed in ' + pick.length + ' suites');
