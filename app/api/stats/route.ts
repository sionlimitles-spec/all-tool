import { statsFromDb } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json({ ok: true, stats: await statsFromDb() });
}
