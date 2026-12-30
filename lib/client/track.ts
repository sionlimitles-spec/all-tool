// Catatan pemakaian anonim (tanpa identitas). Gagal diam-diam supaya tak mengganggu pengguna.
export function track(tool: string, action: string, extra: { p?: string; ok?: boolean; ms?: number; r?: string } = {}) {
  if (typeof window === 'undefined') return;
  try {
    const body = JSON.stringify({ t: tool, a: action, ...extra });
    if (typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }));
    } else {
      void fetch('/api/track', { method: 'POST', body, keepalive: true }).catch(() => {});
    }
  } catch {
    /* abaikan */
  }
}
