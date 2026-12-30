// /api/amfind - Pages Function (Cloudflare Pages / Workers runtime).
// Sumber data: API publik TikWM (https://www.tikwm.com/api/), tanpa API key.
// Bila IP egress Cloudflare sedang kena kuota TikWM (pesan "Free Api Limit"),
// server menjawab { ok:false, error:'CLIENT_FALLBACK', fallback:'client' } supaya
// browser bisa memanggil TikWM langsung dari perangkat pengguna.

import {
  KNOWN_IDS, TAG_GROUPS, INDEX_TAGS,
  buildFindResult, buildTemplateResult, pickReplyTargets, deriveSongs, toItem, matchSongs, scoreVideo, tokensOf,
  parseFindInput, hasAnyPreset, isAlightShare, safePresetImage,
} from '../../src/lib/amfind.js';

// Alamat dasar bisa ditimpa lewat globalThis khusus uji lokal (test/serve.mjs BLOCK=1).
const TIKWM_DEFAULT = 'https://www.tikwm.com/api/';
const tikwmBase = () => globalThis.__AMFIND_TIKWM_BASE__ || TIKWM_DEFAULT;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

class ApiError extends Error {
  constructor(status, code, message, fallback) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.fallback = fallback || null;
  }
}

class UpstreamError extends Error {
  constructor(kind, status, message) {
    super(message || kind);
    this.kind = kind;
    this.status = status || 0;
  }
}

/* ----------------------------- upstream call ----------------------------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIN_GAP = 1100; // TikWM gratis: 1 permintaan per detik.
let pump = Promise.resolve();
let lastStart = 0;
function scheduled(fn) {
  const run = async () => {
    const wait = lastStart + MIN_GAP - Date.now();
    if (wait > 0) await sleep(wait);
    lastStart = Date.now();
    return fn();
  };
  const p = pump.then(run, run);
  pump = p.catch(() => {});
  return p;
}

// Relay di luar Cloudflare (Supabase Edge Function). URL + kunci dibaca dari env Worker,
// tidak pernah ditulis di repo. Bila kosong, permintaan langsung ke TikWM.
let RELAY = null;
export function setTikwmRelay(cfg) {
  RELAY = cfg && cfg.url ? { url: String(cfg.url), key: String(cfg.key || ''), anon: String(cfg.anon || '') } : null;
}

const DIRECT_HEADERS = {
  'User-Agent': UA,
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
  Referer: 'https://www.tikwm.com/',
};

function relayHref(href) {
  const u = new URL(RELAY.url);
  u.searchParams.set('u', href);
  return u.toString();
}

function relayHeaders() {
  const h = { 'x-relay-key': RELAY.key, Accept: 'application/json' };
  if (RELAY.anon) {
    h.apikey = RELAY.anon;
    h.Authorization = 'Bearer ' + RELAY.anon;
  }
  return h;
}

// Saat TIKWM diganti server uji yang mati, jangan buang waktu memutar ulang.
async function rawUpstream(u, timeout, headers) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(u, { signal: ctl.signal, headers });
  } catch (e) {
    clearTimeout(timer);
    const aborted = e && (e.name === 'AbortError' || e.name === 'TimeoutError');
    throw new UpstreamError(aborted ? 'timeout' : 'network', 0, aborted ? 'Waktu tunggu habis' : 'Gagal menghubungi sumber');
  }
  clearTimeout(timer);
  const text = await res.text();
  if (res.status === 429) throw new UpstreamError('limited', 429, 'Sumber sedang membatasi permintaan');
  if (!res.ok || /^\s*</.test(text)) {
    throw new UpstreamError('blocked', res.status || 403, 'Sumber menolak permintaan (HTTP ' + (res.status || 0) + ')');
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new UpstreamError('bad_json', 502, 'Balasan sumber tidak bisa dibaca');
  }
  if (json.code !== 0) {
    if (/limit|too many|rate/i.test(String(json.msg || ''))) throw new UpstreamError('limited', 429, json.msg || 'Sumber sedang membatasi permintaan');
    throw new UpstreamError('upstream_msg', 200, json.msg || 'Sumber mengembalikan galat');
  }
  return json.data;
}

function rawTikwm(href, timeout) {
  return rawUpstream(href, timeout, DIRECT_HEADERS);
}

// Urutan sumber: relay (bila diatur) -> TikWM langsung. `track.origin` mencatat sumber pertama yang berhasil.
async function tikwm(path, params, timeout = 9000, track) {
  const u = new URL(tikwmBase() + (path || ''));
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  const href = u.toString();
  if (RELAY) {
    try {
      const data = await scheduled(() => rawUpstream(relayHref(href), timeout, relayHeaders()));
      if (track && !track.origin) track.origin = 'relay';
      return data;
    } catch (e) {
      // Relay mati total (timeout/jaringan): langsung lempar supaya tidak menunggu dua kali.
      if (e instanceof UpstreamError && (e.kind === 'timeout' || e.kind === 'network')) throw e;
      // Relay menolak/membatasi: coba TikWM langsung dengan sisa waktu lebih pendek.
    }
  }
  const directTimeout = RELAY ? Math.min(timeout, 4000) : timeout;
  let attempt = 0;
  for (;;) {
    try {
      const data = await scheduled(() => rawTikwm(href, directTimeout));
      if (track && !track.origin) track.origin = 'direct';
      return data;
    } catch (e) {
      if (e instanceof UpstreamError && e.kind === 'limited' && attempt < 1) {
        attempt += 1;
        await sleep(1300);
        continue;
      }
      throw e;
    }
  }
}

// Bangun jawaban "coba dari perangkat" untuk semua kegagalan upstream yang wajar.
function fallbackError(e) {
  if (e instanceof ApiError) return e;
  return new ApiError(503, 'CLIENT_FALLBACK', 'Server belum bisa mengambil data dari sumber. Akan dicoba langsung dari perangkatmu.', 'client');
}

/* --------------------------------- helpers -------------------------------- */

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

