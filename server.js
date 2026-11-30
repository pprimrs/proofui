// ProofUI Audit - zero-dependency local server.  Run:  node server.js   then open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

async function grab(url, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'ProofUI-Audit/1.0 (+local)' } });
    const text = await r.text();
    return { ok: r.ok, status: r.status, url: r.url, text: text.slice(0, 2500000) };
  } finally { clearTimeout(t); }
}

async function fetchPage(target) {
  const u = new URL(target);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) URLs are supported');
  const page = await grab(u.href);
  if (!page.ok) throw new Error('The page answered with HTTP ' + page.status);
  const html = page.text;
  const links = [];
  const re = /<link\b[^>]*>/gi; let m;
  while ((m = re.exec(html)) && links.length < 6) {
    if (/rel\s*=\s*["']?stylesheet/i.test(m[0])) { const h = /href\s*=\s*["']([^"']+)["']/i.exec(m[0]); if (h) { try { links.push(new URL(h[1], page.url).href); } catch (e) {} } }
  }
  let css = '';
  for (const l of links) { try { const c = await grab(l, 8000); if (c.ok) css += '\n/* ' + l + ' */\n' + c.text; } catch (e) {} }
  return { html, css, finalUrl: page.url, stylesheets: links.length };
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/api/fetch') {
    res.setHeader('content-type', 'application/json');
    try {
      const out = await fetchPage(u.searchParams.get('url') || '');
      res.end(JSON.stringify(out));
    } catch (e) { res.statusCode = 502; res.end(JSON.stringify({ error: e.name === 'AbortError' ? 'The site took too long to answer' : e.message })); }
    return;
  }
  let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
  const file = path.join(PUB, path.normalize(p));
  if (!file.startsWith(PUB)) { res.statusCode = 403; return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    res.end(buf);
  });
}).listen(PORT, () => console.log('ProofUI Audit is running at http://localhost:' + PORT));
