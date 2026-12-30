// Uji UI ujung ke ujung via CDP (chromium headless), viewport 360x800.
// Jalankan: node test/serve.mjs & lalu node test/ui.mjs
// Variabel: BASE, SHOT_DIR, STAGE (home|finder|template|all)
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8788/';
const OUT = process.env.SHOT_DIR || '/tmp/shots-app';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--ignore-certificate-errors', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-app-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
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
const waitFor = async (expr, ms = 30000, label = expr) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await ev(expr); if (v) return v; } catch {} await sleep(300); } throw new Error('TIMEOUT waiting: ' + label); };
const click = (sel, idx = 0) => ev(`(()=>{const n=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if(!n) return false; n.click(); return true;})()`);
const setInput = (sel, val) => ev(`(()=>{const i=document.querySelector(${JSON.stringify(sel)}); if(!i) return false; const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i, ${JSON.stringify(val)}); i.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`);
const KEY = { Escape: 27, Tab: 9 };
const key = async (k, shift = false) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: KEY[k], nativeVirtualKeyCode: KEY[k], modifiers: shift ? 8 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEY[k], nativeVirtualKeyCode: KEY[k], modifiers: shift ? 8 : 0 }); };

const audit = `(()=>{const out=[];const small=[];const vw=innerWidth;document.querySelectorAll('.app *, .sheet *').forEach(el=>{ if(el.closest('.chips')||el.closest('[aria-hidden="true"]'))return; const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden'||cs.position==='fixed')return; const r=el.getBoundingClientRect(); if(r.width===0||r.height===0)return; if(r.right>vw+0.6||r.left<-0.6) out.push('OUT '+el.tagName+'.'+(typeof el.className==='string'?el.className:'svg')+' L'+r.left.toFixed(1)+' R'+r.right.toFixed(1)); const tag=el.tagName; if((tag==='BUTTON'||tag==='A'||tag==='INPUT') && !el.closest('.skip') && (r.height<43.5||r.width<43.5)) small.push(tag+'.'+(typeof el.className==='string'?el.className:'')+' '+Math.round(r.width)+'x'+Math.round(r.height));}); return {out:out.slice(0,20), small:[...new Set(small)].slice(0,25), sw:document.documentElement.scrollWidth, iw:innerWidth, sh:document.documentElement.scrollHeight};})()`;
const WATCH = `(()=>{const w=[];document.querySelectorAll('.view, .dock, .hdr, .tile__box, .qitem, .ccard, .mode, .btn-primary, .dock__item').forEach(el=>{const r=el.getBoundingClientRect(); if(r.right>innerWidth+0.6||r.left<-0.6) w.push((typeof el.className==='string'?el.className:'')+' '+r.left.toFixed(1)+'..'+r.right.toFixed(1));}); return w.slice(0,12);})()`;

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: BASE });
await sleep(1000);
await ev(`localStorage.clear(); 1`);
const STAGE = process.env.STAGE || 'all';
const logs = [];
const say = (...a) => { logs.push(a.join(' ')); console.log(...a); };

