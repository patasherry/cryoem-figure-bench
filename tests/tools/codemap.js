// Lists the app's section markers with line ranges.
//   node tests/tools/codemap.js --plain   print the table for your working copy
//   node tests/tools/codemap.js --write   rewrite the Sections table in docs/CODEMAP.md (the Code map workflow runs this on main)
//   node tests/tools/codemap.js --check   exit 1 if docs/CODEMAP.md is out of date
const fs = require('fs'); const path = require('path');
const APP = require('../lib/app'), DOC = path.join(__dirname, '..', '..', 'docs', 'CODEMAP.md');
const lines = fs.readFileSync(APP, 'utf8').split('\n'), marks = [];
lines.forEach((l, i) => { const m = /\/\* -{6,} (.+?) -{6,} \*\//.exec(l); if (m) marks.push([i + 1, m[1]]); });
const end = lines.findIndex(l => /^\}\)\(\);/.test(l)) + 1 || lines.length;
const doc = fs.existsSync(DOC) ? fs.readFileSync(DOC, 'utf8') : '';
const purpose = {}; doc.replace(/^\| [\d–-]+ \| `(.+?)` \| (.*) \|$/gm, (_, n, p) => { purpose[n] = p; return ''; });
const table = ['| Lines | Section | Purpose |', '|---|---|---|'].concat(marks.map(([ln, name], i) => '| ' + ln + '–' + ((marks[i + 1] ? marks[i + 1][0] : end) - 1) + ' | `' + name + '` | ' + (purpose[name] || 'TODO: describe') + ' |')).join('\n');
const arg = process.argv[2] || '--plain';
if (arg === '--plain') { console.log(table); process.exit(0); }
const re = /<!-- sections:start -->[\s\S]*<!-- sections:end -->/;
if (!re.test(doc)) { console.error('docs/CODEMAP.md has no <!-- sections:start --> block'); process.exit(1); }
const next = doc.replace(re, () => '<!-- sections:start -->\n' + table + '\n<!-- sections:end -->');
if (arg === '--check') { if (next !== doc) { console.error('docs/CODEMAP.md is out of date: run node tests/tools/codemap.js --write'); process.exit(1); } console.log('docs/CODEMAP.md is current'); process.exit(0); }
if (arg === '--write') { fs.writeFileSync(DOC, next); console.log(next === doc ? 'No change' : 'Updated docs/CODEMAP.md'); }
