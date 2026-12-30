// Sementara: probe sumber dari jaringan Cloudflare. Akan dihapus.
const V = 'https://www.tiktok.com/@bayfprst/video/7696414248796294421';
const AID = '7696414248796294421';
const TW = 'https://www.tikwm.com/api/challenge/info?challenge_name=alightmotion';
const enc = encodeURIComponent;
const CHROME = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none', 'upgrade-insecure-requests': '1',
};
const MOB = { ...CHROME, 'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'sec-ch-ua-mobile': '?1' };
const APP = { 'User-Agent': 'com.ss.android.ugc.trill/2613 (Linux; U; Android 10; en_US; Pixel 4; Build/QQ3A.200805.001; Cronet/TTNetVersion:5f9540e1 2020-10-14 QuicVersion:8c60b5a7 2020-09-24)', 'Accept': 'application/json' };
const T = {
  tt_page: [V, { headers: CHROME }],
  tt_page_mob: [V, { headers: MOB }],
  tt_m: ['https://m.tiktok.com/v/' + AID + '.html', { headers: MOB }],
  tt_embed: ['https://www.tiktok.com/embed/v2/' + AID, { headers: CHROME }],
  tt_embed_mob: ['https://www.tiktok.com/embed/' + AID, { headers: MOB }],
  cmt_useast1a: ['https://api16-normal-c-useast1a.tiktokv.com/aweme/v1/comment/list/?aweme_id=' + AID + '&count=50&cursor=0&device_platform=android&aid=1233', { headers: APP }],
  cmt_useast2a: ['https://api22-normal-c-useast2a.tiktokv.com/aweme/v1/comment/list/?aweme_id=' + AID + '&count=50&cursor=0&device_platform=android&aid=1233', { headers: APP }],
  cmt_eu: ['https://api16-normal-c-useast2a.tiktokv.com/aweme/v1/comment/list/?aweme_id=' + AID + '&count=50&cursor=0&device_platform=android&aid=1233', { headers: APP }],
  feed_useast1a: ['https://api16-normal-c-useast1a.tiktokv.com/aweme/v1/feed/?aweme_id=' + AID + '&device_platform=android&aid=1233', { headers: APP }],
  goog_tikwm: ['https://www-tikwm-com.translate.goog/api/challenge/info?challenge_name=alightmotion&_x_tr_sl=auto&_x_tr_tl=id&_x_tr_hl=id', {}],
  goog_oembed: ['https://www-tiktok-com.translate.goog/oembed?url=' + enc(V) + '&_x_tr_sl=auto&_x_tr_tl=id&_x_tr_hl=id', {}],
  allorigins_30: ['https://api.allorigins.win/raw?url=' + enc(TW), {}],
  whateverorigin: ['https://whateverorigin.org/get?url=' + enc(TW), {}],
  thingproxy: ['https://thingproxy.freeboard.io/fetch/' + TW, {}],
  cors_eu: ['https://cors.eu.org/' + TW, {}],
  yacdn: ['https://yacdn.org/proxy/' + TW, {}],
  urlreq: ['https://urlreq.appspot.com/req?method=GET&url=' + enc(TW), {}],
  microlink: ['https://api.microlink.io/?url=' + enc(V), {}],
  noembed: ['https://noembed.com/embed?url=' + enc(V), {}],
  douyinwtf: ['https://douyin.wtf/api/hybrid/video_data?url=' + enc(V), {}],
  codetabs_slash: ['https://api.codetabs.com/v1/proxy/?quest=' + enc(TW), {}],
};

async function probe(url, opts = {}, timeout = 25000) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal, redirect: 'follow', headers: { ...(opts.headers || {}) } });
    const text = await r.text();
    return { status: r.status, ct: (r.headers.get('content-type') || '').slice(0, 22), len: text.length, ms: Date.now() - t0, head: text.slice(0, 150).replace(/\s+/g, ' ') };
  } catch (e) {
    return { err: String((e && e.name) || e) + ': ' + String((e && e.message) || '').slice(0, 60), ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest({ request }) {
  const u = new URL(request.url);
  const k = u.searchParams.get('k');
  if (k !== 'all') {
    if (!T[k]) return Response.json({ ok: false, keys: Object.keys(T) });
    const [url, opts] = T[k];
    return Response.json({ ok: true, k, r: await probe(url, opts) });
  }
  const out = {};
  const keys = Object.keys(T);
  for (let i = 0; i < keys.length; i += 8) {
    const batch = keys.slice(i, i + 8);
    const rs = await Promise.all(batch.map((kk) => probe(T[kk][0], T[kk][1])));
    batch.forEach((kk, j) => (out[kk] = rs[j]));
  }
  return Response.json({ ok: true, out }, { headers: { 'Cache-Control': 'no-store' } });
}
