// Sementara: probe sumber dari jaringan Cloudflare. Akan dihapus.
const VID = 'https://www.tiktok.com/@bayfprst/video/7696414248796294421';
const TW = 'https://www.tikwm.com/api/challenge/info?challenge_name=alightmotion';
const enc = encodeURIComponent;
const T = {
  tikwm_www: TW,
  tikwm_nowww: 'https://tikwm.com/api/challenge/info?challenge_name=alightmotion',
  tikwm_post: TW,
  allorigins_raw: 'https://api.allorigins.win/raw?url=' + enc(TW),
  allorigins_get: 'https://api.allorigins.win/get?url=' + enc(TW),
  codetabs: 'https://api.codetabs.com/v1/proxy?quest=' + enc(TW),
  corsproxy_io: 'https://corsproxy.io/?url=' + enc(TW),
  cors_lol: 'https://api.cors.lol/?url=' + enc(TW),
  jina: 'https://r.jina.ai/' + TW,
  oembed: 'https://www.tiktok.com/oembed?url=' + enc(VID),
  tt_comments: 'https://www.tiktok.com/api/comment/list/?aweme_id=7696414248796294421&count=20&cursor=0',
  tt_embed: 'https://www.tiktok.com/embed/v2/7696414248796294421',
  tiklydown: 'https://api.tiklydown.eu.org/api/download?url=' + enc(VID),
  allorigins_oembed: 'https://api.allorigins.win/raw?url=' + enc('https://www.tiktok.com/oembed?url=' + enc(VID)),
  codetabs_oembed: 'https://api.codetabs.com/v1/proxy?quest=' + enc('https://www.tiktok.com/oembed?url=' + enc(VID)),
  allorigins_tw_find: 'https://api.allorigins.win/raw?url=' + enc('https://www.tikwm.com/api/?url=' + enc(VID)),
  codetabs_tw_find: 'https://api.codetabs.com/v1/proxy?quest=' + enc('https://www.tikwm.com/api/?url=' + enc(VID)),
  allorigins_tw_feed: 'https://api.allorigins.win/raw?url=' + enc('https://www.tikwm.com/api/challenge/posts?challenge_id=1605315153183749&count=6'),
  codetabs_tw_feed: 'https://api.codetabs.com/v1/proxy?quest=' + enc('https://www.tikwm.com/api/challenge/posts?challenge_id=1605315153183749&count=6'),
};

async function probe(url, opts = {}) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, {
      ...opts,
      signal: ctl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
        ...(opts.headers || {}),
      },
      redirect: 'follow',
    });
    const text = await r.text();
    return { status: r.status, ct: (r.headers.get('content-type') || '').slice(0, 30), len: text.length, ms: Date.now() - t0, head: text.slice(0, 160).replace(/\s+/g, ' ') };
  } catch (e) {
    return { err: String((e && e.name) || e) + ': ' + String((e && e.message) || '').slice(0, 80), ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest({ request }) {
  const u = new URL(request.url);
  const k = u.searchParams.get('k');
  if (k !== 'all') {
    if (!T[k]) return Response.json({ ok: false, keys: Object.keys(T) });
    return Response.json({ ok: true, k, r: await probe(T[k]) });
  }
  const out = {};
  const keys = Object.keys(T);
  for (let i = 0; i < keys.length; i += 6) {
    const batch = keys.slice(i, i + 6);
    const rs = await Promise.all(batch.map((kk) => probe(T[kk])));
    batch.forEach((kk, j) => (out[kk] = rs[j]));
  }
  return Response.json({ ok: true, out }, { headers: { 'Cache-Control': 'no-store' } });
}
