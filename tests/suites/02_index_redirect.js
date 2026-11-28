// GitHub Pages root redirect: index.html forwards to cryoem-processing-bench.html preserving query and hash.
const http = require('http'); const fs = require('fs'); const path = require('path'); const {chromium} = require('playwright');
const {suite, H, APP} = require('../lib/harness');

function getRaw(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
      let body = ''; res.setEncoding('utf8');
      res.on('data', d => { body += d; });
      res.on('end', () => resolve({status: res.statusCode, body}));
    }).on('error', reject);
  });
}

suite('02_index_redirect', async ({check, attempt}) => {
  const root = path.dirname(APP), appName = path.basename(APP), indexFile = path.join(root, 'index.html');
  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (u === '/' || u === '/index.html' || u === '/cryoem-figure-bench/' || u === '/cryoem-figure-bench/index.html') {
      if (fs.existsSync(indexFile)) { res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return res.end(fs.readFileSync(indexFile)); }
      res.writeHead(404); return res.end('missing index.html');
    }
    if (u === '/' + appName || u === '/cryoem-figure-bench/' + appName) {
      if (fs.existsSync(APP)) { res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return res.end(fs.readFileSync(APP)); }
      res.writeHead(404); return res.end('missing app');
    }
    res.writeHead(404); res.end();
  });
  const port = await new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
  const base = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined});
  try {
    const openAt = async rel => {
      const ctx = await browser.newContext({viewport: {width: 1280, height: 900}});
      const p = await ctx.newPage(), errs = [];
      p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      const res = await p.goto(base + rel);
      return {ctx, p, res, errs};
    };

    await attempt('redirect-root', async () => {
      const {ctx, p, res, errs} = await openAt('/');
      try {
        if (!res || res.status() !== 200) return check('redirect-root', false, 'HTTP ' + (res && res.status()));
        await p.waitForURL(u => u.pathname === '/' + appName, {timeout: 5000});
        await p.waitForSelector('#appName', {timeout: 5000});
        const hist = await p.evaluate(() => history.length);
        const ok = (await p.title()) === 'Cryo-EM Processing Bench' && !!(await p.$('#empty')) && !(await p.$('#paper svg')) && hist === 2 && errs.length === 0;
        check('redirect-root', ok, p.url() + ' hist=' + hist + (errs.length ? ' errs=' + errs.join(' / ') : ''));
      } finally { await ctx.close(); }
    });

    await attempt('redirect-example', async () => {
      const {ctx, p, res} = await openAt('/#example');
      try {
        if (!res || res.status() !== 200) return check('redirect-example', false, 'HTTP ' + (res && res.status()));
        await p.waitForURL(u => u.pathname === '/' + appName && u.hash === '#example', {timeout: 5000});
        await p.waitForSelector('#paper svg', {timeout: 5000});
        const cards = await H(p).cards();
        check('redirect-example', cards.length >= 10 && cards.includes('J14'), p.url() + ' cards=' + cards.join(','));
      } finally { await ctx.close(); }
    });

    await attempt('redirect-search-hash', async () => {
      const {ctx, p, res} = await openAt('/index.html?demo=1&v=2#example');
      try {
        if (!res || res.status() !== 200) return check('redirect-search-hash', false, 'HTTP ' + (res && res.status()));
        await p.waitForURL(u => u.pathname === '/' + appName, {timeout: 5000});
        await p.waitForSelector('#paper svg', {timeout: 5000});
        const u = new URL(p.url()), cards = await H(p).cards();
        check('redirect-search-hash', u.search === '?demo=1&v=2' && u.hash === '#example' && cards.includes('J14'), p.url());
      } finally { await ctx.close(); }
    });

    await attempt('redirect-subpath', async () => {
      const {ctx, p, res} = await openAt('/cryoem-figure-bench/#example');
      try {
        if (!res || res.status() !== 200) return check('redirect-subpath', false, 'HTTP ' + (res && res.status()));
        await p.waitForURL(u => u.pathname === '/cryoem-figure-bench/' + appName && u.hash === '#example', {timeout: 5000});
        await p.waitForSelector('#paper svg', {timeout: 5000});
        const cards = await H(p).cards();
        check('redirect-subpath', cards.includes('J14'), p.url());
      } finally { await ctx.close(); }
    });

    await attempt('redirect-same-origin', async () => {
      const {ctx, p, res} = await openAt('/?//evil.com#//evil.com');
      try {
        if (!res || res.status() !== 200) return check('redirect-same-origin', false, 'HTTP ' + (res && res.status()));
        await p.waitForURL(u => u.pathname === '/' + appName, {timeout: 5000});
        await p.waitForSelector('#appName', {timeout: 5000});
        const u = new URL(p.url());
        check('redirect-same-origin', u.host === '127.0.0.1:' + port && u.pathname === '/' + appName && u.search === '?//evil.com' && u.hash === '#//evil.com', p.url());
      } finally { await ctx.close(); }
    });

    await attempt('noscript-fallback', async () => {
      const raw = await getRaw(base + '/');
      if (raw.status !== 200) return check('noscript-fallback', false, 'HTTP ' + raw.status);
      const hasMarkup = /<noscript>[\s\S]*http-equiv=["']refresh["'][\s\S]*cryoem-processing-bench\.html[\s\S]*<\/noscript>/i.test(raw.body)
        && /<a\b[^>]*href=["']cryoem-processing-bench\.html["']/i.test(raw.body);
      const ctx = await browser.newContext({javaScriptEnabled: false, viewport: {width: 1280, height: 900}});
      try {
        const p = await ctx.newPage();
        await p.goto(base + '/');
        await p.waitForURL(u => u.pathname === '/' + appName, {timeout: 5000});
        await p.waitForSelector('#appName', {timeout: 5000});
        const hdr = (await H(p).text('#appName')).trim();
        check('noscript-fallback', hasMarkup && hdr === 'Cryo-EM Processing Bench', p.url() + ' hdr=' + hdr);
      } finally { await ctx.close(); }
    });
  } finally {
    await browser.close();
    srv.close();
  }
});
