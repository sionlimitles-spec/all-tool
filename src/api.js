// Klien tipis untuk Pages Function /api/amfind.
const DEFAULT_TIMEOUT = 34000;

export async function api(action, params = {}, { signal } = {}) {
  const qs = new URLSearchParams({ action });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), DEFAULT_TIMEOUT);
  const relay = () => ctl.abort();
  if (signal) {
    if (signal.aborted) ctl.abort();
    else signal.addEventListener('abort', relay);
  }
  try {
    const res = await fetch('/api/amfind?' + qs.toString(), {
      signal: ctl.signal,
      headers: { Accept: 'application/json' },
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && data.message) || 'Server tidak menjawab dengan benar. Coba lagi.');
      err.code = (data && data.error) || 'HTTP_' + res.status;
      err.status = res.status;
      throw err;
    }
    return data;
  } catch (e) {
    if (e && e.name === 'AbortError') {
      const err = new Error(signal && signal.aborted ? 'Dibatalkan.' : 'Waktu tunggu habis. Coba lagi.');
      err.code = signal && signal.aborted ? 'ABORTED' : 'TIMEOUT';
      throw err;
    }
    if (e instanceof TypeError) {
      const err = new Error('Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.');
      err.code = 'NETWORK';
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', relay);
  }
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

export function isValidTiktokLink(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 600) return false;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    return /(^|\.)tiktok\.com$/i.test(u.hostname);
  } catch {
    return false;
  }
}
