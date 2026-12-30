import { sbRest } from './sb';

// Cache bersama di Supabase (tabel api_cache). Baca publik hanya untuk baris yang belum kedaluwarsa,
// jadi baris basi hanya bisa dibaca lewat service key di server untuk fallback.
export type CacheHit = { payload: unknown; fresh: boolean };

export async function cacheRead(key: string): Promise<CacheHit | null> {
  const k = encodeURIComponent(key);
  const r = await sbRest('api_cache?key=eq.' + k + '&select=payload,expires_at', { key: 'service' });
  if (!r.ok || !Array.isArray(r.data) || !r.data.length) return null;
  const row = r.data[0] as { payload: unknown; expires_at: string };
  return { payload: row.payload, fresh: new Date(row.expires_at).getTime() > Date.now() };
}

export async function cacheWrite(key: string, payload: unknown, ttlSec: number): Promise<void> {
  const expires = new Date(Date.now() + ttlSec * 1000).toISOString();
  await sbRest('api_cache?on_conflict=key', {
    method: 'POST',
    key: 'service',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key, payload, fetched_at: new Date().toISOString(), expires_at: expires },
    timeoutMs: 4000,
  });
}