async function mapLimit(items, limit, fn) {
  return new Promise((resolve) => {
    const out = new Array(items.length);
    let i = 0;
    let active = 0;
    let done = 0;
    if (!items.length) return resolve(out);
    const next = () => {
      while (active < limit && i < items.length) {
        const idx = i++;
        active++;
        Promise.resolve()
          .then(() => fn(items[idx], idx))
          .then(
            (r) => {
              out[idx] = { ok: true, value: r };
            },
            (e) => {
              out[idx] = { ok: false, reason: e };
            }
          )
          .finally(() => {
            active--;
            done++;
            if (done === items.length) resolve(out);
            else next();
          });
      }
    };
    next();
  });
}

/* ---------------------------------- find ---------------------------------- */

const INVALID_MSG = 'Tautan atau ID tidak dikenali. Tempel tautan video TikTok, misalnya https://vt.tiktok.com/..., atau ID video 19 digit.';

// Bukti dicari bertahap: komentar per halaman (maks 3), lalu balasan untuk thread yang
// paling mungkin memuat tautan (komentar kreator / kata kunci preset). Begitu balasan
// kreator sudah memuat tautan preset, thread lain tidak diambil lagi supaya hemat kuota
// TikWM (1 permintaan per detik). Halaman komentar berikutnya baru dibaca bila belum ketemu.
const MAX_COMMENT_PAGES = 3;
const MAX_REPLY_THREADS = 4;

async function collectEvidence(v, id, videoUrl, authorId, deadline, track) {
  const all = [];
  const seen = new Set();
  const tried = new Set();
  let cursor = 0;
  let total = num(v.comment_count) || 0;
  let replies = [];
  let repliesOk = 0;
  let threads = 0;
  let commentsOk = false;

  const hasAuthorPreset = () => {
    const probe = buildFindResult({ v, comments: all, replies, bio: '', ms: 0, scan: {} });
    return probe.presets.some((p) => p.from === 'author-reply' && p.kind !== 'channel');
  };

  for (let page = 0; page < MAX_COMMENT_PAGES; page++) {
    if (Date.now() > deadline) break;
    let c;
    try {
      c = await tikwm('comment/list', { url: videoUrl, count: 50, cursor }, 8000, track);
    } catch (e) {
      if (!page) throw e;
      break;
    }
    commentsOk = true;
    const list = Array.isArray(c.comments) ? c.comments : [];
    for (const x of list) {
      const key = String(x.id || x.cid || '');
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      all.push(x);
    }
    total = num(c.total) || total || all.length;

    let enough = false;
    const targets = pickReplyTargets(all, authorId).filter((x) => !tried.has(String(x.c.id || x.c.cid || '')));
    for (const x of targets) {
      if (threads >= MAX_REPLY_THREADS || Date.now() > deadline) break;
      tried.add(String(x.c.id || x.c.cid || ''));
      threads += 1;
      try {
        const r = await tikwm('comment/reply', { video_id: id, comment_id: x.c.id, count: 50, cursor: 0 }, 8000, track);
        repliesOk += 1;
        replies = replies.concat(Array.isArray(r.comments) ? r.comments : []);
      } catch {
        /* thread ini gagal: lanjut ke thread berikutnya */
      }
      if (hasAuthorPreset()) {
        enough = true;
        break;
      }
    }
    if (enough || !list.length || all.length >= total) break;
    const cur = num(c.cursor);
    cursor = cur > cursor ? cur : cursor + list.length;
    if (c.hasMore === false) break;
  }

  return { comments: commentsOk ? all : null, commentsTotal: total || all.length, replies, repliesOk, threads };
}

