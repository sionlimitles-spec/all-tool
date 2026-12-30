// Bangun data statis cadangan (src/data/seed.json) dari TikWM.
// Jalankan: node scripts/build-seed.mjs   (butuh akses internet ke tikwm.com)
import fs from 'node:fs';
import { KNOWN_IDS, TAG_GROUPS, TEMPLATE_CATS, buildTemplateResult } from '../src/lib/amfind.js';

const TIKWM = 'https://www.tikwm.com/api/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, params) {
  const u = new URL(TIKWM + path);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, String(v));
  await sleep(1100);
  const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } });
  const j = await r.json();
  if (j.code !== 0) throw new Error(path + ': ' + j.msg);
  return j.data;
}

const cats = {};
for (const cat of TEMPLATE_CATS) {
  const raw = [];
  for (const tag of TAG_GROUPS[cat.id]) {
    const id = KNOWN_IDS[tag];
    if (!id) continue;
    try {
      const d = await get('challenge/posts', { challenge_id: id, count: 30, cursor: 0 });
      for (const v of d.videos || []) raw.push(v);
      console.log(cat.id, tag, (d.videos || []).length);
    } catch (e) {
      console.log(cat.id, tag, 'ERR', String(e).slice(0, 80));
    }
  }
  const out = buildTemplateResult(cat.id, raw, 12);
  cats[cat.id] = out.items;
}

const seed = { builtAt: new Date().toISOString(), cats };
fs.writeFileSync(new URL('../src/data/seed.json', import.meta.url), JSON.stringify(seed));
console.log('items:', Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, v.length])), 'bytes:', fs.statSync(new URL('../src/data/seed.json', import.meta.url)).size);
