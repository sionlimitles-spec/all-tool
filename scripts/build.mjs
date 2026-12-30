// Satu pintu untuk "npm run build".
// - Di Cloudflare Pages (CF_PAGES=1): tulis jembatan pengalih ke Worker (dist/).
// - Di lokal / OpenNext: jalankan `next build` seperti biasa.
import { spawnSync } from 'node:child_process';

if (process.env.CF_PAGES === '1') {
  await import('./pages-bridge.mjs').then((m) => m.writeBridge());
} else {
  const r = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
  process.exit(r.status ?? 1);
}