if (STAGE === 'all' || STAGE === 'home') {
  await waitFor(`!!document.querySelector('.tiles .tile')`, 20000, 'home tiles');
  await sleep(500);
  await shot('v3-01-home');
  say('HOME tiles:', await ev(`[...document.querySelectorAll('.tiles .tile__label')].map(e=>e.textContent).join(' | ')`));
  say('HOME qlist:', await ev(`document.querySelectorAll('.qlist .qitem').length`), 'catalog:', await ev(`document.querySelectorAll('.cgrid .ccard').length`), 'active:', await ev(`document.querySelectorAll('.ccard--on').length`));
  say('DOCK:', await ev(`[...document.querySelectorAll('.dock__item')].map(e=>e.textContent+(e.classList.contains('is-on')?'*':'')).join(' | ')`));
  say('HOME header:', await ev(`document.querySelector('.hdr').innerText.replace(/\\n/g,' / ')`));
  say('AUDIT home:', JSON.stringify(await ev(audit)));
  await ev(`window.scrollTo(0, 620); 1`); await sleep(400); await shot('v3-02-home-scroll');
  // filter kategori
  await click('.tiles .tile', 2); await sleep(500);
  say('FILTER komik -> catalog', await ev(`document.querySelectorAll('.cgrid .ccard').length`), '| chip:', await ev(`(document.querySelector('.filterbar__chip')||{innerText:''}).innerText.replace(/\\n/g,' ')`));
  await ev(`window.scrollTo(0, 0); 1`); await sleep(200); await shot('v3-03-home-filter');
  // search katalog
  await setInput('.searchbar input', 'zzzz'); await sleep(500);
  say('SEARCH zzzz -> cards', await ev(`document.querySelectorAll('.cgrid .ccard').length`), '| empty:', await ev(`(document.querySelector('.empty-line')||{textContent:''}).textContent`));
  await setInput('.searchbar input', 'finder'); await sleep(600);
  say('SEARCH finder -> cards', await ev(`document.querySelectorAll('.cgrid .ccard').length`));
  await click('.searchbar__x'); await sleep(300);
  await click('.filterbar__chip button'); await sleep(300);
  say('AFTER clear -> cards', await ev(`document.querySelectorAll('.cgrid .ccard').length`));
}

if (STAGE === 'all' || STAGE === 'finder') {
  await ev(`location.hash='#/'; 1`); await sleep(500);
  await click('.tiles .tile--feature'); await sleep(700);
  say('ROUTE after AM Finder:', await ev(`location.hash`), '| modes:', await ev(`[...document.querySelectorAll('.mode')].map(e=>e.innerText.replace(/\\n/g,' — ')+(e.classList.contains('is-on')?'*':'')).join(' || ')`));
  say('FINDER header:', await ev(`document.querySelector('.hdr').innerText.replace(/\\n/g,' / ')`));
  await shot('v3-04-finder-idle');
  say('AUDIT finder idle:', JSON.stringify(await ev(audit)));
  say('WATCH finder:', JSON.stringify(await ev(WATCH)));

  // URL tidak valid
  await setInput('#am-link', 'https://contoh.com/video/1');
  await click('.btn-primary'); await sleep(500);
  say('INVALID ->', await ev(`(document.querySelector('.state-card .state-body')||{textContent:''}).textContent`));
  await shot('v3-05-finder-invalid');
  await ev(`window.scrollTo(0, 9999); 1`); await sleep(300);

  // URL valid
  const url = process.env.FIND_URL || 'https://www.tiktok.com/@bayfprst/video/7696414248796294421';
  await setInput('#am-link', url);
  await click('.btn-primary'); await sleep(700);
  await shot('v3-06-finder-loading');
  say('LOADING card:', await ev(`!!document.querySelector('.state-card--load')`), await ev(`(document.querySelector('.state-card--load')||{innerText:''}).innerText.replace(/\\n/g,' / ')`));
  await waitFor(`!!document.querySelector('.findres, .state-card--bad')`, 60000, 'find result');
  await sleep(600);
  await ev(`window.scrollTo(0, 0); 1`); await sleep(300);
  await shot('v3-07-finder-result');
  say('RESULT heading:', await ev(`(document.querySelector('.resbar__h')||{textContent:''}).textContent`), '| meta:', await ev(`(document.querySelector('.resbar__meta')||{textContent:''}).textContent`), '| scan:', await ev(`(document.querySelector('.scanline')||{textContent:''}).textContent`));
  say('INPUT:', await ev(`(()=>{const i=document.querySelector('#am-link'); return i.type+'|'+i.inputMode+'|'+i.getAttribute('enterkeyhint');})()`));
  say('VSUM:', await ev(`(document.querySelector('.vsum')||{innerText:''}).innerText.replace(/\\n/g,' / ')`));
  say('STATS:', await ev(`[...document.querySelectorAll('.vstats__cell')].map(e=>e.innerText.replace(/\\n/g,'=')).join(' | ')`));
  say('SOUND:', await ev(`(document.querySelector('.sndchip')||{innerText:''}).innerText.replace(/\\n/g,' ')`));
  say('PRESETS:', await ev(`[...document.querySelectorAll('.preset')].map(p=>[p.querySelector('.preset__title').textContent, (p.querySelector('.preset__chips')||{innerText:''}).innerText.replace(/\\n/g,' '), p.querySelector('.preset__sub').textContent, 'img='+!!p.querySelector('.preset__thumb img'), 'cta='+p.querySelector('.preset__btn--go').textContent.trim()].join(' ~ ')).join(' || ')`));
  await ev(`window.scrollTo(0, 560); 1`); await sleep(300); await shot('v3-08-finder-result-scroll');
  say('AUDIT finder result:', JSON.stringify(await ev(audit)));
  // salin
  await click('.preset .preset__btn', 0); await sleep(300);
  say('TOAST:', await ev(`(document.querySelector('.toast')||{textContent:''}).textContent`));
}

