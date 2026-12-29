// Uji UI ujung ke ujung via CDP (chromium headless), viewport 360x800.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8788/';
const OUT = process.env.SHOT_DIR || '/tmp/shots-app';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, '--user-data-dir=' + (process.env.TMPDIR || '/tmp') + '/cdp-app-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
await sleep(1600);
let wsUrl;
for (let i = 0; i < 25; i++) {
  try {
    const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = l.find((t) => t.type === 'page');
    if (p) { wsUrl = p.webSocketDebuggerUrl; break; }
  } catch {}
  await sleep(300);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errors.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE ' + m.params.args.map((a) => a.value || a.description).join(' ').slice(0, 300));
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('EVAL: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, 'base64')); console.log('shot', name); };
const waitFor = async (expr, ms = 30000, label = expr) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await ev(expr); if (v) return v; } catch {} await sleep(350); } throw new Error('TIMEOUT waiting: ' + label); };
const click = (sel, idx = 0) => ev(`(()=>{const n=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if(!n) return false; n.click(); return true;})()`);
const scrollTo = async (sel, block = 'start') => { await ev(`(()=>{const n=document.querySelector(${JSON.stringify(sel)}); if(n) n.scrollIntoView({block:${JSON.stringify(block)}}); return !!n;})()`); await sleep(350); };
const KEY = { Escape: 27, Tab: 9 };
const key = async (k, shift = false) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: KEY[k], nativeVirtualKeyCode: KEY[k], modifiers: shift ? 8 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEY[k], nativeVirtualKeyCode: KEY[k], modifiers: shift ? 8 : 0 }); };
const setInput = (sel, val) => ev(`(()=>{const i=document.querySelector(${JSON.stringify(sel)}); if(!i) return false; const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i, ${JSON.stringify(val)}); i.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`);

const audit = `(()=>{const out=[];const small=[];const vw=innerWidth;document.querySelectorAll('.app *, .sheet *').forEach(el=>{ if(el.closest('.chips')||el.closest('[aria-hidden="true"]'))return; const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden'||cs.position==='fixed')return; const r=el.getBoundingClientRect(); if(r.width===0||r.height===0)return; if(r.right>vw+0.6||r.left<-0.6) out.push('OUT '+el.tagName+'.'+(typeof el.className==='string'?el.className:'svg')+' L'+r.left.toFixed(1)+' R'+r.right.toFixed(1)); const tag=el.tagName; if((tag==='BUTTON'||tag==='A'||tag==='INPUT') && !el.closest('.skip') && (r.height<43.5||r.width<43.5)) small.push(tag+'.'+(typeof el.className==='string'?el.className:'')+' '+Math.round(r.width)+'x'+Math.round(r.height));}); return {out:out.slice(0,20), small:[...new Set(small)].slice(0,25), sw:document.documentElement.scrollWidth, iw:innerWidth, sh:document.documentElement.scrollHeight};})()`;

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: BASE });
await sleep(1200);
await shot('b1-home-loading');
console.log('AUDIT home-loading:', JSON.stringify(await ev(audit)));
await waitFor(`document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length > 0 || !!document.querySelector('.state-card--err')`, 30000, 'home feed');
await sleep(700);
await shot('b2-home');
console.log('home cards:', await ev(`document.querySelectorAll('.tgrid .tcard').length`), '| chips:', await ev(`[...document.querySelectorAll('.chips .chip')].map(e=>e.textContent).join(', ')`), '| song chips:', await ev(`[...document.querySelectorAll('.songpick .chip')].map(e=>e.textContent).join(', ')`));
console.log('AUDIT home:', JSON.stringify(await ev(audit)));
await ev(`window.scrollBy(0, 520); 1`); await sleep(500); await shot('b3-home-scroll');
await ev(`window.scrollTo(0,0); 1`); await sleep(200);

// Home: cari lagu
await ev(`(()=>{const c=document.querySelectorAll('.songpick .chip')[0]; if(c) c.click(); return !!c;})()`);
await sleep(600);
await shot('b4-song-loading');
console.log('AUDIT song-loading:', JSON.stringify(await ev(audit)));
await waitFor(`!!document.querySelector('.result .resultmeta') || !!document.querySelector('.result .state-card:not(.state-card--load)') || !!document.querySelector('.result .state-card--err')`, 40000, 'song result');
await sleep(600);
await shot('b5-song-result');
console.log('song search:', await ev(`(document.querySelector('.resultmeta')||document.querySelector('.state-title')||{}).textContent`), '| cards:', await ev(`document.querySelectorAll('.result .tcard').length`));
console.log('AUDIT song:', JSON.stringify(await ev(audit)));
await click('.res-actions .btn-ghost', 0);
await sleep(500);
console.log('back to feed:', await ev(`document.querySelectorAll('.tgrid .tcard').length`));

