// /api/dl - meneruskan unduhan dari CDN resmi ke perangkat pengguna (streaming).
// Tidak ada berkas yang disimpan di server; ini hanya pipa agar tombol unduh bekerja
// untuk tautan CDN yang mengikat IP atau butuh header tertentu.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Hanya CDN media resmi yang boleh diteruskan (cegah server dipakai sebagai proxy terbuka).
const ALLOW = [
  'googlevideo.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokcdn-eu.com',
  'tiktokv.us',
  'muscdn.app',
  'muscdn.com',
  'cdninstagram.com',
  'fbcdn.net',
  'snapcdn.app',
  'snapcdn.net',
  'pinimg.com',
  'douyinpic.com',
  'byteimg.com',
  'byteicdn.com',
  'ytimg.com',
];

function hostOk(h) {
  return ALLOW.some((s) => h === s || h.endsWith('.' + s));
}

function safeName(raw, target) {
  const base = String(raw || '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (/^[A-Za-z0-9][A-Za-z0-9._-]*\.[a-z0-9]{2,5}$/.test(base)) return base;
  const ext = (target.pathname.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'bin';
  return 'alltool-media.' + ext.toLowerCase();
}

function fail(status, code, message) {
  return new Response(JSON.stringify({ ok: false, error: code, message }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function onRequestGet(context) {
  const u = new URL(context.request.url);
  const raw = u.searchParams.get('u') || '';
  let target;
  try {
    target = new URL(raw);
  } catch {
    return fail(400, 'BAD_URL', 'Tautan unduhan tidak valid.');
  }
  const host = target.hostname.toLowerCase();
  if (target.protocol !== 'https:' || target.port || target.username || target.password || !hostOk(host)) {
    return fail(400, 'BAD_HOST', 'Tautan unduhan ini tidak diizinkan.');
  }

  const name = safeName(u.searchParams.get('n'), target);
  const range = context.request.headers.get('range');
  const headers = { 'User-Agent': UA, Accept: '*/*', Range: range || 'bytes=0-' };
  if (/tiktokcdn|muscdn|tiktokv/.test(host)) headers.Referer = 'https://www.tiktok.com/';
  if (/cdninstagram|fbcdn/.test(host)) headers.Referer = 'https://www.instagram.com/';

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  let res;
  try {
    res = await fetch(target.toString(), { method: 'GET', headers, redirect: 'follow', signal: ctl.signal });
  } catch {
    ctl.abort();
    return fail(504, 'UPSTREAM_TIMEOUT', 'CDN tidak menjawab. Coba lagi.');
  }
  // Jangan batalkan streaming setelah header datang: timer hanya untuk fase koneksi.
  clearTimeout(timer);

  if (!res.ok || !res.body) {
    try {
      if (res.body) await res.body.cancel();
    } catch {
      /* abaikan */
    }
    return fail(502, 'UPSTREAM', 'CDN menolak unduhan (HTTP ' + res.status + '). Coba lagi atau buka tautan sumber.');
  }

  const h = new Headers();
  h.set('Content-Type', res.headers.get('content-type') || 'application/octet-stream');
  const len = res.headers.get('content-length');
  if (len) h.set('Content-Length', len);
  const cr = res.headers.get('content-range');
  if (cr) h.set('Content-Range', cr);
  h.set('Accept-Ranges', 'bytes');
  // Selalu attachment (termasuk balasan 206) supaya nama berkas dari ?n= dipakai browser.
  h.set('Content-Disposition', 'attachment; filename="' + name + '"');
  h.set('Cache-Control', 'private, no-store');
  h.set('X-Content-Type-Options', 'nosniff');
  return new Response(res.body, { status: res.status, headers: h });
}
