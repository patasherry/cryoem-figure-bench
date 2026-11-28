// The app under test: APP=/path/to/app.html, or cryoem-processing-bench.html in the repository root.
const path = require('path'); const fs = require('fs');
const root = path.resolve(__dirname, '..', '..'), def = path.join(root, 'cryoem-processing-bench.html');
module.exports = process.env.APP ? path.resolve(process.env.APP) : fs.existsSync(def) ? def : path.join(root, fs.readdirSync(root).find(f => f !== 'index.html' && /\.html$/.test(f)) || 'cryoem-processing-bench.html');
