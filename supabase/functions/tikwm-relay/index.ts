// Relay TikWM untuk All Tool (Supabase Edge Function).
// Hanya meneruskan GET ke https://www.tikwm.com/api/* . Tanpa penyimpanan data.
// Kunci relay: secret Supabase TIKWM_RELAY_KEY, dikirim lewat header x-relay-key.
// Deploy: supabase functions deploy tikwm-relay --no-verify-jwt (atau lewat dashboard).

const RELAY_KEY = Deno.env.get("TIKWM_RELAY_KEY") || "";
const ALLOWED_HOST = "www.tikwm.com";
const ALLOWED_PATH = "/api/";
const TIMEOUT_MS = 9000;
const MAX_BYTES = 3000000;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Relay-Key, Authorization, apikey",
};

function json(status: number, body: unknown, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS, ...extra },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return json(405, { ok: false, error: "METHOD_NOT_ALLOWED" });

  const u = new URL(req.url);
  const key = req.headers.get("x-relay-key") || u.searchParams.get("k") || "";
  if (!RELAY_KEY || key !== RELAY_KEY) return json(401, { ok: false, error: "UNAUTHORIZED" });

  let target: URL;
  try {
    target = new URL(u.searchParams.get("u") || "");
  } catch {
    return json(400, { ok: false, error: "BAD_TARGET" });
  }
  if (
    target.protocol !== "https:" ||
    target.hostname !== ALLOWED_HOST ||
    target.port !== "" ||
    target.username ||
    target.password
  ) {
    return json(403, { ok: false, error: "FORBIDDEN_TARGET" });
  }
  if (!target.pathname.startsWith(ALLOWED_PATH) || target.pathname.includes("..")) {
    return json(403, { ok: false, error: "FORBIDDEN_PATH" });
  }
  if (!/^\/api\/([a-z0-9_\-/]*)?$/i.test(target.pathname)) {
    return json(403, { ok: false, error: "FORBIDDEN_PATH" });
  }

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(target.toString(), {
      method: "GET",
      signal: ctl.signal,
      redirect: "manual",
      headers: {
        "User-Agent": UA,
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
        Referer: "https://www.tikwm.com/",
      },
    });
    if (res.status >= 300 && res.status < 400) return json(502, { ok: false, error: "UPSTREAM_REDIRECT" });
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return json(502, { ok: false, error: "UPSTREAM_TOO_LARGE" });
    const text = new TextDecoder().decode(buf);
    return new Response(text, {
      status: res.status || 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Relay": "tikwm",
        ...CORS,
      },
    });
  } catch (e) {
    const aborted = !!e && (e as Error).name === "AbortError";
    return json(aborted ? 504 : 502, { ok: false, error: aborted ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNREACHABLE" });
  } finally {
    clearTimeout(timer);
  }
});
