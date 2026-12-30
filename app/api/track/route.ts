import { cfWaitUntil } from '@/lib/server/cf';
import { sbRest } from '@/lib/server/sb';

export const dynamic = 'force-dynamic';

// Catatan pemakaian anonim: hanya nama alat, aksi, dan hasil. Tanpa IP, tanpa identitas.
export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text.length > 1200) return new Response(null, { status: 413 });
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const tool = String(body.t || '').replace(/[^a-z0-9-]/gi, '').slice(0, 24);
  const action = String(body.a || '').replace(/[^a-z0-9-]/gi, '').slice(0, 24);
  if (!tool || !action) return Response.json({ ok: false }, { status: 400 });
  const row = {
    tool,
    action,
    platform: String(body.p || '').replace(/[^a-z0-9]/gi, '').slice(0, 20) || null,
    ok: typeof body.ok === 'boolean' ? body.ok : null,
    ms: Number.isFinite(Number(body.ms)) ? Math.max(0, Math.min(600000, Math.round(Number(body.ms)))) : null,
    ref: String(body.r || '').replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 64) || null,
  };
  const waitUntil = await cfWaitUntil();
  waitUntil(sbRest('tool_events', { method: 'POST', body: row, prefer: 'return=minimal', timeoutMs: 4000 }));
  return Response.json({ ok: true });
}
