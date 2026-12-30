// Pengenal tautan untuk tool Downloader. Dipakai bersama oleh UI (chip platform)
// dan Pages Function /api/downloader, jadi modul ini tidak boleh menyentuh DOM.

export const PLATFORMS = [
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'pinterest', label: 'Pinterest' },
  { id: 'douyin', label: 'Douyin' },
  { id: 'facebook', label: 'Facebook' },
];

const RULES = [
  { id: 'tiktok', test: (h) => h === 'tiktok.com' || h.endsWith('.tiktok.com') },
  { id: 'youtube', test: (h) => h === 'youtu.be' || h === 'youtube.com' || h.endsWith('.youtube.com') || h === 'youtube-nocookie.com' },
  { id: 'instagram', test: (h) => h === 'instagram.com' || h.endsWith('.instagram.com') || h === 'instagr.am' },
  { id: 'pinterest', test: (h) => h === 'pin.it' || /(^|\.)pinterest\.[a-z.]+$/.test(h) },
  { id: 'douyin', test: (h) => h === 'douyin.com' || h.endsWith('.douyin.com') || h === 'iesdouyin.com' || h.endsWith('.iesdouyin.com') },
  { id: 'facebook', test: (h) => h === 'fb.watch' || h === 'fb.com' || h === 'fb.me' || /(^|\.)facebook\.com$/.test(h) },
];

// Host yang selalu perlu diikuti redirect-nya sebelum dibaca.
export const SHORT_HOST = /(^|\.)(vm\.tiktok\.com|vt\.tiktok\.com|youtu\.be|pin\.it|v\.douyin\.com|fb\.watch|fb\.me|instagr\.am)$/;

export function platformLabel(id) {
  const p = PLATFORMS.find((x) => x.id === id);
  return p ? p.label : 'Media';
}

export function platformOfHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  const hit = RULES.find((r) => r.test(host));
  return hit ? hit.id : null;
}

// Terima tautan polos atau teks yang ikut membawa caption; ambil URL pertama di dalamnya.
export function extractHref(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  const direct = text.match(/https?:\/\/[^\s<>"']+/i);
  if (direct) return direct[0].replace(/[),.;!?]+$/, '');
  const bare = text.match(/\b((?:www\.|m\.)?(?:tiktok\.com|youtube\.com|youtu\.be|instagram\.com|instagr\.am|pinterest\.[a-z.]+|pin\.it|douyin\.com|iesdouyin\.com|facebook\.com|fb\.watch|fb\.me)\/[^\s<>"']*)/i);
  return bare ? bare[0].replace(/[),.;!?]+$/, '') : '';
}

export function parseLink(raw) {
  const href = extractHref(raw);
  if (!href) return null;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(href) ? href : 'https://' + href);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const platform = platformOfHost(host);
  if (!platform) return { href: u.toString(), host, platform: null };
  return { href: u.toString(), host, platform };
}

export function detectPlatform(raw) {
  const l = parseLink(raw);
  return l ? l.platform : null;
}

// Ukuran berkas untuk ditampilkan di chip format.
export function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v <= 0) return '';
  if (v < 1024 * 1024) return Math.max(1, Math.round(v / 1024)) + ' KB';
  if (v < 1024 * 1024 * 1024) return (v / (1024 * 1024)).toFixed(v < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',') + ' MB';
  return (v / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',') + ' GB';
}
