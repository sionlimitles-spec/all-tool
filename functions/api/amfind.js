// /api/amfind - Pages Function (Cloudflare Pages / Workers runtime).
// Semua data berasal dari API publik TikWM (https://www.tikwm.com/api/).
// Tanpa API key. Respons di-cache sebentar di edge (Cache API) dan dibatasi per IP.

const TIKWM = 'https://www.tikwm.com/api/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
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

async function rawTikwm(u, timeout) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(u, {
      signal: ctl.signal,
      headers: {
        'User-Agent': UA,
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        'Referer': 'https://www.tikwm.com/',
      },
    });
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
    if (/limit|too many|rate/i.test(String(json.msg || ''))) throw new UpstreamError('limited', 429, 'Sumber sedang membatasi permintaan');
    throw new UpstreamError('upstream_msg', 200, json.msg || 'Sumber mengembalikan galat');
  }
  return json.data;
}

async function tikwm(path, params, timeout = 9000) {
  const u = new URL(TIKWM + (path || ''));
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  const href = u.toString();
  let attempt = 0;
  for (;;) {
    try {
      return await scheduled(() => rawTikwm(href, timeout));
    } catch (e) {
      if (e instanceof UpstreamError && e.kind === 'limited' && attempt < 2) {
        attempt += 1;
        await sleep(1300);
        continue;
      }
      throw e;
    }
  }
}

function mapUpstream(e, what) {
  if (e instanceof ApiError) return e;
  if (e instanceof UpstreamError) {
    if (e.kind === 'timeout') return new ApiError(504, 'UPSTREAM_TIMEOUT', 'Sumber tidak menjawab tepat waktu. Coba lagi sebentar.');
    if (e.kind === 'rate_limited') return new ApiError(503, 'UPSTREAM_RATE_LIMITED', 'Sumber sedang sibuk. Coba lagi beberapa saat.');
    if (e.kind === 'upstream_msg') {
      const m = String(e.message || '').toLowerCase();
      if (/not found|private|removed|no video|parse|invalid|failed/.test(m)) {
        return new ApiError(404, 'VIDEO_NOT_FOUND', 'Video tidak ditemukan, privat, atau tautannya tidak bisa dibaca.');
      }
      return new ApiError(502, 'UPSTREAM_MESSAGE', 'Sumber menolak permintaan: ' + e.message);
    }
    return new ApiError(502, 'UPSTREAM_BLOCKED', 'Sumber sedang menolak permintaan dari server. Coba lagi beberapa saat.');
  }
  return new ApiError(500, 'INTERNAL', 'Terjadi galat di server.');
}

/* --------------------------- url + preset helpers -------------------------- */

const TIKTOK_HOST = /(^|\.)tiktok\.com$/i;

function normalizeTiktokUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > 600) return null;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
  } catch {
    return null;
  }
  if (!TIKTOK_HOST.test(u.hostname)) return null;
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  return u.toString();
}