async function findPresets(rawInput) {
  const inp = parseFindInput(rawInput);
  if (!inp) throw new ApiError(400, 'INVALID_URL', INVALID_MSG);

  const t0 = Date.now();
  const deadline = t0 + 17000;
  const track = {};
  let v;
  try {
    v = await tikwm('', { url: inp.url || inp.id, hd: 0 }, 9000, track);
  } catch (e) {
    throw fallbackError(e);
  }
  if (!v || typeof v !== 'object') throw new ApiError(404, 'VIDEO_NOT_FOUND', 'Video tidak ditemukan.');

  const id = String(v.id || v.video_id || '');
  const au = v.author || {};
  const authorId = String(au.unique_id || '');
  if (!id) throw new ApiError(404, 'VIDEO_NOT_FOUND', 'Video tidak ditemukan.');
  const videoUrl = 'https://www.tiktok.com/@' + (authorId || 'user') + '/video/' + id;

  let ev;
  try {
    ev = await collectEvidence(v, id, videoUrl, authorId, deadline, track);
  } catch {
    ev = { comments: null, commentsTotal: num(v.comment_count), replies: [], repliesOk: 0, threads: 0 };
  }
  const comments = ev.comments;
  const replies = ev.replies;
  const scan = { commentsTotal: ev.commentsTotal, replyThreads: ev.threads, replyThreadsOk: ev.repliesOk, bioChecked: false };
  let bio = '';
  // Bio hanya diperiksa kalau deskripsi + komentar + balasan belum memuat preset.
  const soFar = buildFindResult({ v, comments, replies, bio: '', ms: 0, scan });
  if (authorId && !hasAnyPreset(soFar) && Date.now() < deadline) {
    scan.bioChecked = true;
    try {
      const u = await tikwm('user/info', { unique_id: authorId }, 4500, track);
      bio = String((u && u.signature) || '');
    } catch {
      bio = '';
    }
  }

  const out = buildFindResult({ v, comments, replies, bio, ms: Date.now() - t0, scan });
  out.origin = track.origin || 'direct';
  return out;
}

/* ------------------------------- preset meta ------------------------------ */

// Halaman share Alight Motion tidak punya CORS, jadi metadata og:title / og:image
// diambil di server lalu di-cache 24 jam.
function decodeEntities(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') {
      const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[k] || m;
  });
}

function ogContent(html, prop) {
  const re = /<meta\b[^>]*>/gi;
  const want = new RegExp('(?:property|name)\\s*=\\s*["\']' + prop + '["\']', 'i');
  let m;
  while ((m = re.exec(html)) !== null) {
    const tag = m[0];
    if (!want.test(tag)) continue;
    const c = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (c) return decodeEntities(c[1] != null ? c[1] : c[2]);
  }
  return '';
}

async function presetMeta(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!isAlightShare(url)) throw new ApiError(400, 'INVALID_URL', 'Hanya tautan share Alight Motion yang didukung.');
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
  } catch {
    throw new ApiError(502, 'META_UNREACHABLE', 'Halaman preset tidak bisa dibuka.');
  }
  if (!res.ok) throw new ApiError(502, 'META_UNREACHABLE', 'Halaman preset menjawab HTTP ' + res.status + '.');
  const html = (await res.text()).slice(0, 200000);
  const title = ogContent(html, 'og:title').slice(0, 120);
  const image = safePresetImage(ogContent(html, 'og:image'));
  const description = ogContent(html, 'og:description').slice(0, 200);
  if (!title && !image && !description) throw new ApiError(502, 'META_EMPTY', 'Halaman preset tidak memuat info.');
  const sm = description.match(/([\d.,]+)\s*(MB|KB|GB)/i);
  const size = sm ? sm[1].replace('.', ',') + ' ' + sm[2].toUpperCase() : '';
  return { ok: true, url, title, image, size, description };
}

