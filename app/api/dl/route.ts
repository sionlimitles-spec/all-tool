import { onRequestGet } from '../../../functions/api/dl.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return onRequestGet({ request });
}