const LINK_RE = /(?:https?:\/\/)?(?:www\.|m\.)?(?:alight\.link\/[A-Za-z0-9_-]+|drive\.google\.com\/[A-Za-z0-9_\-./?=&%#+]+|sfile\.mobi\/[A-Za-z0-9_\-./?=&%#+]+|terabox\.com\/[A-Za-z0-9_\-./?=&%#+]+|t\.terabox\.com\/[A-Za-z0-9_\-./?=&%#+]+|1024terabox\.com\/[A-Za-z0-9_\-./?=&%#+]+|mediafire\.com\/[A-Za-z0-9_\-./?=&%#+]+|mega\.nz\/[A-Za-z0-9_\-./?=&%#+]+|1drv\.ms\/[A-Za-z0-9_\-./?=&%#+]+|vi\.short\.cm\/[A-Za-z0-9_\-./?=&%#+]+)/gi;

function cleanLink(raw) {
  let s = String(raw || '').trim().replace(/[.,;:!?)\]}>'"]+$/g, '');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  u.protocol = 'https:';
  u.hostname = u.hostname.replace(/^www\./i, '');
  if (u.hostname === 'drive.google.com') {
    const fromPath = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
    const fromQuery = u.searchParams.get('id');
    const id = (fromPath && fromPath[1]) || (fromQuery && /^[A-Za-z0-9_-]{10,}$/.test(fromQuery) ? fromQuery : null);
    if (id) return 'https://drive.google.com/file/d/' + id + '/view';
  }
  u.hash = '';
  return u.toString();
}

const HOST_LABEL = [
  [/^alight\.link$/, 'alight', 'Link AM'],
  [/^drive\.google\.com$/, 'drive', 'Google Drive'],
  [/(^|\.)terabox\.com$/, 'mirror', 'Terabox'],
  [/^sfile\.mobi$/, 'mirror', 'SFile'],
  [/^mediafire\.com$/, 'mirror', 'MediaFire'],
  [/^mega\.nz$/, 'mirror', 'MEGA'],
  [/^1drv\.ms$/, 'mirror', 'OneDrive'],
  [/^vi\.short\.cm$/, 'mirror', 'vi.short.cm'],
];

function classify(link) {
  let host = '';
  try {
    host = new URL(link).hostname;
  } catch {
    return null;
  }
  for (const [re, kind, label] of HOST_LABEL) {
    if (re.test(host)) return { kind, label };
  }
  return null;
}

const TAG_5MB = /(5\s?mb|under\s?5|di\s?bawah\s?5|dibawah\s?5|≤\s?5|max\s?5|kurang\s?dari\s?5)/i;
const TAG_XML = /(\bxml\b|\.xml\b)/i;

function contextSnippet(text, index, length) {
  const a = Math.max(0, index - 60);
  const b = Math.min(text.length, index + length + 60);
  return text.slice(a, b).replace(/\s+/g, ' ').trim();
}

function extractPresets(text, meta) {
  const found = [];
  if (!text || typeof text !== 'string') return found;
  LINK_RE.lastIndex = 0;
  let m;
  while ((m = LINK_RE.exec(text)) !== null) {
    const link = cleanLink(m[0]);
    if (!link) continue;
    const cls = classify(link);
    if (!cls) continue;
    const ctx = contextSnippet(text, m.index, m[0].length);
    const tags = [];
    if (TAG_XML.test(ctx) || /\.xml/i.test(link)) tags.push('XML');
    if (TAG_5MB.test(ctx) || /5mb/i.test(link)) tags.push('5MB');
    const note = ctx.replace(m[0], ' ').replace(/\s+/g, ' ').trim().slice(0, 110);
    found.push({
      url: link,
      kind: cls.kind,
      label: cls.label,
      tags,
      note,
      from: meta.from,
      fromLabel: meta.fromLabel,
      author: meta.author || null,
      likes: meta.likes == null ? null : meta.likes,
      time: meta.time || null,
      rank: meta.rank || 0,
    });
  }
  return found;
}

/* --------------------------------- helpers -------------------------------- */

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function compactTitle(t) {
  return String(t || '').replace(/\s+/g, ' ').trim();
}

function canonicalUrl(authorUniqueId, videoId) {
  return 'https://www.tiktok.com/@' + (authorUniqueId || 'user') + '/video/' + videoId;
}

function isTiktokCdn(u) {
  try {
    const h = new URL(u).hostname;
    return /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibytedtos\.com|byteimg\.com|tiktokv\.com)$/i.test(h);
  } catch {
    return false;
  }
}

