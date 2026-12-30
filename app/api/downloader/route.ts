import { onRequestGet } from '../../../functions/api/downloader.js';
import { cfWaitUntil } from '@/lib/server/cf';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const waitUntil = await cfWaitUntil();
  return onRequestGet({ request, waitUntil });
}