// Home: preview sheet
await click('.tgrid .tcard', 0);
await waitFor(`!!document.querySelector('.sheet')`, 6000, 'sheet');
await sleep(400);
await shot('b6-sheet-loading');
console.log('play button present:', await ev(`!!document.querySelector('.sheet .pv-playbtn')`), '| focus:', await ev(`document.activeElement && document.activeElement.getAttribute('aria-label')`));
await waitFor(`!!document.querySelector('.sheet .preset:not(.preset--sk)') || !!document.querySelector('.sheet .state-card:not(.state-card--load)') || !!document.querySelector('.sheet .state-card--err')`, 40000, 'sheet done');
await sleep(400);
await shot('b7-sheet-result');
console.log('AUDIT sheet:', JSON.stringify(await ev(audit)));
console.log('sheet presets:', await ev(`document.querySelectorAll('.sheet .preset:not(.preset--sk)').length`), '| scanline:', await ev(`(document.querySelector('.sheet .scanline')||{}).textContent||''`));
if (await ev(`!!document.querySelector('.sheet .pv-playbtn')`)) {
  await click('.sheet .pv-playbtn', 0);
  await sleep(2500);
  console.log('video state: video el', await ev(`!!document.querySelector('.sheet video')`), '| fallback note:', await ev(`[...document.querySelectorAll('.sheet .fine')].map(e=>e.textContent).join(' ').slice(0,80)`), '| error:', await ev(`document.querySelector('.sheet video') ? document.querySelector('.sheet video').error && document.querySelector('.sheet video').error.code : 'no-video'`));
  await shot('b8-sheet-video');
}
await ev(`document.querySelector('.sheet').focus(); 1`);
let inside = true;
for (let i = 0; i < 14; i++) { await key('Tab'); const ok = await ev(`!!(document.activeElement && document.activeElement.closest('.sheet'))`); if (!ok) inside = false; }
console.log('focus stays in sheet after 14 Tab:', inside);
await key('Escape');
await sleep(500);
console.log('sheet closed by Esc:', await ev(`!document.querySelector('.sheet')`), '| body overflow restored:', await ev(`document.body.style.overflow === ''`), '| focus class:', await ev(`document.activeElement && document.activeElement.className`));

// Finder tab
await click('.dock__btn', 1);
await sleep(600);
await shot('b9-find-idle');
console.log('AUDIT find-idle:', JSON.stringify(await ev(audit)));
const URL1 = 'https://www.tiktok.com/@hirosekai/video/7521429383085706501';
await setInput('#am-url', URL1);
await sleep(200);
await click('.findbox button[type=submit]', 0);
await sleep(700);
await shot('b10-find-loading');
await waitFor(`!!document.querySelector('.result') || !!document.querySelector('.state-card--err')`, 40000, 'find result');
await sleep(500);
console.log('find presets:', await ev(`document.querySelectorAll('.result .preset').length`), '| err:', await ev(`!!document.querySelector('.state-card--err')`), '| scanline:', await ev(`(document.querySelector('.result .scanline')||{}).textContent||''`));
await shot('b11-find-result');
console.log('AUDIT find-result:', JSON.stringify(await ev(audit)));
await scrollTo('.result .preset', 'center');
await shot('b12-find-preset');
await ev(`window.scrollTo(0,0); 1`);
await click('.vcard__thumb', 0);
await waitFor(`!!document.querySelector('.sheet')`, 6000, 'sheet find');
await sleep(500);
await shot('b13-find-sheet-preloaded');
console.log('sheet preloaded presets:', await ev(`document.querySelectorAll('.sheet .preset:not(.preset--sk)').length`));
await key('Escape');
await sleep(400);
await click('.res-actions .btn-ghost', 0);
await sleep(500);
console.log('history rows:', await ev(`document.querySelectorAll('.histrow').length`));
await shot('b14-find-history');

// Unduh tab
await click('.dock__btn', 2);
await sleep(800);
await shot('b15-unduh-loading');
await waitFor(`document.querySelectorAll('.pack').length > 0 || !!document.querySelector('.state-card:not(.state-card--load)')`, 60000, 'unduh');
await sleep(600);
await shot('b16-unduh');
console.log('unduh packs:', await ev(`document.querySelectorAll('.pack').length`), '| presets:', await ev(`document.querySelectorAll('.pack .preset').length`), '| meta:', await ev(`(document.querySelector('.resultmeta')||{}).textContent`));
console.log('AUDIT unduh:', JSON.stringify(await ev(audit)));
await ev(`window.scrollBy(0, 460); 1`); await sleep(500); await shot('b17-unduh-scroll');
await ev(`window.scrollTo(0,0); 1`); await sleep(200);
await click('.pack__thumb', 0);
await waitFor(`!!document.querySelector('.sheet')`, 6000, 'sheet unduh');
await sleep(500);
await shot('b18-unduh-sheet');
console.log('unduh sheet presets immediately:', await ev(`document.querySelectorAll('.sheet .preset:not(.preset--sk)').length`));
await key('Escape');
await sleep(400);
await setInput('#song-q', 'x');
await click('.dock__btn', 0);
await sleep(500);
await shot('b19-home-again');

console.log('PAGE ERRORS:', JSON.stringify(errors, null, 1));
ws.close();
chrome.kill();