function safeImage(u) {
  return typeof u === 'string' && isTiktokCdn(u) ? u.replace(/^http:\/\//, 'https://') : '';
}

// URL video dari CDN TikTok. Hanya host CDN resmi yang diterima.
function safeVideo(u) {
  return typeof u === 'string' && /^https?:\/\//.test(u) && isTiktokCdn(u) ? u.replace(/^http:\/\//, 'https://') : '';
}

function toItem(v) {
  const id = String(v.video_id || v.id || '');
  const au = v.author || {};
  const mi = v.music_info || {};
  const cover = safeImage(v.origin_cover) || safeImage(v.cover) || '';
  return {
    id,
    url: canonicalUrl(au.unique_id, id),
    title: compactTitle(v.title).slice(0, 220),
    cover,
    play: safeVideo(v.play),
    duration: num(v.duration),
    created: num(v.create_time),
    stats: {
      plays: num(v.play_count),
      likes: num(v.digg_count),
      comments: num(v.comment_count),
      shares: num(v.share_count),
    },
    author: {
      unique_id: au.unique_id || '',
      nickname: au.nickname || au.unique_id || '',
      avatar: safeImage(au.avatar) || '',
    },
    music: {
      id: String(mi.id || ''),
      title: compactTitle(mi.title).slice(0, 120),
      author: compactTitle(mi.author).slice(0, 80),
      cover: safeImage(mi.cover) || '',
    },
  };
}

function mapLimit(items, limit, fn) {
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

async function findPresets(rawUrl) {
  const inputUrl = normalizeTiktokUrl(rawUrl);
  if (!inputUrl) throw new ApiError(400, 'INVALID_URL', 'Tautan tidak dikenali. Tempel tautan video TikTok, misalnya https://vt.tiktok.com/...');

  const t0 = Date.now();
  let v;
  try {
    v = await tikwm('', { url: inputUrl, hd: 0 }, 9000);
  } catch (e) {
    throw mapUpstream(e, 'video');
  }
  if (!v || typeof v !== 'object') throw new ApiError(404, 'VIDEO_NOT_FOUND', 'Video tidak ditemukan.');

  const id = String(v.id || v.video_id || '');
  const au = v.author || {};
  const authorId = String(au.unique_id || '');
  if (!id) throw new ApiError(404, 'VIDEO_NOT_FOUND', 'Video tidak ditemukan.');

  const videoUrl = canonicalUrl(authorId, id);

  // Komentar (50 teratas menurut TikTok).
  let comments = [];
  let commentsOk = true;
  let commentsTotal = 0;
  try {
    const c = await tikwm('comment/list', { url: videoUrl, count: 50, cursor: 0 }, 8000);
    comments = Array.isArray(c.comments) ? c.comments : [];
    commentsTotal = num(c.total) || comments.length;
  } catch {
    commentsOk = false;
  }

  // Balasan: pilih komentar yang paling mungkin berisi tautan preset.
  const authorName = authorId.toLowerCase();
  const linkish = /(preset|link|drive|alight|xml|5mb|template|tutorial|unduh|download)/i;
  const replyTargets = comments
    .map((c) => {
      const text = String(c.text || '');
      const rt = num(c.reply_total);
      const byAuthor = String((c.user || {}).unique_id || '').toLowerCase() === authorName;
      let score = Math.min(rt, 12) / 4;
      if (linkish.test(text)) score += 4;
      if (byAuthor) score += 6;
      score += Math.min(num(c.digg_count), 200) / 100;
      return { c, rt, score };
    })
    .filter((x) => x.rt > 0 && x.score >= 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const replyResults = await mapLimit(replyTargets, 1, async (x) => {
    const r = await tikwm('comment/reply', { video_id: id, comment_id: x.c.id, count: 50, cursor: 0 }, 8000);
    return Array.isArray(r.comments) ? r.comments : [];
  });

  let replies = [];
  let repliesOk = 0;
  for (const r of replyResults) {
    if (r.ok) {
      repliesOk++;
      replies = replies.concat(r.value || []);
    }
  }

  // Bio kreator: bersifat tambahan. Kalau endpoint ditolak, lanjut saja.
  let bio = '';
  let bioOk = false;
  if (authorId && Date.now() - t0 < 16000) {
    try {
      const u = await tikwm('user/info', { unique_id: authorId }, 4500);
      bio = String((u && u.signature) || '');
      bioOk = true;
    } catch {
      bio = '';
    }
  }

  const presets = [];
  const seen = new Map();
  const add = (text, meta) => {
    for (const p of extractPresets(text, meta)) {
      const prev = seen.get(p.url);
      if (!prev) {
        seen.set(p.url, p);
        presets.push(p);
      } else {
        for (const t of p.tags) if (!prev.tags.includes(t)) prev.tags.push(t);
        if ((p.rank || 0) > (prev.rank || 0)) {
          prev.from = p.from;
          prev.fromLabel = p.fromLabel;
          prev.rank = p.rank;
          if (p.author) prev.author = p.author;
        }
        if (p.likes != null && (prev.likes == null || p.likes > prev.likes)) prev.likes = p.likes;
        if (!prev.note && p.note) prev.note = p.note;
      }
    }
  };

  add(v.title || '', {
    from: 'caption', fromLabel: 'Deskripsi video', rank: 4,
    author: { unique_id: authorId, nickname: au.nickname || authorId }, likes: null, time: num(v.create_time),
  });

  let authorComment = false;
  for (const c of comments) {
    const cAuthor = String((c.user || {}).unique_id || '').toLowerCase() === authorName;
    if (cAuthor) authorComment = true;
    add(c.text || '', {
      from: cAuthor ? 'author' : 'comment',
      fromLabel: cAuthor ? 'Komentar kreator' : 'Komentar',
      rank: cAuthor ? 5 : 2,
      author: { unique_id: (c.user || {}).unique_id || '', nickname: (c.user || {}).nickname || '' },
      likes: num(c.digg_count), time: num(c.create_time),
    });
  }

  let replyLinks = 0;
  for (const r of replies) {
    const before = presets.length;
    add(r.text || '', {
      from: 'reply', fromLabel: 'Balasan komentar', rank: 1,
      author: { unique_id: (r.user || {}).unique_id || '', nickname: (r.user || {}).nickname || '' },
      likes: num(r.digg_count), time: num(r.create_time),
    });
    if (presets.length > before) replyLinks++;
  }

  if (bio) {
    add(bio, { from: 'bio', fromLabel: 'Bio kreator', rank: 3, author: { unique_id: authorId, nickname: au.nickname || authorId }, likes: null, time: null });
  }

  presets.sort((a, b) => b.rank - a.rank || (b.likes || 0) - (a.likes || 0));

  return {
    ok: true,
    video: {
      id,
      url: videoUrl,
      title: compactTitle(v.title).slice(0, 400),
      cover: safeImage(v.origin_cover) || safeImage(v.cover) || '',
      play: safeVideo(v.play),
      duration: num(v.duration),
      created: num(v.create_time),
      stats: {
        plays: num(v.play_count),
        likes: num(v.digg_count),
        comments: num(v.comment_count),
        shares: num(v.share_count),
        collects: num(v.collect_count),
      },
      author: { unique_id: authorId, nickname: au.nickname || authorId, avatar: safeImage(au.avatar) || '' },
      music: { title: compactTitle((v.music_info || {}).title).slice(0, 120), author: compactTitle((v.music_info || {}).author).slice(0, 80) },
    },
    presets: presets.map(({ rank, ...rest }) => rest),
    scan: {
      commentsRead: comments.length,
      commentsTotal,
      repliesRead: replies.length,
      replyThreads: replyTargets.length,
      replyThreadsOk: repliesOk,
      bioOk,
      commentsOk,
      ms: Date.now() - t0,
    },
  };
}

/* ------------------------------- template -------------------------------- */

const TAG_GROUPS = {
  populer: ['alightmotion', 'alightmotionpreset'],
  xml: ['alightmotionxml', 'alightxml'],
  '5mb': ['presetdibawah5mb', 'preset5mb', 'alightmotion5mb'],
  tutorial: ['alightmotiontutorial', 'tutorialalightmotion', 'alightmotiontips'],
  trend: ['alightmotionedit', 'alightmotiontrend'],
};
const INDEX_TAGS = ['alightmotion', 'presetalightmotion', 'alightmotionedit'];

// ID hashtag yang stabil (dicek 30 Des 2026 lewat /api/challenge/info).
const KNOWN_IDS = {
  alightmotion: '1605315153183749',
  alightmotionpreset: '1642722504666114',
  alightxml: '1688725186868226',
  alightmotionxml: '1689895533248514',
  presetdibawah5mb: '1685611570607105',
  preset5mb: '1696711634669569',
  alightmotion5mb: '1706413815689226',
  alightmotiontutorial: '1626947686704134',
  tutorialalightmotion: '1638672577748993',
  alightmotionedit: '1610626618310662',
  alightmotiontrend: '1674006013643782',
  alightmotiontips: '1672557095957510',
  presetalightmotion: '1658602877211649',
};

const idCache = new Map(); // challenge_name -> {id, exp}

async function challengeId(tag) {
  if (KNOWN_IDS[tag]) return KNOWN_IDS[tag];
  const now = Date.now();
  const hit = idCache.get(tag);
  if (hit && hit.exp > now) return hit.id;
  try {
    const d = await tikwm('challenge/info', { challenge_name: tag }, 7000);
    const id = String(d && d.id || '');
    idCache.set(tag, { id, exp: now + 12 * 3600 * 1000 });
    return id;
  } catch {
    idCache.set(tag, { id: '', exp: now + 10 * 60 * 1000 });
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

function scoreVideo(v) {
  const plays = num(v.play_count);
  const likes = num(v.digg_count);
  const ageDays = Math.max(0, (Date.now() / 1000 - num(v.create_time)) / 86400);
  const fresh = Math.max(0.35, 1 - ageDays / 900);
  return (likes * 4 + plays * 0.12) * fresh;
}

async function collectVideos(tags, count) {
  const results = await mapLimit(tags, 4, (t) => videosForTag(t, count));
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

function deriveSongs(items) {
  const songs = new Map();
  for (const it of items) {
    const t = (it.music && it.music.title) || '';
    if (!t) continue;
    if (/^original sound/i.test(t)) continue;
    const key = t.toLowerCase();
    const cur = songs.get(key) || { title: t, author: it.music.author || '', count: 0, cover: it.music.cover || '' };
    cur.count += 1;
    songs.set(key, cur);
  }
  return [...songs.values()].sort((a, b) => b.count - a.count).slice(0, 8);
}

async function templateList(cat) {
  const key = String(cat || 'populer');
  const tags = TAG_GROUPS[key];
  if (!tags) throw new ApiError(400, 'BAD_CATEGORY', 'Kategori tidak dikenal.');
  const raw = await collectVideos(tags, 30);
  if (!raw.length) throw new ApiError(502, 'UPSTREAM_EMPTY', 'Sumber tidak mengembalikan video untuk kategori ini.');
  raw.sort((a, b) => scoreVideo(b) - scoreVideo(a));
  const items = raw.slice(0, 18).map(toItem);
  return {
    ok: true,
    cat: key,
    tags,
    items,
    songs: deriveSongs(items),
  };
}

/* ------------------------------ song / index ------------------------------ */

function tokensOf(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);
}

async function musicIndex() {
  const raw = await collectVideos(INDEX_TAGS, 24);
  const items = raw.map(toItem).filter((x) => x.id);
  items.sort((a, b) => scoreVideo({ digg_count: b.stats.likes, play_count: b.stats.plays, create_time: b.created }) - scoreVideo({ digg_count: a.stats.likes, play_count: a.stats.plays, create_time: a.created }));

  return { items, songs: deriveSongs(items).slice(0, 16) };
}

async function songSearch(q) {
  const query = String(q || '').trim().slice(0, 60);
  if (query.length < 2) throw new ApiError(400, 'BAD_QUERY', 'Ketik minimal 2 huruf judul lagu.');
  const tokens = tokensOf(query);
  if (!tokens.length) throw new ApiError(400, 'BAD_QUERY', 'Ketik judul lagu yang ingin dicari.');

  // 1) Coba pencarian video TikTok lewat sumber yang sama.
  let direct = [];
  let directOk = false;
  try {
    const d = await tikwm('feed/search', { keyword: query, count: 12, cursor: 0 }, 7000);
    const vids = (d && (d.videos || d.data)) || [];
    direct = (Array.isArray(vids) ? vids : []).map(toItem).filter((x) => x.id);
    directOk = direct.length > 0;
  } catch {
    directOk = false;
  }

  // 2) Saring indeks template yang tersimpan di cache (music_info + judul).
  const idx = await musicIndex();
  const matched = idx.items.filter((it) => {
    const hay = (it.music.title + ' ' + it.title + ' ' + it.music.author).toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });

  const seen = new Set();
  const items = [];
  for (const it of [...direct, ...matched]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    items.push(it);
  }

  return {
    ok: true,
    q: query,
    directOk,
    indexCount: idx.items.length,
    items: items.slice(0, 24),
    songs: idx.songs,
  };
}

async function songSuggest() {
  const idx = await musicIndex();
  return { ok: true, indexCount: idx.items.length, songs: idx.songs };
}

/* ---------------------------------- unduh --------------------------------- */

// Video kurasi yang komentar/deskripsinya terbukti memuat link preset (dicek 30 Des 2026).
const UNDUH_SEEDS = [
  'https://www.tiktok.com/@raficikeww/video/7610446370318617876',
  'https://www.tiktok.com/@set_preset168/video/7698230758531452161',
  'https://www.tiktok.com/@hirosekai/video/7521429383085706501',
];

async function unduhList() {
  const groups = [];
  for (const seed of UNDUH_SEEDS) {
    try {
      const r = await findPresets(seed);
      if (r && r.presets && r.presets.length) groups.push({ video: r.video, presets: r.presets, scan: r.scan });
    } catch {
      /* satu video gagal tidak menggagalkan daftar */
    }
  }
  if (!groups.length) throw new ApiError(502, 'UPSTREAM_EMPTY', 'Belum ada preset yang bisa ditampilkan sekarang. Coba lagi sebentar.');
  const links = groups.reduce((n, g) => n + g.presets.length, 0);
  return { ok: true, groups, links };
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
    return jsonResponse({ ok: false, error: err.code, message: err.message }, { status: err.status });
  }
  return jsonResponse({ ok: false, error: 'INTERNAL', message: 'Terjadi galat di server.' }, { status: 500 });
}

// Pembatas laju sederhana per isolate (best effort, bukan pengganti WAF).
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

async function handle(request, ctx) {
  const url = new URL(request.url);
  const params = url.searchParams;
  const action = String(params.get('action') || 'health').toLowerCase();

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
  }
  if (request.method !== 'GET') return jsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED', message: 'Gunakan GET.' }, { status: 405 });

  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  const maxPerMin = action === 'find' ? 30 : 60;
  if (limited(ip, maxPerMin)) {
    return jsonResponse({ ok: false, error: 'RATE_LIMITED', message: 'Terlalu banyak permintaan. Tunggu sekitar satu menit lalu coba lagi.' }, { status: 429 });
  }

  const cacheable = action === 'find' || action === 'template' || action === 'song' || action === 'songs' || action === 'unduh';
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
      try {
        await tikwm('challenge/info', { challenge_name: 'alightmotion' }, 6000);
        body.upstream = { reachable: true, ms: Date.now() - t0 };
      } catch (e) {
        body.upstream = { reachable: false, ms: Date.now() - t0, error: e instanceof UpstreamError ? e.kind : 'unknown' };
      }
      status = 200;
    } else if (action === 'find') {
      body = await findPresets(params.get('url') || '');
      maxAge = 600;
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
    } else if (action === 'unduh') {
      body = await unduhList();
      maxAge = 21600;
      okBody = true;
    } else {
      throw new ApiError(400, 'BAD_ACTION', 'Aksi tidak dikenal. Pakai find, template, song, songs, unduh, atau health.');
    }
  } catch (e) {
    const res = errorResponse(e);
    return res;
  }

  const res = jsonResponse(body, { status, maxAge, cacheable: okBody && !!cacheReq });
  if (okBody && cacheReq && cache) {
    const toCache = res.clone();
    try {
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(cache.put(cacheReq, toCache));
      else await cache.put(cacheReq, toCache);
    } catch {
      /* cache bersifat opsional */
    }
  }
  if (cache) res.headers.set('X-AM-Cache', 'MISS');
  return res;
}

export async function onRequest(ctx) {
  return handle(ctx.request, ctx);
}
