// Sementara: inspeksi halaman TikTok dari jaringan Cloudflare. Akan dihapus.
const V = 'https://www.tiktok.com/@bayfprst/video/7696414248796294421';
const CHROME = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none', 'upgrade-insecure-requests': '1',
};
function count(h, n) { let c = 0, i = 0; for (;;) { i = h.indexOf(n, i); if (i < 0) break; c++; i += n.length; } return c; }
export async function onRequest({ request }) {
  const u = new URL(request.url);
  const target = u.searchParams.get('v') || V;
  const r = await fetch(target, { headers: CHROME, redirect: 'follow' });
  const html = await r.text();
  const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([\s\S]*?)<\/script>/);
  let info = { status: r.status, len: html.length, hasUni: !!m };
  if (m) {
    try {
      const j = JSON.parse(m[1]);
      const ds = j.__DEFAULT_SCOPE__ || {};
      info.scopeKeys = Object.keys(ds);
      const item = ds['webapp.video-detail'] || {};
      info.vdKeys = Object.keys(item);
      const is = item.itemInfo && item.itemInfo.itemStruct;
      if (is) { info.desc = String(is.desc || '').slice(0, 200); info.commentCount = is.stats && is.stats.commentCount; info.commentsInItem = Array.isArray(is.comments) ? is.comments.length : typeof is.comments; }
      info.hasCommentList = JSON.stringify(ds['webapp.video-detail'] || {}).includes('"comments":[');
      info.shareMeta = ds['webapp.share-meta'] ? Object.keys(ds['webapp.share-meta']) : null;
    } catch (e) { info.parseErr = String(e).slice(0, 80); }
  }
  info.counts = { comment: count(html, 'comment'), cid: count(html, '"cid"'), text: count(html, '"text":"'), aweme: count(html, 'aweme_id') };
  return Response.json(info, { headers: { 'Cache-Control': 'no-store' } });
}
