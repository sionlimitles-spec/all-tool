// Sementara: probe relay publik dari CF. Akan dihapus.
const TW = 'https://www.tikwm.com/api/challenge/info?challenge_name=alightmotion';
const enc = encodeURIComponent;
const T = {
  whateverorigin_o: ['https://whateverorigin.org/get?url=' + enc(TW), { headers: { Origin: 'https://all-tool-jbm.pages.dev' } }],
  isogit: ['https://cors.isomorphic-git.org/' + TW, {}],
  corsfix: ['https://proxy.corsfix.com/?' + TW, {}],
  corsproxy_org: ['https://corsproxy.org/?' + enc(TW), {}],
  htmldriven: ['https://cors-proxy.htmldriven.com/?url=' + enc(TW), {}],
  bridged: ['https://cors.bridged.cc/' + TW, {}],
  jsonp_afeld: ['https://jsonp.afeld.me/?url=' + enc(TW), {}],
  codetabs_again: ['https://api.codetabs.com/v1/proxy?quest=' + enc(TW), {}],
  google_gts: ['https://tikwm-com.translate.goog/api/challenge/info?challenge_name=alightmotion&_x_tr_sl=auto&_x_tr_tl=en&_x_tr_hl=en', {}],
  allorigins_alt: ['https://api.allorigins.win/raw?url=' + enc(TW), { headers: { 'x-requested-with': 'XMLHttpRequest' } }],
  corsanywhere: ['https://cors-anywhere.herokuapp.com/' + TW, {}],
  proxy_cors_sh: ['https://proxy.cors.sh/' + TW, {}],
  thingproxy2: ['https://thingproxy.freeboard.io/fetch/' + TW, {}],
  // API TikTok lain (metadata/komentar)
  tikdown: ['https://tikdown.org/getAjax?url=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  lovetik: ['https://lovetik.com/api/ajax/search?query=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  tikmate: ['https://api.tikmate.app/api/lookup?url=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  snapany: ['https://api.snapany.com/v1/extract?link=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  tiklydown2: ['https://api.tiklydown.eu.org/api/download?url=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  douyinwtf2: ['https://douyin.wtf/api?url=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  tikvip: ['https://api.tikvip.io/api?url=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421'), {}],
  tiktokio: ['https://tiktokio.com/api/v1/tk-holder/?url=' + enc('https://www.tiktok.com/@bayfprst/video/7696414248796294421') + '&prefix=tiktokio.com', {}],
};
async function probe(url, opts = {}, timeout = 15000) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal, redirect: 'follow' });
    const text = await r.text();
    return { status: r.status, ct: (r.headers.get('content-type') || '').slice(0, 22), len: text.length, ms: Date.now() - t0, head: text.slice(0, 130).replace(/\s+/g, ' ') };
  } catch (e) {
    return { err: String((e && e.name) || e) + ': ' + String((e && e.message) || '').slice(0, 50), ms: Date.now() - t0 };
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
    return Response.json({ ok: true, k, r: await probe(url, opts) }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const out = {};
  const keys = Object.keys(T);
  for (let i = 0; i < keys.length; i += 10) {
    const batch = keys.slice(i, i + 10);
    const rs = await Promise.all(batch.map((kk) => probe(T[kk][0], T[kk][1])));
    batch.forEach((kk, j) => (out[kk] = rs[j]));
  }
  return Response.json({ ok: true, out }, { headers: { 'Cache-Control': 'no-store' } });
}
