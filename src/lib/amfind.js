// Inti AM Finder: fungsi murni yang dipakai bersama oleh Pages Function (server)
// dan browser (jalur cadangan saat server tidak bisa menjangkau TikWM).

export const TIKWM = 'https://www.tikwm.com/api/';

// ID hashtag stabil (dicek 30 Des 2026 lewat /api/challenge/info).
export const KNOWN_IDS = {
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

export const TAG_GROUPS = {
  populer: ['alightmotion', 'alightmotionpreset'],
  xml: ['alightmotionxml', 'alightxml'],
  '5mb': ['presetdibawah5mb', 'preset5mb', 'alightmotion5mb'],
  tutorial: ['alightmotiontutorial', 'tutorialalightmotion', 'alightmotiontips'],
  trend: ['alightmotionedit', 'alightmotiontrend'],
};

export const TEMPLATE_CATS = [
  { id: 'populer', label: 'Populer' },
  { id: 'xml', label: 'XML' },
  { id: '5mb', label: '5 MB' },
  { id: 'tutorial', label: 'Tutorial' },
  { id: 'trend', label: 'Trend' },
];

export const INDEX_TAGS = ['alightmotion', 'presetalightmotion', 'alightmotionedit'];

/* ----------------------------- url + preset ------------------------------ */

const TIKTOK_HOST = /(^|\.)tiktok\.com$/i;

export function normalizeTiktokUrl(raw) {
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

// Tautan yang biasa dibagikan di TikTok: share page Alight Motion, shortlink
// alight.link, Google Drive, mirror file, dan tautan kanal/grup/kontak.
export const LINK_RE = /(?:https?:\/\/)?(?:(?:www\.|m\.)?alightcreative\.com\/am\/share\/[a-z]\/[A-Za-z0-9_-]+\/p\/[A-Za-z0-9_-]+|alight\.link\/[A-Za-z0-9_-]+|drive\.google\.com\/[A-Za-z0-9_\-./?=&%#+]+|sfile\.mobi\/[A-Za-z0-9_\-./?=&%#+]+|terabox\.com\/[A-Za-z0-9_\-./?=&%#+]+|t\.terabox\.com\/[A-Za-z0-9_\-./?=&%#+]+|1024terabox\.com\/[A-Za-z0-9_\-./?=&%#+]+|mediafire\.com\/[A-Za-z0-9_\-./?=&%#+]+|mega\.nz\/[A-Za-z0-9_\-./?=&%#+]+|1drv\.ms\/[A-Za-z0-9_\-./?=&%#+]+|vi\.short\.cm\/[A-Za-z0-9_\-./?=&%#+]+|(?:www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]+|chat\.whatsapp\.com\/[A-Za-z0-9]+|wa\.me\/\d{6,}|t\.me\/[A-Za-z0-9_]+)/gi;

// Input Finder boleh tautan TikTok (panjang maupun pendek) atau ID video mentah.
export function parseFindInput(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s || s.length > 900) return null;
  if (/^\d{15,25}$/.test(s)) return { id: s };
  const url = normalizeTiktokUrl(s);
  if (url) {
    const m = url.match(/\/video\/(\d{15,25})/);
    return m ? { id: m[1], url } : { url };
  }
  const m = s.match(/tiktok\.com[^\s]*\/video\/(\d{15,25})/i);
  if (m) return { id: m[1] };
  return null;
}

export function cleanLink(raw) {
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
  [/^alightcreative\.com$/, 'alight', 'Alight Motion'],
  [/^alight\.link$/, 'alight', 'Link Alight'],
  [/^whatsapp\.com$/, 'channel', 'Saluran WA'],
  [/^chat\.whatsapp\.com$/, 'channel', 'Grup WA'],
  [/^wa\.me$/, 'channel', 'WhatsApp'],
  [/^t\.me$/, 'channel', 'Telegram'],
  [/^drive\.google\.com$/, 'drive', 'Google Drive'],
  [/(^|\.)terabox\.com$/, 'mirror', 'Terabox'],
  [/^sfile\.mobi$/, 'mirror', 'SFile'],
  [/^mediafire\.com$/, 'mirror', 'MediaFire'],
  [/^mega\.nz$/, 'mirror', 'MEGA'],
  [/^1drv\.ms$/, 'mirror', 'OneDrive'],
  [/^vi\.short\.cm$/, 'mirror', 'vi.short.cm'],
];

export function classify(link) {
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

// Halaman share Alight Motion: /am/share/u/<uid>/p/<pid>
export function isAlightShare(link) {
  return /^https:\/\/alightcreative\.com\/am\/share\/[a-z]\/[A-Za-z0-9_-]+\/p\/[A-Za-z0-9_-]+$/.test(String(link || ''));
}

// Kanal WhatsApp (bukan grup/kontak). Hanya ini yang tombolnya "Ambil file".
export function isChannelUrl(link) {
  return /^https:\/\/whatsapp\.com\/channel\/[A-Za-z0-9]+$/.test(String(link || ''));
}

// Gambar sampul preset hanya diterima dari penyimpanan resmi Alight Motion.
export function safePresetImage(u) {
  try {
    const x = new URL(String(u || ''));
    if (x.protocol !== 'https:' || x.hostname !== 'firebasestorage.googleapis.com') return '';
    return /^\/v0\/b\/alight-creative\.appspot\.com\//.test(x.pathname) ? x.toString() : '';
  } catch {
    return '';
  }
}

const TAG_5MB = /(5\s?mb|under\s?5|di\s?bawah\s?5|dibawah\s?5|≤\s?5|max\s?5|kurang\s?dari\s?5)/i;
const TAG_XML = /(\bxml\b|\.xml\b)/i;
const LABEL_ONLY = /^(?:preset(?:nya)?|link(?:nya)?|link\s+nya|saluran|channel|sumber|source|drive|file|download|unduh|here|disini|di\s?sini|khusus|tes|test)\b[\s\S]{0,4}$/i;
const TAG_ONLY = /^(?:5\s?mb|xml|preset|alight\s?motion|am)\b[\s\S]{0,4}$/i;

// Rapikan potongan teks di sekitar tautan menjadi catatan pendek yang enak dibaca.
function noteFrom(ctx) {
  const lines = String(ctx || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const keep = lines.filter((l) => !LABEL_ONLY.test(l) && !TAG_ONLY.test(l));
  const s = (keep.length ? keep : lines).join(' ');
  return s.replace(/^[\s\-–—:•|·]+|[\s\-–—:•|·]+$/g, '').trim().slice(0, 110).trim();
}

function linkMatches(line) {
  const re = new RegExp(LINK_RE.source, 'gi');
  const ms = [];
  let m;
  while ((m = re.exec(line)) !== null) {
    if (!m[0].length) {
      re.lastIndex += 1;
      continue;
    }
    ms.push({ raw: m[0], index: m.index, end: m.index + m[0].length });
  }
  return ms;
}

export function extractPresets(text, meta) {
  const found = [];
  if (!text || typeof text !== 'string') return found;
  const blocks = String(text).split(/\n\s*\n+/);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const per = lines.map((line) => ({ line, ms: linkMatches(line) }));
    for (let li = 0; li < per.length; li++) {
      const { line, ms } = per[li];
      if (!ms.length) continue;
      for (let k = 0; k < ms.length; k++) {
        const cur = ms[k];
        let ctx;
        if (ms.length === 1) {
          // Satu tautan di baris ini: pakai teks baris itu; kalau kosong, ambil baris tetangga.
          ctx = line.slice(0, cur.index) + ' ' + line.slice(cur.end);
          if (ctx.replace(/\s+/g, '').length < 8) {
            const around = [];
            for (let j = li - 1; j >= Math.max(0, li - 2); j--) {
              if (per[j].ms.length) break;
              around.unshift(per[j].line);
            }
            for (let j = li + 1; j <= Math.min(per.length - 1, li + 2); j++) {
              if (per[j].ms.length) break;
              around.push(per[j].line);
            }
            if (around.length) ctx = around.join('\n') + '\n' + ctx;
          }
        } else {
          // Beberapa tautan dalam satu baris: isolasi teks di antara tautan tetangga.
          const from = k === 0 ? 0 : ms[k - 1].end;
          const to = k === ms.length - 1 ? line.length : ms[k + 1].index;
          ctx = line.slice(from, cur.index) + ' ' + line.slice(cur.end, to);
        }
        const link = cleanLink(cur.raw);
        if (!link) continue;
        const cls = classify(link);
        if (!cls) continue;
        const tags = [];
        if (TAG_XML.test(ctx) || /\.xml\b/i.test(link)) tags.push('XML');
        if (TAG_5MB.test(ctx) || /5mb/i.test(link)) tags.push('5MB');
        found.push({
          url: link,
          kind: cls.kind,
          label: cls.label,
          tags,
          note: noteFrom(ctx),
          from: meta.from,
          fromLabel: meta.fromLabel,
          author: meta.author || null,
          likes: meta.likes == null ? null : meta.likes,
          time: meta.time || null,
          rank: meta.rank || 0,
        });
      }
    }
  }
  return found;
}

// Apakah hasil find sudah memuat minimal satu tautan preset.
export function hasAnyPreset(d) {
  return !!(d && Array.isArray(d.presets) && d.presets.length > 0);
}

/* -------------------------------- items --------------------------------- */

export function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function compactTitle(t) {
  return String(t || '').replace(/\s+/g, ' ').trim();
}

export function canonicalUrl(authorUniqueId, videoId) {
  return 'https://www.tiktok.com/@' + (authorUniqueId || 'user') + '/video/' + videoId;
}

export function isTiktokCdn(u) {
  try {
    const h = new URL(u).hostname;
    return /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibytedtos\.com|byteimg\.com|tiktokv\.com)$/i.test(h);
  } catch {
    return false;
  }
}

export function safeImage(u) {
  return typeof u === 'string' && isTiktokCdn(u) ? u.replace(/^http:\/\//, 'https://') : '';
}

// URL video hanya diterima dari host CDN resmi TikTok.
export function safeVideo(u) {
  return typeof u === 'string' && /^https?:\/\//.test(u) && isTiktokCdn(u) ? u.replace(/^http:\/\//, 'https://') : '';
}

export function toItem(v) {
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

export function scoreVideo(v) {
  const likes = num(v.digg_count);
  const plays = num(v.play_count);
  const created = v.create_time != null ? num(v.create_time) : num(v.created);
  const ageDays = Math.max(0, (Date.now() / 1000 - created) / 86400);
  const fresh = Math.max(0.35, 1 - ageDays / 900);
  return (likes * 4 + plays * 0.12) * fresh;
}

export function deriveSongs(items) {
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

/* ------------------------------ result builders -------------------------- */

// Gabungkan video + komentar + balasan + bio menjadi hasil akhir find.
// comments/replies null berarti bagian itu tidak berhasil dibaca.
export function buildFindResult({ v, comments, replies, bio, ms, scan }) {
  const id = String(v.id || v.video_id || '');
  const au = v.author || {};
  const authorId = String(au.unique_id || '');
  const videoUrl = canonicalUrl(authorId, id);
  const authorName = authorId.toLowerCase();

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

  for (const c of comments || []) {
    const cAuthor = String((c.user || {}).unique_id || '').toLowerCase() === authorName;
    add(c.text || '', {
      from: cAuthor ? 'author' : 'comment',
      fromLabel: cAuthor ? 'Komentar kreator' : 'Komentar',
      rank: cAuthor ? 5 : 2,
      author: { unique_id: (c.user || {}).unique_id || '', nickname: (c.user || {}).nickname || '' },
      likes: num(c.digg_count), time: num(c.create_time),
    });
  }

  // Balasan dari kreator sendiri adalah sumber paling kuat (biasanya beliau yang menaruh link).
  for (const r of replies || []) {
    const rAuthor = String((r.user || {}).unique_id || '');
    const byAuthor = !!rAuthor && rAuthor.toLowerCase() === authorName;
    add(r.text || '', {
      from: byAuthor ? 'author-reply' : 'reply',
      fromLabel: byAuthor ? 'Balasan kreator' : 'Balasan komentar',
      rank: byAuthor ? 6 : 1,
      author: { unique_id: rAuthor, nickname: (r.user || {}).nickname || rAuthor },
      likes: num(r.digg_count), time: num(r.create_time),
    });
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
      music: {
        title: compactTitle((v.music_info || {}).title).slice(0, 120),
        author: compactTitle((v.music_info || {}).author).slice(0, 80),
        play: safeVideo((v.music_info || {}).play),
      },
    },
    presets: presets.map(({ rank, ...rest }) => rest),
    scan: {
      commentsRead: comments ? comments.length : 0,
      commentsTotal: scan && scan.commentsTotal != null ? scan.commentsTotal : comments ? comments.length : 0,
      repliesRead: replies ? replies.length : 0,
      replyThreads: scan && scan.replyThreads != null ? scan.replyThreads : 0,
      replyThreadsOk: scan && scan.replyThreadsOk != null ? scan.replyThreadsOk : 0,
      bioOk: !!bio,
      bioChecked: !!(scan && scan.bioChecked),
      commentsOk: comments != null,
      ms: ms || 0,
    },
  };
}

// Pilih thread balasan yang paling mungkin memuat tautan preset.
export function pickReplyTargets(comments, authorId) {
  const authorName = String(authorId || '').toLowerCase();
  const linkish = /(preset|link|drive|alight|xml|5mb|template|tutorial|unduh|download)/i;
  return (comments || [])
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
}

export function buildTemplateResult(cat, raw, limit = 18) {
  const map = new Map();
  for (const v of raw || []) {
    if (!v || v.is_ad || !v.video_id) continue;
    const id = String(v.video_id);
    if (!map.has(id)) map.set(id, v);
  }
  const all = [...map.values()];
  all.sort((a, b) => scoreVideo(b) - scoreVideo(a));
  const items = all.slice(0, limit).map(toItem);
  return { ok: true, cat, items, songs: deriveSongs(items), total: all.length };
}

export function tokensOf(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);
}

// Cocokkan judul lagu dengan kumpulan item (music.title / author / caption).
export function matchSongs(items, q) {
  const tokens = tokensOf(q);
  if (!tokens.length) return [];
  return (items || []).filter((it) => {
    const hay = ((it.music && it.music.title) || '') + ' ' + ((it.music && it.music.author) || '') + ' ' + (it.title || '');
    const low = hay.toLowerCase();
    return tokens.every((t) => low.includes(t));
  });
}

// Ambil video id dari tautan video TikTok biasa (dipakai untuk lookup cache).
export function tiktokVideoId(url) {
  const m = String(url || '').match(/\/video\/(\d{8,})/) || String(url || '').match(/[?&]vid=(\d{8,})/);
  return m ? m[1] : '';
}
