// Jembatan Cloudflare Pages lama (all-tool-jbm.pages.dev).
// Proyek Pages masih memakai build "npm run build" + output "dist".
// Di Pages (CF_PAGES=1) kita hanya menulis halaman pengalih ke Worker utama,
// karena aplikasi Next.js-nya sendiri hidup di Cloudflare Workers (OpenNext).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WORKER_ORIGIN = process.env.WORKER_ORIGIN || 'https://all-tool.sionlimitles.workers.dev';

const HTML = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${WORKER_ORIGIN}/">
<title>All Tool pindah ke alamat baru</title>
<style>
html,body{height:100%;margin:0}
body{display:grid;place-items:center;background:#f1ede3;color:#131210;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:24px;box-sizing:border-box}
main{max-width:34ch;text-align:left}
b{display:block;font-size:22px;letter-spacing:-.02em;margin-bottom:10px}
p{font-size:13.5px;line-height:1.55;margin:0 0 16px;color:#4c483e}
a{display:inline-block;background:#131210;color:#f1ede3;text-decoration:none;font-weight:700;font-size:13.5px;padding:14px 18px;border-radius:8px}
</style>
</head>
<body>
<main>
<b>All Tool pindah alamat.</b>
<p>Versi baru ada di ${WORKER_ORIGIN.replace(/^https?:\/\//, '')}. Kamu akan dialihkan otomatis.</p>
<a href="${WORKER_ORIGIN}/" id="go">Buka All Tool</a>
</main>
<script>
(function(){
  var base=${JSON.stringify(WORKER_ORIGIN)};
  var el=document.getElementById('go');
  var rest=location.pathname.replace(/^\\/index\\.html$/,'/')||'/';
  var target=base+rest+location.search+location.hash;
  el.href=target;
  setTimeout(function(){location.replace(target)},50);
})();
</script>
</body>
</html>`;

export async function writeBridge(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const out = path.join(root, 'dist');
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, 'index.html'), HTML, 'utf8');
  // Semua path lain di domain Pages lama dialihkan ke path yang sama di Worker.
  await writeFile(path.join(out, '_redirects'), `/* ${WORKER_ORIGIN}/:splat 302\n`, 'utf8');
  await writeFile(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
  console.log('[pages-bridge] dist/index.html dan dist/_redirects ditulis, mengarah ke ' + WORKER_ORIGIN);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await writeBridge();
}
