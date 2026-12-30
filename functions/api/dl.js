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

// URL googlevideo terikat ke IP keluar Worker yang memintanya, jadi URL dari /api/downloader
// bisa ditolak (403) kalau /api/dl dilayani Worker dengan IP berbeda. Untuk YouTube, URL
// segar diminta ulang dari Worker ini juga, baru dialirkan. URL lama hanya jadi cadangan.
const CLIPTO = 'https://www.clipto.com/api/youtube';
async function ytResolve(id, itag) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(CLIPTO, {
      method: 'POST',
      signal: ctl.signal,
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://www.clipto.com',
        Referer: 'https://www.clipto.com/',
        'User-Agent': UA,
      },
      body: JSON.stringify({ url: 'https://www.youtube.com/watch?v=' + id }),
    });
    if (!r.ok) return '';
    let j = null;
    try {
      j = await r.json();
    } catch {
      return '';
    }
    const list = j && Array.isArray(j.medias) ? j.medias : [];
    const hit = list.find((m) => m && String(m.itag) === String(itag) && /^https:\/\//.test(String(m.url || '')));
    if (!hit) return '';
    const host = new URL(hit.url).hostname.toLowerCase();
    return /(^|\.)googlevideo\.com$/.test(host) ? hit.url : '';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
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

  // Timer hanya untuk fase koneksi; streaming tidak dibatalkan setelah header datang.
  const run = async (href) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const out = await fetch(href, { method: 'GET', headers, redirect: 'follow', signal: ctl.signal });
      clearTimeout(timer);
      return out;
    } catch {
      ctl.abort();
      return null;
    }
  };

  const ytId = (u.searchParams.get('yt') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20);
  const ytIt = (u.searchParams.get('it') || '').replace(/\D/g, '').slice(0, 4);
  const isGoogle = /(^|\.)googlevideo\.com$/.test(host);
  let res = null;
  if (isGoogle && ytId && ytIt) {
    const fresh = await ytResolve(ytId, ytIt);
    if (fresh) res = await run(fresh);
  }
  if (!res || !res.ok) {
    // Belum dicoba dengan URL asli, atau URL segar ikut ditolak: coba URL dari parameter u.
    if (res && res.body) {
      try {
        await res.body.cancel();
      } catch {
        /* abaikan */
      }
    }
    res = await run(target.toString());
  }
  if (!res) return fail(504, 'UPSTREAM_TIMEOUT', 'CDN tidak menjawab. Coba lagi.');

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