if (STAGE === 'all' || STAGE === 'template') {
  await ev(`window.scrollTo(0, 0); location.hash='#/am-finder/link'; 1`); await sleep(600);
  await click('.mode', 1); await sleep(600);
  say('MODE 2 route:', await ev(`location.hash`), '| panel:', await ev(`(document.querySelector('.mode-panel .songbar input')||{placeholder:''}).placeholder`));
  await shot('v3-09-template-loading');
  await waitFor(`document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length > 0 || !!document.querySelector('.notice') || !!document.querySelector('.state-card')`, 40000, 'template');
  await sleep(900);
  await ev(`window.scrollTo(0, 0); 1`); await sleep(300);
  await shot('v3-10-template');
  say('TPL route:', await ev(`location.hash`), '| cards:', await ev(`document.querySelectorAll('.tgrid .tcard').length`), '| chips:', await ev(`[...document.querySelectorAll('.chips .chip')].map(e=>e.textContent+(e.classList.contains('is-on')?'*':'')).join(' | ')`), '| notice:', await ev(`!!document.querySelector('.notice')`));
  say('TPL first title:', await ev(`(document.querySelector('.tcard__title')||{textContent:''}).textContent.slice(0,70)`));
  await ev(`window.scrollBy(0, 420); 1`); await sleep(500); await shot('v3-11-template-scroll');
  say('AUDIT template:', JSON.stringify(await ev(audit)));

  // ganti kategori chips
  await ev(`window.scrollTo(0, 300); 1`); await sleep(300);
  await click('.chips .chip', 2); await sleep(700);
  say('CHIP 2 route:', await ev(`location.hash`), '| loading?', await ev(`!!document.querySelector('.tcard--sk')`));
  await waitFor(`document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length > 0 || !!document.querySelector('.notice')`, 40000, 'template 5mb');
  await sleep(600);
  say('TPL 5mb cards:', await ev(`document.querySelectorAll('.tgrid .tcard').length`), '| notice:', await ev(`!!document.querySelector('.notice')`), '| active chip:', await ev(`(document.querySelector('.chips .chip.is-on')||{textContent:''}).textContent`));
  await shot('v3-12-template-5mb');

  // cari lagu
  await ev(`window.scrollTo(0, 0); 1`); await sleep(200);
  await setInput('#am-song', 'artem'); await sleep(200);
  await click('.songbar__go'); await sleep(600);
  await waitFor(`(()=>{const r=document.querySelector('.songres'); return !!r && !r.querySelector('.tcard--sk') && !/Mencari video/.test(r.innerText) && !!r.querySelector('.tgrid .tcard, .state-card');})()`, 40000, 'song');
  await sleep(600);
  say('SONG heading:', await ev(`(document.querySelector('#songres-h')||{textContent:''}).textContent`), '| hint:', await ev(`(document.querySelector('.songres > .hint, .songres .sec > .hint')||{textContent:''}).textContent`), '| cards:', await ev(`document.querySelectorAll('.songres .tcard').length`), '| state:', await ev(`(document.querySelector('.songres .state-title')||{textContent:''}).textContent`));
  await shot('v3-13-song');
  await click('.songres .linkbtn'); await sleep(400);
  say('SONG closed:', await ev(`!document.querySelector('.songres')`));

  // buka sheet preview
  await ev(`window.scrollTo(0, 520); 1`); await sleep(300);
  await click('.tgrid .tcard', 0); await sleep(900);
  say('SHEET open:', await ev(`!!document.querySelector('.sheet')`), '| title:', await ev(`(document.querySelector('.sheet__title')||{textContent:''}).textContent.slice(0,60)`), '| focus:', await ev(`document.activeElement && document.activeElement.getAttribute('aria-label')`));
  await shot('v3-14-sheet');
  say('AUDIT sheet:', JSON.stringify(await ev(audit)));
  await key('Escape'); await sleep(500);
  say('SHEET closed (Esc):', await ev(`!document.querySelector('.sheet')`), '| body overflow:', await ev(`document.body.style.overflow || '(none)'`));
  await shot('v3-15-after-sheet');
}

