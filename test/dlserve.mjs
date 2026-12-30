// Server lokal khusus uji /api/downloader dan /api/dl (tanpa deploy).
import http from 'node:http';
import { onRequestGet as downloader } from '../functions/api/downloader.js';
import { onRequestGet as dl } from '../functions/api/dl.js';

const port = Number(process.env.DL_PORT) || 8790;

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    const fn = u.pathname === '/api/downloader' ? downloader : u.pathname === '/api/dl' ? dl : null;
    if (!fn) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    try {
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[k] = v;
      const r = await fn({ request: new Request(u.href, { method: req.method, headers }), waitUntil() {} });
      res.writeHead(r.status, Object.fromEntries(r.headers.entries()));
      if (r.body) {
        for await (const chunk of r.body) res.write(Buffer.from(chunk));
      }
      res.end();
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'LOCAL', message: String(e) }));
    }
  })
  .listen(port, () => console.log('dl local: http://127.0.0.1:' + port));
