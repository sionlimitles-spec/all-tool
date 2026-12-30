// Server lokal untuk uji: serve dist/ + panggil Pages Function tanpa deploy.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { onRequest } from '../functions/api/amfind.js';
import { onRequestGet as dlDownloader } from '../functions/api/downloader.js';
import { onRequestGet as dlStream } from '../functions/api/dl.js';

const root = path.resolve('dist');
const port = Number(process.env.APP_PORT) || 8788;
// Uji jalur cadangan: PORT=8789 BLOCK=1 node test/serve.mjs -> paksa sumber gagal total.
if (process.env.BLOCK === '1') globalThis.__AMFIND_TIKWM_BASE__ = 'http://127.0.0.1:9/api/';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname.startsWith('/api/')) {
      try {
        const headers = {};
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[k] = v;
        const fn = u.pathname === '/api/downloader' ? dlDownloader : u.pathname === '/api/dl' ? dlStream : onRequest;
        const r = await fn({ request: new Request(u.href, { method: req.method, headers }), waitUntil() {} });
        res.writeHead(r.status, Object.fromEntries(r.headers.entries()));
        res.end(Buffer.from(await r.arrayBuffer()));
      } catch (e) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'LOCAL', message: String(e) }));
      }
      return;
    }
    let p = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!p.startsWith(root)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, 'index.html');
    res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(p).pipe(res);
  })
  .listen(port, () => console.log('local: http://127.0.0.1:' + port));