if (STAGE === 'all') {
  // view lain
  await ev(`location.hash='#/tools'; 1`); await sleep(600); await shot('v3-16-tools');
  say('TOOLS cards:', await ev(`document.querySelectorAll('.cgrid .ccard').length`), '| dock on:', await ev(`(document.querySelector('.dock__item.is-on')||{textContent:''}).textContent`), '| AUDIT:', JSON.stringify(await ev(audit)));
  await ev(`location.hash='#/panduan'; 1`); await sleep(600); await shot('v3-17-panduan');
  say('PANDUAN h:', await ev(`(document.querySelector('.page-title')||{textContent:''}).textContent`), '| acc:', await ev(`document.querySelectorAll('.acc').length`), '| AUDIT:', JSON.stringify(await ev(audit)));
  await click('.acc summary', 0); await sleep(300); await ev(`window.scrollBy(0, 260); 1`); await sleep(300); await shot('v3-18-panduan-open');
  await ev(`location.hash='#/profil'; 1`); await sleep(600); await shot('v3-19-profil');
  say('PROFIL:', await ev(`(document.querySelector('.pcard')||{innerText:''}).innerText.replace(/\\n/g,' / ')`), '| AUDIT:', JSON.stringify(await ev(audit)));
  // 320px
  await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 720, deviceScaleFactor: 2, mobile: true });
  await ev(`location.hash='#/'; 1`); await sleep(700); await shot('v3-20-home-320');
  say('AUDIT 320 home:', JSON.stringify(await ev(audit)));
  await ev(`location.hash='#/am-finder/link'; 1`); await sleep(700); await shot('v3-21-finder-320');
  say('AUDIT 320 finder:', JSON.stringify(await ev(audit)));
  await ev(`location.hash='#/am-finder/template/populer'; 1`); await sleep(900); await shot('v3-22-template-320');
  say('AUDIT 320 template:', JSON.stringify(await ev(audit)));
  // 400px
  await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 820, deviceScaleFactor: 2, mobile: true });
  await ev(`location.hash='#/'; 1`); await sleep(700); await shot('v3-23-home-400');
  say('AUDIT 400 home:', JSON.stringify(await ev(audit)));
  // desktop 900
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
  await ev(`location.hash='#/'; 1`); await sleep(700); await shot('v3-24-home-900');
  say('AUDIT 900 home:', JSON.stringify(await ev(audit)));
}

say('ERRORS:', JSON.stringify(errors));
fs.writeFileSync(`${OUT}/log.txt`, logs.join('\n'));
ws.close();
chrome.kill('SIGKILL');
process.exit(0);
