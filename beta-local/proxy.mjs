// BETA-ONLY single-origin server: serves apps/web/dist and proxies /api -> API. No deps.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../apps/web/dist');
const port = Number(process.env.PROXY_PORT ?? 18080);
const apiPort = Number(process.env.PORT ?? 13001);
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2','.map':'application/json' };
const sec = { 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin' };
http.createServer((req, res) => {
  if (req.url.startsWith('/api/') || req.url === '/api') {
    const p = http.request({ host:'127.0.0.1', port:apiPort, path:req.url, method:req.method,
      headers:{ ...req.headers, host:req.headers.host, 'x-forwarded-proto': req.headers['x-forwarded-proto'] ?? 'http' } },
      (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    p.on('error', () => { res.writeHead(502); res.end('API unavailable'); });
    return req.pipe(p);
  }
  let f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
  const ext = path.extname(f);
  res.writeHead(200, { ...sec, 'Content-Type': types[ext] ?? 'application/octet-stream',
    'Cache-Control': ext === '.html' || f.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600' });
  fs.createReadStream(f).pipe(res);
}).listen(port, '0.0.0.0', () => console.log('proxy on', port));
