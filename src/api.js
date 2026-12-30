// Klien AM Finder: coba Pages Function dulu, lalu jatuh ke TikWM langsung
// dari perangkat bila server sedang kena kuota IP Cloudflare.
import {
  TIKWM, KNOWN_IDS, TAG_GROUPS, parseFindInput, hasAnyPreset, isAlightShare,
  buildFindResult, buildTemplateResult, pickReplyTargets, toItem, matchSongs, tokensOf,
} from './lib/amfind.js';

const INVALID_MSG = 'Tautan atau ID tidak dikenali. Tempel tautan video TikTok, misalnya https://vt.tiktok.com/..., atau ID video 19 digit.';

const SERVER_TIMEOUT = 34000;
const GAP = 1150; // TikWM gratis: 1 permintaan per detik, per perangkat.

export function appError(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

export function fmtCount(n) {
  const v = Number(n) || 0;
  try {
    return new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  } catch {
    return String(v);
  }
}

export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

/* ------------------------------- kecil-kecil ------------------------------ */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function forceClient() {
  try {
    return localStorage.getItem('alltool.debug.forceClient') === '1';
  } catch {
    return false;
  }
}

const memCache = new Map();
function cacheGet(key) {
  const hit = memCache.get(key);
  if (!hit) return null;
  if (hit.exp < Date.now()) {
    memCache.delete(key);
    return null;
  }
  return hit.value;
}
function cacheSet(key, value, ttlMs) {
  memCache.set(key, { value, exp: Date.now() + ttlMs });
}

function lsGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.exp < Date.now()) return null;
    return d.value;
  } catch {
    return null;
  }
}
function lsSet(key, value, ttlMs) {
  try {
    localStorage.setItem(key, JSON.stringify({ exp: Date.now() + ttlMs, value }));
  } catch {
    /* penyimpanan penuh atau diblokir: abaikan */
  }
}

function abortError() {
  return appError('ABORTED', 'Dibatalkan.');
}

/* ------------------------------ server call ------------------------------- */

export async function serverCall(action, params = {}, { signal } = {}) {
  const qs = new URLSearchParams({ action });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), SERVER_TIMEOUT);
  const relay = () => ctl.abort();
  if (signal) {
    if (signal.aborted) ctl.abort();
    else signal.addEventListener('abort', relay);
  }
  try {
    const res = await fetch('/api/amfind?' + qs.toString(), { signal: ctl.signal, headers: { Accept: 'application/json' } });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || !data || data.ok === false) {
      const err = appError((data && data.error) || 'HTTP_' + res.status, (data && data.message) || 'Server tidak menjawab dengan benar. Coba lagi.');
      err.status = res.status;
      err.fallback = (data && data.fallback) || null;
      throw err;
    }
    return data;
  } catch (e) {
    if (e && e.name === 'AbortError') {
      if (signal && signal.aborted) throw abortError();
      throw appError('TIMEOUT', 'Waktu tunggu habis. Coba lagi.');
    }
    if (e instanceof TypeError) throw appError('NETWORK', 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.');
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', relay);
  }
}

// Boleh lanjut ke jalur perangkat? Hanya untuk kegagalan yang memang bisa dicoba ulang di klien.
function canFallback(e) {
  if (!e) return false;
  if (e.fallback === 'client') return true;
  return e.code === 'UPSTREAM_BLOCKED' || e.code === 'UPSTREAM_EMPTY' || e.code === 'UPSTREAM_BUSY' || e.code === 'UPSTREAM_RATE_LIMITED' || e.code === 'CLIENT_FALLBACK';
}

/* --------------------------- TikWM dari browser --------------------------- */

