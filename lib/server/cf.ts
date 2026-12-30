// Akses aman ke konteks Cloudflare (OpenNext). Di luar Workers (next dev) jatuh ke no-op.
export async function cfWaitUntil(): Promise<(p: Promise<unknown>) => void> {
  try {
    const mod = await import('@opennextjs/cloudflare');
    const c = (await mod.getCloudflareContext({ async: true })) as { ctx?: { waitUntil?: (p: Promise<unknown>) => void } };
    return (p: Promise<unknown>) => {
      try {
        if (c && c.ctx && typeof c.ctx.waitUntil === 'function') c.ctx.waitUntil(p);
        else void p.catch(() => {});
      } catch {
        /* abaikan */
      }
    };
  } catch {
    return (p: Promise<unknown>) => {
      void p.catch(() => {});
    };
  }
}

export async function cfEnv(): Promise<Record<string, unknown>> {
  try {
    const mod = await import('@opennextjs/cloudflare');
    const c = (await mod.getCloudflareContext({ async: true })) as unknown as { env?: Record<string, unknown> };
    return c?.env || {};
  } catch {
    return {};
  }
}
