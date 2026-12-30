// /api/downloader - Pages Function (Cloudflare Pages / Workers runtime).
// Mengambil info + tautan unduhan media publik dari tautan yang ditempel.
// Provider tanpa API key (diuji 30 Des 2026):
//   TikTok    -> siputzx /api/d/tiktok   (cadangan: TikWM)
//   YouTube   -> clipto.com /api/youtube
//   Instagram -> siputzx /api/d/socialdl
//   Pinterest -> meta halaman pin (foto) + cadangan 9xbuddy
//   Douyin    -> siputzx /api/d/douyin
//   Facebook  -> siputzx /api/d/facebook
// File media TIDAK disimpan di server ini: unduhan diteruskan ke CDN aslinya
// (langsung atau lewat /api/dl yang hanya meneruskan stream).

import { parseLink, platformLabel, SHORT_HOST } from '../../src/lib/downloader.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SIP = 'https://api.siputzx.my.id';
const CLIPTO = 'https://www.clipto.com/api/youtube';
const TIKWM = 'https://www.tikwm.com/api/';
const TTL = 300;

class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

const bad = (m) => new ApiError(400, 'BAD_LINK', m);
const nf = (m) => new ApiError(404, 'NOT_FOUND', m);
const tmp = (m) => new ApiError(502, 'UPSTREAM', m || 'Sumber sedang bermasalah. Coba lagi sebentar.');

const enc = encodeURIComponent;
const str = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const objUrl = (v) => (typeof v === 'string' ? v : v && typeof v.url === 'string' ? v.url : '');
const okHttp = (v) => /^https?:\/\//i.test(String(v || ''));

function mkf(id, kind, ext, label, url, note = null, size = 0) {
  return { id, kind, ext, label, note: note || null, size: num(size), url };
}

async function upstreamJson(url, { timeout = 15000, method = 'GET', headers, body } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method,
      body,
      signal: ctl.signal,
      headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', ...(headers || {}) },
    });
    const text = await res.text();
    if (!res.ok) throw tmp('Sumber menolak permintaan (HTTP ' + res.status + '). Coba lagi sebentar.');
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw tmp('Balasan sumber tidak bisa dibaca.');
    }
    return json;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw tmp('Sumber tidak menjawab tepat waktu. Coba lagi.');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeout = 12000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' } });
    if (!res.ok) throw tmp('Sumber menolak permintaan (HTTP ' + res.status + ').');
    return await res.text();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw tmp('Halaman sumber tidak bisa dibuka.');
  } finally {
    clearTimeout(timer);
  }
}

// Cek cepat apakah sebuah URL gambar benar-benar bisa diunduh (Range 1 byte, batas 2,5 detik).
async function reachable(url, ms = 2500) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': UA, Range: 'bytes=0-0' } });
    try {
      if (res.body) await res.body.cancel();
    } catch {
      /* abaikan */
    }
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------ tautan pendek ----------------------------- */