function makeDirect(signal) {
  let last = 0;
  const slot = async () => {
    const w = last + GAP - Date.now();
    if (w > 0) await sleep(w);
    last = Date.now();
  };
  const direct = async (path, params) => {
    const u = new URL(TIKWM + (path || ''));
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
    }
    await slot();
    if (signal && signal.aborted) throw abortError();
    let res;
    try {
      res = await fetch(u.toString(), { signal, headers: { Accept: 'application/json' } });
    } catch (err) {
      if (err && err.name === 'AbortError') throw abortError();
      throw appError('NETWORK', 'Tidak bisa menghubungi sumber dari perangkat ini. Periksa koneksi lalu coba lagi.');
    }
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!json) {
      if (res.status === 429) throw appError('UPSTREAM_BUSY', 'Sumber sedang membatasi permintaan. Tunggu sebentar lalu coba lagi.');
      throw appError('UPSTREAM_BLOCKED', 'Sumber menolak permintaan dari perangkat ini (HTTP ' + res.status + '). Coba lagi sebentar.');
    }
    if (json.code !== 0) {
      const m = String(json.msg || '');
      if (/limit|too many|rate/i.test(m)) throw appError('UPSTREAM_BUSY', 'Kuota sumber untuk koneksi ini sedang penuh. Coba lagi beberapa saat atau ganti jaringan.');
      if (/not found|private|removed|no video|parse|invalid|failed/i.test(m)) throw appError('VIDEO_NOT_FOUND', 'Video tidak ditemukan, privat, atau tautannya tidak bisa dibaca.');
      throw appError('UPSTREAM_MESSAGE', 'Sumber menolak permintaan: ' + (m || 'tanpa alasan'));
    }
    return json.data;
  };
  return direct;
}

export async function clientFind(rawInput, { signal, onStep } = {}) {
  const inp = parseFindInput(rawInput);
  if (!inp) throw appError('INVALID_URL', INVALID_MSG);
  const step = (s) => {
    if (onStep) onStep(s);
  };
  const direct = makeDirect(signal);
  const t0 = Date.now();

  step('video');
  const v = await direct('', { url: inp.url || inp.id, hd: 0 });
  if (!v || typeof v !== 'object') throw appError('VIDEO_NOT_FOUND', 'Video tidak ditemukan.');
  const id = String(v.id || v.video_id || '');
  const au = v.author || {};
  const authorId = String(au.unique_id || '');
  if (!id) throw appError('VIDEO_NOT_FOUND', 'Video tidak ditemukan.');
  const videoUrl = 'https://www.tiktok.com/@' + (authorId || 'user') + '/video/' + id;

  step('comments');
  let comments = null;
  let commentsTotal = 0;
  try {
    const list = [];
    const seen = new Set();
    let cursor = 0;
    for (let page = 0; page < 3; page++) {
      const c = await direct('comment/list', { url: videoUrl, count: 50, cursor });
      const items = Array.isArray(c.comments) ? c.comments : [];
      if (!items.length) break;
      let added = 0;
      for (const x of items) {
        const key = String(x.id || x.cid || '');
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        list.push(x);
        added += 1;
      }
      commentsTotal = Number(c.total) || commentsTotal || list.length;
      if (!added || list.length >= commentsTotal || c.hasMore === false) break;
      const cur = Number(c.cursor);
      cursor = Number.isFinite(cur) && cur > cursor ? cur : cursor + items.length;
      if (Date.now() - t0 > 14000) break;
    }
    comments = list;
  } catch (e) {
    if (e.code === 'ABORTED') throw e;
    comments = null;
  }

  step('replies');
  const targets = comments ? pickReplyTargets(comments, authorId) : [];
  let replies = [];
  let repliesOk = 0;
  for (const x of targets) {
    try {
      const r = await direct('comment/reply', { video_id: id, comment_id: x.c.id, count: 50, cursor: 0 });
      replies = replies.concat(Array.isArray(r.comments) ? r.comments : []);
      repliesOk += 1;
    } catch (e) {
      if (e.code === 'ABORTED') throw e;
      /* satu thread gagal: lanjut thread lain */
    }
  }

  // Bio hanya diperiksa kalau deskripsi, komentar, dan balasan belum memuat preset.
  const scan = { commentsTotal, replyThreads: targets.length, replyThreadsOk: repliesOk, bioChecked: false };
  let bio = '';
  const soFar = buildFindResult({ v, comments, replies, bio: '', ms: 0, scan });
  if (authorId && !hasAnyPreset(soFar) && Date.now() - t0 < 20000) {
    step('bio');
    scan.bioChecked = true;
    try {
      const u = await direct('user/info', { unique_id: authorId });
      bio = String((u && u.signature) || '');
    } catch (e) {
      if (e.code === 'ABORTED') throw e;
      bio = '';
    }
  }

  step('done');
  return buildFindResult({ v, comments, replies, bio, ms: Date.now() - t0, scan });
}