/* ------------------------------- template -------------------------------- */

async function challengeId(tag) {
  if (KNOWN_IDS[tag]) return KNOWN_IDS[tag];
  try {
    const d = await tikwm('challenge/info', { challenge_name: tag }, 7000);
    return String((d && d.id) || '');
  } catch {
    return '';
  }
}

async function videosForTag(tag, count) {
  const id = await challengeId(tag);
  if (!id) return [];
  try {
    const d = await tikwm('challenge/posts', { challenge_id: id, count, cursor: 0 }, 9000);
    return Array.isArray(d && d.videos) ? d.videos : [];
  } catch {
    return [];
  }
}

async function collectVideos(tags, count) {
  const results = await mapLimit(tags, 3, (t) => videosForTag(t, count));
  const map = new Map();
  for (const r of results) {
    if (!r.ok) continue;
    for (const v of r.value || []) {
      if (!v || v.is_ad || !v.video_id) continue;
      const id = String(v.video_id);
      if (!map.has(id)) map.set(id, v);
    }
  }
  return [...map.values()];
}

async function templateList(cat) {
  const key = String(cat || 'populer');
  const tags = TAG_GROUPS[key];
  if (!tags) throw new ApiError(400, 'BAD_CATEGORY', 'Kategori tidak dikenal.');
  const raw = await collectVideos(tags, 30);
  if (!raw.length) throw fallbackError(new UpstreamError('limited', 0, 'empty'));
  const out = buildTemplateResult(key, raw);
  return { ok: true, cat: key, tags, items: out.items, songs: out.songs };
}

/* ------------------------------ song / index ------------------------------ */

// Indeks lagu di memori isolate (10 menit). Isinya tidak berubah cepat,
// dan dipakai bersama oleh aksi song dan songs.
let indexMemo = { at: 0, value: null };
async function musicIndex() {
  if (indexMemo.value && Date.now() - indexMemo.at < 10 * 60000) return indexMemo.value;
  const raw = await collectVideos(INDEX_TAGS, 24);
  const out = buildTemplateResult('index', raw, 60);
  const value = { items: out.items, songs: deriveSongs(out.items).slice(0, 16) };
  if (value.items.length) indexMemo = { at: Date.now(), value };
  return value;
}

async function songSearch(q) {
  const query = String(q || '').trim().slice(0, 60);
  if (query.length < 2) throw new ApiError(400, 'BAD_QUERY', 'Ketik minimal 2 huruf judul lagu.');
  if (!tokensOf(query).length) throw new ApiError(400, 'BAD_QUERY', 'Ketik judul lagu yang ingin dicari.');

  let direct = [];
  try {
    const d = await tikwm('feed/search', { keywords: query, count: 12, cursor: 0 }, 7000);
    const vids = (d && (d.videos || d.data)) || [];
    direct = (Array.isArray(vids) ? vids : []).map(toItem).filter((x) => x.id);
  } catch {
    direct = [];
  }

  let idx = { items: [], songs: [] };
  if (!direct.length) {
    try {
      idx = await musicIndex();
    } catch {
      idx = { items: [], songs: [] };
    }
  }
  const matched = matchSongs(idx.items, query);

  if (!direct.length && !idx.items.length) throw fallbackError(new UpstreamError('limited', 0, 'empty'));

  const seen = new Set();
  const items = [];
  for (const it of [...direct, ...matched]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    items.push(it);
  }
  return { ok: true, q: query, directOk: direct.length > 0, indexCount: idx.items.length, items: items.slice(0, 24), songs: idx.songs };
}

async function songSuggest() {
  let idx;
  try {
    idx = await musicIndex();
  } catch (e) {
    throw fallbackError(e);
  }
  if (!idx.items.length) throw fallbackError(new UpstreamError('limited', 0, 'empty'));
  return { ok: true, indexCount: idx.items.length, songs: idx.songs };
}

/* ------------------------------ entry + cache ----------------------------- */

function jsonResponse(body, { status = 200, maxAge = 0, cacheable = false } = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': cacheable && maxAge > 0 ? 'public, max-age=' + maxAge + ', s-maxage=' + maxAge : 'no-store',
  };
  return new Response(JSON.stringify(body), { status, headers });
}

function errorResponse(err) {
  if (err instanceof ApiError) {
    const body = { ok: false, error: err.code, message: err.message };
    if (err.fallback) body.fallback = err.fallback;
    return jsonResponse(body, { status: err.status });
  }
  return jsonResponse({ ok: false, error: 'INTERNAL', message: 'Terjadi galat di server.' }, { status: 500 });
}

