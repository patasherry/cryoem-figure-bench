// The fast comparison before a pull request: smoke, every suite you added or changed, and the suites
// mapped to the app sections your diff touches. `node quick.js --list` shows the choice without running it.
const {execSync, spawnSync} = require('child_process'); const fs = require('fs'); const path = require('path');
const APP = require('./lib/app'), BASE = process.env.BASE || 'origin/main';
/* section marker (as in docs/CODEMAP.md) -> suites. Add a line when you add a suite or a section. */
const MAP = {
  'helpers': ['10_jobgraph', '20_fsc'], 'settings': ['01_name', '40_export'], 'state': ['40_export', '55_local_files'],
  'parsing: job.json': ['10_jobgraph'], 'parsing: .cs (NumPy .npy)': ['30_cs_mrc', '35_ctf_stats'], 'parsing: MRC header': ['30_cs_mrc', '20_fsc', '45_mrc_images', '55_local_files'], 'parsing: MRC data': ['45_mrc_images'],
  'parsing: FSC': ['20_fsc'], 'parsing: PDB / mmCIF': ['55_local_files'], 'loading': ['10_jobgraph', '15_folder', '30_cs_mrc', '35_ctf_stats', '45_mrc_images', '50_images', '55_local_files'], 'job graph': ['10_jobgraph', '35_ctf_stats'],
  'figure: shared bits': ['10_jobgraph', '40_export'], 'figure: FSC panel': ['20_fsc'], 'figure: workflow': ['10_jobgraph', '35_ctf_stats', '45_mrc_images', '50_images', '55_local_files'],
  'UI': ['10_jobgraph', '30_cs_mrc', '55_local_files', '65_accessibility'], 'export': ['40_export', '45_mrc_images', '55_local_files'], 'projects': ['40_export', '01_name', '45_mrc_images', '55_local_files'], 'example data': ['00_smoke'], 'events': ['00_smoke', '15_folder', '50_images', '55_local_files', '65_accessibility']};
const root = execSync('git rev-parse --show-toplevel').toString().trim(), rel = path.relative(root, APP).split(path.sep).join('/');
const sh = c => { try { return execSync(c, {cwd: root, maxBuffer: 1 << 28}).toString(); } catch (e) { return ''; } };
const lines = fs.readFileSync(APP, 'utf8').split('\n'), marks = [];
lines.forEach((l, i) => { const m = /\/\* -{6,} (.+?) -{6,} \*\//.exec(l); if (m) marks.push([i + 1, m[1]]); });
const sectionAt = n => { let s = null; for (const [ln, name] of marks) if (ln <= n) s = name; return s; };
const touched = new Set();
sh('git diff -U0 ' + BASE + ' -- ' + rel).split('\n').forEach(l => { const m = /^@@ .* \+(\d+)(?:,(\d+))? @@/.exec(l); if (m) { const a = +m[1], n = m[2] == null ? 1 : +m[2]; for (let i = a; i <= a + Math.max(n - 1, 0); i++) touched.add(sectionAt(i)); } });
const pick = new Set(['00_smoke']);
touched.forEach(s => (MAP[s] || []).forEach(x => pick.add(x)));
(sh('git diff --name-only ' + BASE + ' -- tests/suites') + sh('git ls-files --others --exclude-standard tests/suites')).split('\n').forEach(f => { const m = /tests\/suites\/(.+)\.js$/.exec(f); if (m) pick.add(m[1]); });
process.argv.slice(2).filter(a => a !== '--list').forEach(a => pick.add(a.replace(/\.js$/, '')));
const suites = [...pick].filter(s => fs.existsSync(path.join(__dirname, 'suites', s + '.js'))).map(s => s + '.js');
console.log('Sections touched: ' + ([...touched].filter(Boolean).join(', ') || 'none') + '\nSuites: ' + suites.join(' '));
if (process.argv.includes('--list')) process.exit(0);
process.exit(spawnSync(process.execPath, [path.join(__dirname, 'compare.js')].concat(suites), {stdio: 'inherit'}).status || 0);