export async function clientTemplate(cat, { signal } = {}) {
  const direct = makeDirect(signal);
  const tags = TAG_GROUPS[cat];
  if (!tags) throw appError('BAD_CATEGORY', 'Kategori tidak dikenal.');
  const raw = [];
  for (const tag of tags) {
    try {
      let id = KNOWN_IDS[tag];
      if (!id) {
        const info = await direct('challenge/info', { challenge_name: tag });
        id = String((info && info.id) || '');
      }
      if (!id) continue;
      const d = await direct('challenge/posts', { challenge_id: id, count: 30, cursor: 0 });
      for (const v of d.videos || []) raw.push(v);
    } catch (e) {
      if (e.code === 'ABORTED') throw e;
      /* satu tag gagal: lanjut tag lain */
    }
  }
  if (!raw.length) throw appError('UPSTREAM_EMPTY', 'Sumber sedang tidak mengirim video untuk kategori ini. Coba lagi sebentar.');
  const out = buildTemplateResult(cat, raw);
  return { ok: true, cat, tags, items: out.items, songs: out.songs, via: 'client' };
}

export async function clientSong(q, pool, { signal } = {}) {
  const query = String(q || '').trim().slice(0, 60);
  if (query.length < 2 || !tokensOf(query).length) throw appError('BAD_QUERY', 'Ketik minimal 2 huruf judul lagu.');
  const direct = makeDirect(signal);
  let directItems = [];
  try {
    const d = await direct('feed/search', { keywords: query, count: 12, cursor: 0 });
    const vids = (d && (d.videos || d.data)) || [];
    directItems = (Array.isArray(vids) ? vids : []).map(toItem).filter((x) => x.id);
  } catch (e) {
    if (e.code === 'ABORTED') throw e;
    directItems = [];
  }
  const matched = matchSongs(pool || [], query);
  const seen = new Set();
  const items = [];
  for (const it of [...directItems, ...matched]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    items.push(it);
  }
  return { ok: true, q: query, directOk: directItems.length > 0, indexCount: (pool || []).length, items: items.slice(0, 24), via: 'client' };
}

/* ------------------------------ API publik UI ----------------------------- */

// Lengkapi preset Alight Motion dengan judul, sampul, dan ukuran dari halaman share-nya.
async function withPresetMeta(d, signal) {
  const list = (d && d.presets) || [];
  const targets = list.filter((p) => p.kind === 'alight' && isAlightShare(p.url) && !(p.meta && p.meta.title)).slice(0, 3);
  if (!targets.length) return d;
  const metas = await Promise.all(
    targets.map(async (p) => {
      try {
        const m = await serverCall('presetmeta', { url: p.url }, { signal });
        if (!m || !m.ok) return null;
        return { url: p.url, title: m.title || '', image: m.image || '', size: m.size || '', description: m.description || '' };
      } catch (e) {
        if (e && e.code === 'ABORTED') return null;
        return null;
      }
    })
  );
  const byUrl = new Map(metas.filter(Boolean).map((m) => [m.url, m]));
  if (!byUrl.size) return d;
  return { ...d, presets: list.map((p) => (byUrl.has(p.url) ? { ...p, meta: byUrl.get(p.url) } : p)) };
}