async function followShort(href) {
  let cur = href;
  for (let i = 0; i < 5; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 7000);
    let res = null;
    try {
      res = await fetch(cur, { method: 'GET', redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' } });
    } catch {
      return cur;
    } finally {
      clearTimeout(timer);
    }
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    try {
      if (res.body) await res.body.cancel();
    } catch {
      /* abaikan */
    }
    if (!loc) return cur;
    try {
      cur = new URL(loc, cur).toString();
    } catch {
      return cur;
    }
  }
  return cur;
}

/* --------------------------------- TikTok -------------------------------- */

async function tiktokSip(url) {
  const j = await upstreamJson(`${SIP}/api/d/tiktok?url=${enc(url)}`, { timeout: 18000 });
  const d = j && j.data;
  if (!d || d.success === false) throw nf('Video TikTok tidak ditemukan atau sudah dihapus.');
  const v = d.video || {};
  const formats = [];
  if (okHttp(objUrl(v.hd))) formats.push(mkf('hd', 'video', 'mp4', 'MP4 HD', objUrl(v.hd), 'Kualitas terbaik'));
  if (okHttp(objUrl(v.sd))) formats.push(mkf('sd', 'video', 'mp4', 'MP4 SD', objUrl(v.sd), 'Ukuran lebih kecil'));
  if (d.music && okHttp(objUrl(d.music))) formats.push(mkf('mp3', 'audio', 'mp3', 'MP3 Audio', objUrl(d.music), str(d.music.title) || 'Suara asli'));
  const imgs = Array.isArray(d.images) ? d.images : [];
  imgs.forEach((it, i) => {
    const u = objUrl(it);
    if (okHttp(u)) formats.push(mkf('img' + (i + 1), 'image', 'jpg', 'Foto ' + (i + 1), u));
  });
  if (!formats.length) throw nf('Tautan ini tidak berisi video atau foto yang bisa diunduh.');
  return {
    source: 'siputzx',
    title: str(d.description) || str(d.title) || 'Video TikTok',
    author: str(d.author) || str(d.displayName) || null,
    thumbnail: okHttp(d.cover) ? d.cover : null,
    duration: num(d.duration) || null,
    formats,
  };
}

async function tiktokTikwm(url) {
  const j = await upstreamJson(`${TIKWM}?url=${enc(url)}&hd=1`, { timeout: 11000, headers: { Referer: 'https://www.tikwm.com/' } });
  if (!j || j.code !== 0 || !j.data) throw tmp(str(j && j.msg) || 'Sumber cadangan TikTok gagal.');
  const d = j.data;
  const formats = [];
  if (okHttp(d.hdplay)) formats.push(mkf('hd', 'video', 'mp4', 'MP4 HD', d.hdplay, 'Tanpa watermark', d.hd_size));
  if (okHttp(d.play)) formats.push(mkf('sd', 'video', 'mp4', 'MP4 SD', d.play, 'Tanpa watermark', d.size));
  if (okHttp(d.wmplay)) formats.push(mkf('wm', 'video', 'mp4', 'MP4 Watermark', d.wmplay, null, d.wm_size));
  if (okHttp(d.music)) formats.push(mkf('mp3', 'audio', 'mp3', 'MP3 Audio', d.music, str(d.music_info && d.music_info.title) || 'Suara asli'));
  (Array.isArray(d.images) ? d.images : []).forEach((u, i) => {
    if (okHttp(u)) formats.push(mkf('img' + (i + 1), 'image', 'jpg', 'Foto ' + (i + 1), u));
  });
  if (!formats.length) throw nf('Tautan ini tidak berisi video atau foto yang bisa diunduh.');
  return {
    source: 'tikwm',
    title: str(d.title) || 'Video TikTok',
    author: str(d.author && d.author.unique_id) || null,
    thumbnail: okHttp(d.cover) ? d.cover : null,
    duration: num(d.duration) || null,
    formats,
  };
}

/* --------------------------------- YouTube -------------------------------- */

function ytId(href) {
  let u;
  try {
    u = new URL(href);
  } catch {
    return '';
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') return (u.pathname.split('/')[1] || '').slice(0, 20);
  const v = u.searchParams.get('v');
  if (v) return v.slice(0, 20);
  const m = u.pathname.match(/^\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{6,20})/);
  return m ? m[1] : '';
}

async function youtube(href) {
  const id = ytId(href);
  if (!id) throw bad('Tautan YouTube tidak berisi ID video.');
  const j = await upstreamJson(CLIPTO, {
    method: 'POST',
    timeout: 20000,
    headers: { 'Content-Type': 'application/json', Origin: 'https://www.clipto.com', Referer: 'https://www.clipto.com/' },
    body: JSON.stringify({ url: 'https://www.youtube.com/watch?v=' + id }),
  });
  const medias = j && Array.isArray(j.medias) ? j.medias : [];
  if (!j || j.success === false || !medias.length) {
    // "No medias found" juga muncul saat YouTube membatasi server sumber, jadi ditandai gangguan sementara agar dicoba ulang.
    throw tmp('YouTube tidak mengirim format untuk video ini. Biasanya karena video privat, dibatasi usia, atau hak siarnya memblokir server.');
  }
  const mime = (m) => String(m.mimeType || '');
  const isAv = (m) => m.type === 'video' && /^video\/mp4/.test(mime(m)) && /audio\/|mp4a\.|opus/.test(mime(m));
  const formats = [];

  medias.filter((m) => isAv(m) && /^video\/mp4/.test(mime(m))).sort((a, b) => num(b.height) - num(a.height)).slice(0, 2).forEach((m) => {
    formats.push(mkf('v' + m.itag, 'video', 'mp4', 'MP4 ' + (m.qualityLabel || m.quality || '360p'), m.url, 'Ada suara', m.contentLength));
  });

  const onlyMap = new Map();
  medias.filter((m) => m.type === 'video' && /^video\/mp4/.test(mime(m)) && !/audio\/|mp4a\.|opus/.test(mime(m))).sort((a, b) => num(b.bitrate) - num(a.bitrate)).forEach((m) => {
    const q = m.qualityLabel || m.quality;
    if (q && !onlyMap.has(q)) onlyMap.set(q, m);
  });
  let picked = ['1080p', '720p', '480p'].map((q) => onlyMap.get(q)).filter(Boolean);
  if (!picked.length) picked = [...onlyMap.values()].slice(0, 2);
  picked.forEach((m) => {
    formats.push(mkf('v' + m.itag, 'video', 'mp4', 'MP4 ' + (m.qualityLabel || m.quality), m.url, 'Tanpa suara', m.contentLength));
  });

  // Sebagian video mengirim dua entri audio dengan itag sama (beda xtags): cukup satu.
  const audioSeen = new Set();
  medias.filter((m) => m.type === 'audio' && /^audio\/mp4/.test(mime(m))).sort((a, b) => num(b.bitrate) - num(a.bitrate)).forEach((m) => {
    if (audioSeen.has(String(m.itag))) return;
    audioSeen.add(String(m.itag));
    if (audioSeen.size > 2) return;
    formats.push(mkf('a' + m.itag, 'audio', 'm4a', 'M4A ' + Math.max(1, Math.round(num(m.bitrate) / 1000)) + ' kbps', m.url, 'Audio saja', m.contentLength));
  });

  if (!formats.length) throw nf('Tidak ada format yang bisa diunduh untuk video ini.');
  return {
    source: 'clipto',
    title: str(j.title) || 'Video YouTube',
    author: str(j.author) || null,
    thumbnail: okHttp(j.thumbnail) ? j.thumbnail : 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
    duration: num(j.duration) || null,
    formats,
  };
}

/* -------------------------------- Instagram ------------------------------- */

async function instagram(url) {
  const j = await upstreamJson(`${SIP}/api/d/socialdl?url=${enc(url)}`, { timeout: 18000 });
  const d = j && j.data;
  if (!d) throw nf('Postingan Instagram tidak bisa dibaca. Pastikan postingannya publik.');
  const formats = [];
  const vids = Array.isArray(d.videos) ? d.videos : [];
  vids.forEach((it, i) => {
    const u = objUrl(it);
    if (!okHttp(u)) return;
    const q = str(it && it.quality);
    const label = vids.length > 1 ? 'MP4 Video ' + (i + 1) : q && q !== 'None' ? 'MP4 ' + q : 'MP4';
    formats.push(mkf('v' + (i + 1), 'video', 'mp4', label, u, vids.length > 1 ? q || null : null));
  });
  const imgs = Array.isArray(d.images) ? d.images : [];
  imgs.forEach((it, i) => {
    const u = objUrl(it);
    if (okHttp(u)) formats.push(mkf('img' + (i + 1), 'image', 'jpg', imgs.length > 1 ? 'Foto ' + (i + 1) : 'Foto', u));
  });
  if (!formats.length) {
    throw nf('Postingan ini tidak berisi video atau foto yang bisa diunduh. Postingan carousel dan akun privat belum didukung.');
  }
  const a = d.author || {};
  const type = String(d.type || '').toLowerCase();
  return {
    source: 'siputzx',
    title: str(d.title) || (type.includes('reel') ? 'Reels Instagram' : 'Postingan Instagram'),
    author: str(a.nickname) || str(a.username) || null,
    handle: str(a.username) || null,
    thumbnail: okHttp(d.thumbnail) ? d.thumbnail : (okHttp(a.avatar) ? a.avatar : null),
    duration: num(d.duration) || null,
    formats,
  };
}

/* -------------------------------- Pinterest ------------------------------- */

function pinId(href) {
  const m = String(href || '').match(/\/pin\/(?:[a-z0-9-]+--)?(\d{6,})\/?/i);
  return m ? m[1] : '';
}

function decodeEnt(s) {
  return String(s || '')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function pinterestPage(href) {
  const id = pinId(href);
  if (!id) throw bad('Tautan Pinterest harus berupa tautan pin, misalnya https://www.pinterest.com/pin/123.../');
  const html = await fetchText('https://www.pinterest.com/pin/' + id + '/');
  const meta = (prop) => {
    const re1 = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]+content=["\']([^"\']+)["\']', 'i');
    const re2 = new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']' + prop + '["\']', 'i');
    const m = html.match(re1) || html.match(re2);
    return m ? decodeEnt(m[1]) : '';
  };
  const og = (p) => {
    const re1 = new RegExp('<meta[^>]+property=["\']' + p + '["\'][^>]+content=["\']([^"\']+)["\']', 'i');
    const m = html.match(re1);
    return m ? decodeEnt(m[1]) : '';
  };
  const formats = [];
  const video = og('og:video:secure_url') || og('og:video');
  if (okHttp(video)) formats.push(mkf('vid', 'video', 'mp4', 'MP4', video));
  const image = meta('og:image');
  if (okHttp(image)) {
    // Versi /originals/ tidak selalu ada (Pinterest membalas 403). Cek dulu, lalu coba 1200x
    // sebagai ukuran besar pengganti sebelum menyerah ke og:image (biasanya 736px).
    const orig = image.replace(/\/\d+x\d*\//, '/originals/');
    if (orig !== image) {
      const big = image.replace(/\/\d+x\d*\//, '/1200x/');
      if (await reachable(orig)) formats.push(mkf('orig', 'image', 'jpg', 'JPG Resolusi Asli', orig));
      else if (big !== image && (await reachable(big))) formats.push(mkf('1200', 'image', 'jpg', 'JPG 1200px', big));
    }
    formats.push(mkf('736', 'image', 'jpg', 'JPG 736px', image));
  }
  if (!formats.length) {
    throw nf('Pin ini tidak berisi foto yang bisa diunduh. Pin video Pinterest belum didukung.');
  }
  const title = meta('og:title') || 'Pin Pinterest';
  return {
    source: 'pinterest',
    title: str(title).slice(0, 140),
    author: null,
    thumbnail: okHttp(image) ? image : null,
    duration: null,
    formats,
  };
}

async function pinterest9x(href) {
  const j = await upstreamJson(`${SIP}/api/d/9xbuddy?url=${enc(href)}`, { timeout: 18000 });
  const d = j && j.data;
  const list = d && Array.isArray(d.formats) ? d.formats : [];
  const imgs = list.filter((f) => /^https:\/\/i\.pinimg\.com\//.test(String(f.url || '')));
  if (!imgs.length) throw nf('Pin ini tidak berisi foto yang bisa diunduh. Pin video Pinterest belum didukung.');
  const seen = new Set();
  const formats = [];
  // Buang tautan /originals/ yang ternyata ditolak Pinterest (403) agar tidak ada tombol mati.
  const alive = [];
  for (const f of imgs) {
    if (/\/originals\//.test(String(f.url)) && !(await reachable(f.url))) continue;
    alive.push(f);
  }
  alive.sort((a, b) => (String(b.quality) === 'orig' ? 1 : 0) - (String(a.quality) === 'orig' ? 1 : 0)).forEach((f) => {
    const q = str(f.quality) || 'foto';
    if (seen.has(q)) return;
    seen.add(q);
    const label = q === 'orig' ? 'JPG Resolusi Asli' : 'JPG ' + q;
    formats.push(mkf('p' + formats.length, 'image', str(f.ext) || 'jpg', label, f.url));
  });
  if (!formats.length) throw nf('Pin ini tidak berisi foto yang bisa diunduh. Pin video Pinterest belum didukung.');
  return {
    source: '9xbuddy',
    title: str(d.title) || 'Pin Pinterest',
    author: null,
    thumbnail: okHttp(d.thumb) ? d.thumb : formats[0].url,
    duration: null,
    formats: formats.slice(0, 4),
  };
}

/* ---------------------------- Douyin & Facebook --------------------------- */

// Nama berkas asli tersembunyi di dalam token snapcdn (JWT tanpa tanda tangan terverifikasi).
// Dipakai hanya untuk label, bukan untuk keamanan.
function snapName(u) {
  try {
    const token = new URL(u).searchParams.get('token') || '';
    const part = token.split('.')[1];
    if (!part) return '';
    const pad = part + '='.repeat((4 - (part.length % 4)) % 4);
    const payload = JSON.parse(atob(pad.replace(/-/g, '+').replace(/_/g, '/')));
    return str(payload && payload.filename);
  } catch {
    return '';
  }
}

function dlFormats(d) {
  const list = Array.isArray(d.downloads) ? d.downloads : [];
  const names = list.map((it) => snapName(objUrl(it)));
  const hasHd = names.some((n) => /_hd\.|\(hd\)|_HD/i.test(n)) || list.some((it) => /hd|高清/i.test(str(it && it.quality)));
  const out = [];
  list.forEach((it, i) => {
    const u = objUrl(it);
    if (!okHttp(u)) return;
    const q = str(it && it.quality);
    const fn = names[i] || '';
    const audio = /\.mp3(\?|$)/i.test(fn) || /audio|mp3/i.test(q) || String(it && it.type).toLowerCase() === 'audio';
    if (audio) {
      // Snapcdn menamai berkasnya .mp3, padahal isinya AAC dalam wadah M4A (dicek ffprobe).
      out.push(mkf('a' + (i + 1), 'audio', 'm4a', 'M4A Audio', u, 'Suara asli'));
      return;
    }
    const res = ((q || fn).match(/\d{3,4}p/i) || [''])[0].toLowerCase();
    const isHd = /_hd\.|\(hd\)|\bhd\b/i.test(fn + ' ' + q);
    let label = 'MP4';
    let note = null;
    if (res) {
      label += ' ' + res;
      note = isHd ? 'Kualitas tinggi' : 'Kualitas hemat';
    } else if (isHd) {
      label += ' HD';
      note = 'Kualitas lebih tinggi';
    } else if (hasHd) {
      note = 'Kualitas standar';
    } else if (list.length > 1) {
      label += ' ' + (i + 1);
      note = 'Pilihan ' + (i + 1);
    }
    out.push(mkf('v' + (i + 1), 'video', 'mp4', label, u, note));
  });
  return out;
}

function authorOf(d) {
  const a = d && d.author;
  if (!a) return null;
  if (typeof a === 'string') return str(a) || null;
  return str(a.nickname || a.name || a.username) || null;
}

async function douyin(url) {
  const j = await upstreamJson(`${SIP}/api/d/douyin?url=${enc(url)}`, { timeout: 18000 });
  const d = j && j.data;
  if (!d) throw nf('Video Douyin tidak bisa dibaca. Mungkin sudah dihapus atau tautannya salah.');
  const formats = dlFormats(d);
  if (!formats.length) throw nf('Video Douyin tidak bisa dibaca. Mungkin sudah dihapus atau butuh login.');
  return {
    source: 'siputzx',
    title: str(d.title) || 'Video Douyin',
    author: authorOf(d),
    thumbnail: okHttp(d.thumbnail) ? d.thumbnail : null,
    duration: num(d.duration) || null,
    formats,
  };
}

async function facebook(url) {
  const j = await upstreamJson(`${SIP}/api/d/facebook?url=${enc(url)}`, { timeout: 18000 });
  const d = j && j.data;
  if (!d) throw nf('Video Facebook tidak bisa dibaca. Pastikan videonya publik.');
  const formats = dlFormats(d);
  if (!formats.length) throw nf('Video Facebook tidak bisa dibaca. Biasanya karena video privat atau butuh login.');
  return {
    source: 'siputzx',
    title: str(d.title) || str(d.description) || 'Video Facebook',
    author: authorOf(d),
    thumbnail: okHttp(d.thumbnail) && !/static\.xx\.fbcdn\.net/.test(d.thumbnail) ? d.thumbnail : null,
    duration: num(d.duration) || null,
    formats,
  };
}

/* -------------------------------- gabungan -------------------------------- */

const PROVIDERS = {
  tiktok: [tiktokSip, tiktokTikwm],
  youtube: [youtube],
  instagram: [instagram],
  pinterest: [pinterestPage, pinterest9x],
  douyin: [douyin],
  facebook: [facebook],
};

// Provider yang sesekali gagal karena gangguan singkat (bukan karena tautannya salah).
const RETRY = { youtube: 1, instagram: 1 };

async function runProviders(list, platform, href, ...rest) {
  let last = null;
  const tries = 1 + (RETRY[platform] || 0);
  for (const fn of list) {
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fn(href, ...rest);
        if (r && r.formats && r.formats.length) return r;
        last = nf('Media tidak bisa dibaca dari tautan ini.');
      } catch (e) {
        if (e && e.code === 'BAD_LINK') throw e;
        last = e;
        // Permintaan kedua hanya untuk gangguan sementara, bukan jawaban "tidak ada".
        if (e && e.code === 'UPSTREAM') {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
      }
      break;
    }
  }
  throw last || tmp('Media tidak bisa dibaca dari tautan ini.');
}

// Isi ukuran berkas yang belum diketahui dengan HEAD ke CDN (batas 2,5 detik, gagal = abaikan).
async function sizeOf(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 3000);
  try {
    const res = await fetch(url, { method: 'HEAD', signal: ctl.signal, headers: { 'User-Agent': UA } });
    const len = num(res.headers.get('content-length'));
    if (res.ok && len) return len;
    // Sebagian CDN tidak mengirim Content-Length di HEAD: tanya 1 byte untuk membaca total dari Content-Range.
    const r2 = await fetch(url, { method: 'GET', signal: ctl.signal, headers: { 'User-Agent': UA, Range: 'bytes=0-0' } });
    try {
      if (r2.body) await r2.body.cancel();
    } catch {
      /* abaikan */
    }
    const cr = r2.headers.get('content-range') || '';
    const m = cr.match(/\/(\d+)\s*$/);
    return m ? num(m[1]) : 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'media';
}

// /api/dl?u=...&n=... untuk semua format. CDN yang mengikat IP (YouTube, Douyin) wajib lewat ini.
function dlHref(url, name, extra) {
  let h = '/api/dl?u=' + enc(url) + '&n=' + enc(name);
  if (extra) for (const k of Object.keys(extra)) h += '&' + k + '=' + enc(extra[k]);
  return h;
}

async function handle(raw) {
  const text = String(raw || '').trim();
  if (!text) throw bad('Tempel tautan video atau foto dulu.');
  if (text.length > 1500) throw bad('Tautan terlalu panjang. Tempel satu tautan saja.');

  let link = parseLink(text);
  if (!link) {
    throw bad('Tautan tidak dikenali. Tempel tautan dari TikTok, YouTube, Instagram, Pinterest, Douyin, atau Facebook.');
  }
  if (!link.platform) {
    throw bad('Platform belum didukung. Saat ini: TikTok, YouTube, Instagram, Pinterest (foto), Douyin, dan Facebook.');
  }

  if (SHORT_HOST.test(link.host) || /^\/t\/[A-Za-z0-9]+/.test(new URL(link.href).pathname)) {
    const finalHref = await followShort(link.href);
    const next = parseLink(finalHref);
    if (next && next.platform === link.platform) link = next;
    else if (next && !next.platform) throw bad('Tautan pendek tidak mengarah ke halaman media yang dikenali.');
  }

  const list = PROVIDERS[link.platform];
  const info = await runProviders(list, link.platform, link.href, link);

  const mediaKey = slug(ytId(link.href) || pinId(link.href) || (link.href.match(/(\d{8,})/) || [])[1] || 'media');

  // YouTube: sertakan ID video + itag supaya /api/dl bisa meminta URL segar dari Worker-nya sendiri.
  const yt = link.platform === 'youtube' ? ytId(link.href) || mediaKey : '';

  const formats = info.formats.slice(0, 12);
  await Promise.all(formats.map(async (f) => {
    if (!f.size) f.size = await sizeOf(f.url);
  }));

  const out = formats.map((f) => {
    const cleanLabel = slug(f.label.replace(/MP4|M4A|MP3|JPG/i, '')) || f.id;
    const name = 'alltool-' + link.platform + '-' + mediaKey + '-' + cleanLabel + '.' + f.ext;
    return {
      id: f.id,
      kind: f.kind,
      ext: f.ext,
      label: f.label,
      note: f.note,
      size: f.size || null,
      url: f.url,
      dl: dlHref(f.url, name, yt ? { yt, it: String(f.id).replace(/^\D+/, '') } : null),
    };
  });

  return {
    ok: true,
    platform: link.platform,
    platformLabel: platformLabel(link.platform),
    source: info.source,
    url: link.href.split('#')[0],
    title: info.title || null,
    author: info.author || null,
    handle: info.handle || null,
    thumbnail: info.thumbnail || null,
    duration: info.duration || null,
    formats: out,
  };
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export async function onRequestGet(context) {
  const { request, waitUntil } = context;
  const u = new URL(request.url);
  const raw = (u.searchParams.get('url') || '').trim();

  if (!raw) {
    return json({ ok: false, error: 'BAD_LINK', message: 'Tempel tautan video atau foto dulu.' }, 400);
  }

  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const keyHref = u.origin + '/api/downloader?url=' + enc(raw);
  if (cache) {
    try {
      const hit = await cache.match(new Request(keyHref));
      if (hit) {
        const h = new Headers(hit.headers);
        h.set('X-AM-Cache', 'HIT');
        return new Response(hit.body, { status: hit.status, headers: h });
      }
    } catch {
      /* cache bukan hal wajib */
    }
  }

  try {
    const data = await handle(raw);
    const res = json(data, 200, { 'Cache-Control': 'public, max-age=' + TTL + ', s-maxage=' + TTL, 'X-AM-Cache': 'MISS' });
    if (cache) {
      try {
        const p = cache.put(new Request(keyHref), res.clone());
        if (waitUntil) waitUntil(p);
      } catch {
        /* abaikan */
      }
    }
    return res;
  } catch (e) {
    const err = e instanceof ApiError ? e : tmp('Terjadi kesalahan di server. Coba lagi.');
    const status = err.status >= 400 && err.status < 600 ? err.status : 502;
    return json({ ok: false, error: err.code || 'ERROR', message: err.message || 'Coba lagi.' }, status);
  }
}