// Pembatas laju sederhana per isolate (best effort).
const HITS = new Map();
function limited(ip, max = 60, windowMs = 60000) {
  const now = Date.now();
  const cur = HITS.get(ip);
  if (!cur || now - cur.start > windowMs) {
    HITS.set(ip, { start: now, n: 1 });
    if (HITS.size > 5000) {
      for (const [k, v] of HITS) if (now - v.start > windowMs) HITS.delete(k);
    }
    return false;
  }
  cur.n += 1;
  return cur.n > max;
}

function cacheKeyFor(action, params) {
  const sp = new URLSearchParams();
  sp.set('action', action);
  for (const k of [...params.keys()].sort()) {
    if (k === 'action') continue;
    sp.set(k, params.get(k));
  }
  return sp.toString();
}

export async function onRequest({ request, waitUntil, env }) {
  if (env) {
    const ru = String(env.TIKWM_RELAY_URL || '').trim();
    setTikwmRelay(ru ? { url: ru, key: String(env.TIKWM_RELAY_KEY || ''), anon: String(env.SUPABASE_ANON_KEY || '') } : null);
  }
  const url = new URL(request.url);
  const params = url.searchParams;
  const action = String(params.get('action') || 'health').toLowerCase();

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
  }
  if (request.method !== 'GET') return jsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED', message: 'Gunakan GET.' }, { status: 405 });

  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  const maxPerMin = action === 'find' ? 30 : action === 'presetmeta' ? 120 : 60;
  if (limited(ip, maxPerMin)) {
    return jsonResponse({ ok: false, error: 'RATE_LIMITED', message: 'Terlalu banyak permintaan. Tunggu sekitar satu menit lalu coba lagi.' }, { status: 429 });
  }

  const cacheable = action === 'find' || action === 'presetmeta' || action === 'template' || action === 'song' || action === 'songs';
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  let cacheReq = null;
  if (cacheable && cache) {
    cacheReq = new Request(url.origin + '/__amfind_cache/' + cacheKeyFor(action, params), { method: 'GET' });
    try {
      const hit = await cache.match(cacheReq);
      if (hit) {
        const h = new Headers(hit.headers);
        h.set('X-AM-Cache', 'HIT');
        return new Response(hit.body, { status: hit.status, headers: h });
      }
    } catch {
      cacheReq = null;
    }
  }

  let body;
  let status = 200;
  let maxAge = 0;
  let okBody = false;
  try {
    if (action === 'health') {
      const t0 = Date.now();
      body = { ok: true, service: 'amfind', time: new Date().toISOString() };
      const tr = {};
      try {
        await tikwm('challenge/info', { challenge_name: 'alightmotion' }, 6000, tr);
        body.upstream = { reachable: true, via: tr.origin || 'direct', relay: !!RELAY, ms: Date.now() - t0 };
      } catch (e) {
        body.upstream = { reachable: false, relay: !!RELAY, ms: Date.now() - t0, error: e instanceof UpstreamError ? e.kind : 'unknown' };
      }
      status = 200;
    } else if (action === 'find') {
      body = await findPresets(params.get('url') || params.get('id') || '');
      maxAge = 600;
      okBody = true;
    } else if (action === 'presetmeta') {
      body = await presetMeta(params.get('url') || '');
      maxAge = 86400;
      okBody = true;
    } else if (action === 'template') {
      body = await templateList(params.get('cat') || 'populer');
      maxAge = 900;
      okBody = true;
    } else if (action === 'song') {
      body = await songSearch(params.get('q') || '');
      maxAge = 900;
      okBody = true;
    } else if (action === 'songs') {
      body = await songSuggest();
      maxAge = 1800;
      okBody = true;
    } else {
      throw new ApiError(400, 'BAD_ACTION', 'Aksi tidak dikenal. Pakai find, presetmeta, template, song, songs, atau health.');
    }
  } catch (e) {
    return errorResponse(e);
  }

  const res = jsonResponse(body, { status, maxAge, cacheable: okBody && !!cacheReq });
  if (okBody && cacheReq && cache) {
    const toCache = res.clone();
    try {
      if (typeof waitUntil === 'function') waitUntil(cache.put(cacheReq, toCache));
      else await cache.put(cacheReq, toCache);
    } catch {
      /* cache bersifat opsional */
    }
  }
  if (cache) res.headers.set('X-AM-Cache', 'MISS');
  return res;
}