export async function findPresets(rawInput, { signal, onStep } = {}) {
  const inp = parseFindInput(rawInput);
  if (!inp) throw appError('INVALID_URL', INVALID_MSG);
  // v2: hasil lama (sebelum relay) tidak punya field origin, jadi jangan dipakai lagi.
  const lsKey = 'alltool.find.v2.' + (inp.id || inp.url);
  if (!forceClient()) {
    const hit = lsGet(lsKey);
    if (hit) return { ...hit, via: 'cache' };
    try {
      if (onStep) onStep('video');
      const d = await serverCall('find', inp.id ? { id: inp.id } : { url: inp.url }, { signal });
      const full = await withPresetMeta(d, signal);
      lsSet(lsKey, full, 6 * 3600 * 1000);
      return { ...full, via: 'server' };
    } catch (e) {
      if (!canFallback(e)) throw e;
    }
  }
  const d = await clientFind(rawInput, { signal, onStep });
  const full = await withPresetMeta(d, signal);
  lsSet(lsKey, full, 6 * 3600 * 1000);
  return { ...full, via: 'client' };
}

export async function loadTemplate(cat, { signal } = {}) {
  const key = 'tpl:' + cat;
  const hit = cacheGet(key);
  if (hit && !forceClient()) return hit;
  if (!forceClient()) {
    try {
      const d = await serverCall('template', { cat }, { signal });
      const out = { ...d, via: 'server' };
      cacheSet(key, out, 20 * 60 * 1000);
      return out;
    } catch (e) {
      if (!canFallback(e)) throw e;
    }
  }
  const d = await clientTemplate(cat, { signal });
  cacheSet(key, d, 20 * 60 * 1000);
  return d;
}

// Gabungkan hasil server dengan indeks template yang sudah dimuat di perangkat.
// Indeks server dan indeks lokal isinya bisa berbeda, jadi keduanya dipakai.
function mergePool(d, pool, q) {
  const extra = matchSongs(pool || [], q);
  if (!extra.length) return d;
  const seen = new Set();
  const items = [];
  for (const it of [...(d.items || []), ...extra]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    items.push(it);
  }
  return { ...d, items: items.slice(0, 24) };
}

export async function searchSongs(q, pool, { signal } = {}) {
  if (!forceClient()) {
    try {
      const d = await serverCall('song', { q }, { signal });
      return { ...mergePool(d, pool, q), via: 'server' };
    } catch (e) {
      if (!canFallback(e)) throw e;
    }
  }
  return clientSong(q, pool, { signal });
}

/* ------------------------------- Downloader ------------------------------- */

// Ambil info + daftar format unduhan dari /api/downloader (Pages Function).
export async function downloadMeta(raw, { signal } = {}) {
  const text = String(raw || '').trim();
  if (!text) throw appError('INVALID_URL', 'Tempel tautan video atau foto dulu.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  const relay = () => ctl.abort();
  if (signal) {
    if (signal.aborted) ctl.abort();
    else signal.addEventListener('abort', relay);
  }
  try {
    const res = await fetch('/api/downloader?url=' + encodeURIComponent(text), { signal: ctl.signal, headers: { Accept: 'application/json' } });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || !data || data.ok === false) {
      const err = appError((data && data.error) || 'HTTP_' + res.status, (data && data.message) || 'Server tidak menjawab dengan benar. Coba lagi.');
      err.status = res.status;
      throw err;
    }
    return data;
  } catch (e) {
    if (e && e.name === 'AbortError') {
      if (signal && signal.aborted) throw abortError();
      throw appError('TIMEOUT', 'Waktu tunggu habis. Coba lagi.');
    }
    if (e instanceof TypeError) throw appError('NETWORK', 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.');
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', relay);
  }
}
