// The app under test: APP=/path/to/app.html, or the single HTML file in the repository root.
const path = require('path'); const fs = require('fs');
const root = path.resolve(__dirname, '..', '..');
module.exports = process.env.APP ? path.resolve(process.env.APP) : path.join(root, fs.readdirSync(root).find(f => /\.html$/.test(f)) || 'cryoem-processing-bench.html');
