// Sementara: probe API komentar TikTok dari CF. Akan dihapus.
const V = 'https://www.tiktok.com/@bayfprst/video/7696414248796294421';
const AID = '7696414248796294421';
const CHROME = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none', 'upgrade-insecure-requests': '1',
};
const brief = (s) => s.slice(0, 180).replace(/\s+/g, ' ');
export async function onRequest({ request }) {
  const out = {};
  const r1 = await fetch(V, { headers: CHROME });
  const html = await r1.text();
  const sc = r1.headers.getSetCookie ? r1.headers.getSetCookie() : [];
  out.page = { status: r1.status, len: html.length, cookies: sc.map((c) => c.split('=')[0]) };
  const cookie = sc.map((c) => c.split(';')[0]).join('; ');
  const api = 'https://www.tiktok.com/api/comment/list/?aweme_id=' + AID + '&count=20&cursor=0&aid=1988&app_language=en&app_name=tiktok_web&device_platform=web_pc&region=US';
  const tryC = async (name, headers) => {
    try {
      const r = await fetch(api, { headers, redirect: 'follow' });
      const t = await r.text();
      out[name] = { status: r.status, len: t.length, head: brief(t) };
    } catch (e) { out[name] = { err: String(e).slice(0, 80) }; }
  };
  await tryC('api_noCookie', { ...CHROME, Accept: 'application/json, text/plain, */*', Referer: V, 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin' });
  await tryC('api_cookie', { ...CHROME, Accept: 'application/json, text/plain, */*', Referer: V, Cookie: cookie, 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin' });
  // halaman mobile
  try {
    const r2 = await fetch('https://m.tiktok.com/v/' + AID + '.html', { headers: { ...CHROME, 'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } });
    const t2 = await r2.text();
    out.mobile = { status: r2.status, len: t2.length, cid: (t2.match(/"cid"/g) || []).length, commentList: t2.includes('"comments":[') };
  } catch (e) { out.mobile = { err: String(e).slice(0, 60) }; }
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
