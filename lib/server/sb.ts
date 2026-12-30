// Klien REST Supabase tipis untuk server (route handler + server component).
// Kunci dibaca dari environment Worker: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY.

type SbCfg = { url: string; anon: string; service: string };
let cached: SbCfg | null = null;

export async function sbCfg(): Promise<SbCfg> {
  if (cached) return cached;
  let env: Record<string, unknown> = {};
  try {
    const mod = await import('@opennextjs/cloudflare');
    const c = (await mod.getCloudflareContext({ async: true })) as unknown as { env?: Record<string, unknown> };
    env = c?.env || {};
  } catch {
    /* bukan di Workers */
  }
  const pick = (k: string) => String(env[k] || process.env[k] || '').trim();
  cached = {
    url: pick('SUPABASE_URL').replace(/\/+$/, ''),
    anon: pick('SUPABASE_ANON_KEY'),
    service: pick('SUPABASE_SERVICE_KEY'),
  };
  return cached;
}

type RestOpts = { method?: string; body?: unknown; key?: 'anon' | 'service'; prefer?: string; timeoutMs?: number };

export async function sbRest(path: string, opts: RestOpts = {}): Promise<{ ok: boolean; status: number; data: unknown }> {
  const cfg = await sbCfg();
  const key = opts.key === 'service' ? cfg.service || cfg.anon : cfg.anon;
  if (!cfg.url || !key) return { ok: false, status: 0, data: null };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs || 6000);
  try {
    const headers: Record<string, string> = { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.prefer) headers.Prefer = opts.prefer;
    const res = await fetch(cfg.url + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctl.signal,
      cache: 'no-store',
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function sbSelect<T = unknown>(path: string): Promise<T[] | null> {
  const r = await sbRest(path);
  return r.ok && Array.isArray(r.data) ? (r.data as T[]) : null;
}

export async function sbRpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  const r = await sbRest('rpc/' + fn, { method: 'POST', body: args || {} });
  return r.ok ? (r.data as T) : null;
}
