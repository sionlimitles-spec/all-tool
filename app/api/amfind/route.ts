import { onRequest } from '../../../functions/api/amfind.js';
import { cfEnv, cfWaitUntil } from '@/lib/server/cf';
import { cacheRead, cacheWrite } from '@/lib/server/cache';
import { templateFromDb } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

function jsonOut(payload: unknown, status: number, tag: string): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-AM-Source': tag },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const action = String(url.searchParams.get('action') || 'health').toLowerCase();
  const waitUntil = await cfWaitUntil();
  const env = await cfEnv();

  const cacheKey =
    action === 'find'
      ? 'amfind:find:' + String(url.searchParams.get('id') || url.searchParams.get('url') || '').slice(0, 160)
      : action === 'template'
        ? 'amfind:template:' + String(url.searchParams.get('cat') || 'populer').slice(0, 16)
        : '';

  let stale: unknown = null;
  if (cacheKey) {
    const hit = await cacheRead(cacheKey);
    if (hit && hit.fresh) return jsonOut(hit.payload, 200, 'sb-hit');
    if (hit) stale = hit.payload;
  }

  const res = await onRequest({ request, waitUntil, env });
  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.clone().json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (res.ok && body && body.ok) {
    if (cacheKey) waitUntil(cacheWrite(cacheKey, body, action === 'find' ? 600 : 900));
    return jsonOut(body, 200, 'live');
  }

  if (action === 'template') {
    // Sumber TikTok sedang limit: layani dari data kurasi Supabase supaya daftar tetap terisi.
    const db = await templateFromDb(String(url.searchParams.get('cat') || 'populer'));
    if (db.items.length) return jsonOut(db, 200, 'supabase');
  }
  if (action === 'find' && stale) return jsonOut(stale, 200, 'sb-stale');

  if (body && typeof body === 'object') {
    return jsonOut(body, res.status || 502, 'live');
  }
  return res;
}
