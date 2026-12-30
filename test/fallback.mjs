// Uji jalur cadangan:
//  A. Paksa langsung dari perangkat (localStorage 'alltool.debug.forceClient' = '1').
//  B. Sumber diblokir total: jalankan `APP_PORT=8789 BLOCK=1 node test/serve.mjs`, lalu browser memblokir *tikwm.com*.
// BASE (default 8788), BASE_BLOCKED (default 8789), SHOT_DIR.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8788/';
const BLOCKED = process.env.BASE_BLOCKED || 'http://127.0.0.1:8789/';
const OUT = process.env.SHOT_DIR || '/tmp/shots-fb';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9337;
const proxy = process.env.HTTP_PROXY || process.env.HTTPS_PROXY;
const chrome = spawn('chromium', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars', ...(proxy ? ['--proxy-server=' + proxy, '--ignore-certificate-errors'] : []), `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-fb-'+Date.now(),'about:blank'],{stdio:'ignore'});
await sleep(1500);
let wsUrl; for (let i=0;i<30;i++){ try{ const l=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p=l.find(t=>t.type==='page'); if(p){wsUrl=p.webSocketDebuggerUrl;break;} }catch{} await sleep(300); }
const ws=new WebSocket(wsUrl); await new Promise(r=>ws.addEventListener('open',r));
let id=0; const pend=new Map(); const errors=[]; const net=[];
ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){const {res,rej}=pend.get(m.id);pend.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result);} if(m.method==='Runtime.exceptionThrown')errors.push('EXC '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text).slice(0,200)); if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push('CONSOLE '+m.params.args.map(a=>a.value||a.description).join(' ').slice(0,200)); if(m.method==='Network.responseReceived'&&/tikwm|amfind/.test(m.params.response.url))net.push(m.params.response.status+' '+m.params.response.url.replace(/^https?:\/\/[^/]+/,'').slice(0,100));});
const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method,params}));});
const ev=async(e)=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error('EVAL '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text)); return r.result.value;};
const shot=async(n)=>{const r=await send('Page.captureScreenshot',{format:'png',fromSurface:true}); fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(r.data,'base64'));};
const waitFor=async(e,ms=40000,label=e)=>{const t0=Date.now(); while(Date.now()-t0<ms){try{const v=await ev(e); if(v) return v;}catch{} await sleep(300);} throw new Error('TIMEOUT '+label);};
const setInput=(sel,val)=>ev(`(()=>{const i=document.querySelector(${JSON.stringify(sel)}); if(!i) return false; const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i, ${JSON.stringify(val)}); i.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`);
const click=(sel,idx=0)=>ev(`(()=>{const n=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if(!n) return false; n.click(); return true;})()`);
const say=(...a)=>console.log(...a);
const txt=(sel)=>ev(`(document.querySelector(${JSON.stringify(sel)})||{textContent:'-'}).textContent.replace(/\\s+/g,' ').trim().slice(0,220)`);
const audit=`(()=>{const out=[];const vw=innerWidth;document.querySelectorAll('.app *').forEach(el=>{const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden'||cs.position==='fixed')return; if(el.closest('.chips'))return; const r=el.getBoundingClientRect(); if(!r.width||!r.height)return; if(r.right>vw+0.6||r.left<-0.6)out.push((typeof el.className==='string'?el.className:'svg')+' '+r.left.toFixed(0)+'..'+r.right.toFixed(0));}); return {out:[...new Set(out)].slice(0,10), sw:document.documentElement.scrollWidth};})()`;
const go=async(url)=>{ await send('Page.navigate',{url:'about:blank'}); await sleep(150); await send('Page.navigate',{url}); await sleep(1200); };
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled',{cacheDisabled:true});
await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:2,mobile:true});

// ---------- B: sumber diblokir total ----------
await send('Network.setBlockedURLs', { urls: ['*tikwm.com*'] });
await go(BLOCKED + '#/am-finder/template/xml');
await ev(`localStorage.clear(); 1`); await go(BLOCKED + '#/am-finder/template/xml');
await waitFor(`!!document.querySelector('.notice') || document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length>0`, 60000, 'blocked template');
await sleep(700);
say('B. TEMPLATE (diblokir): cards', await ev(`document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length`), '| first:', await txt('.tcard__title'));
say('B. notice:', await txt('.notice'));
say('B. foot:', await txt('.hint--foot'), '| state:', await txt('.state-card'), '| skel:', await ev(`document.querySelectorAll('.tcard--sk').length`));
await ev(`window.scrollTo(0,0); 1`); await sleep(200); await shot('fb-01-template-blocked');
await ev(`window.scrollTo(0,640); 1`); await sleep(300); await shot('fb-02-template-blocked-cards');
say('B. AUDIT:', JSON.stringify(await ev(audit)));
say('B. covers loaded:', await ev(`[...document.querySelectorAll('.tcard__cover img')].slice(0,6).map(i=>i.complete&&i.naturalWidth>0).join(',')`));

await ev(`location.hash='#/am-finder/link'; 1`); await sleep(600);
await setInput('#am-link', 'https://www.tiktok.com/@bayfprst/video/7696414248796294421');
await click('.btn-primary'); await sleep(600);
await waitFor(`!document.querySelector('.state-card--load') && !!document.querySelector('.state-card')`, 40000, 'blocked find');
await sleep(400);
await ev(`window.scrollTo(0,0); 1`); await sleep(200); await shot('fb-03-find-blocked');
say('B. FIND (diblokir): title:', await txt('.state-title'), '| body:', await txt('.state-body'), '| btn:', await ev(`[...document.querySelectorAll('.state-card button')].map(b=>b.textContent).join(' | ')`));
say('B. AUDIT find:', JSON.stringify(await ev(audit)));

// ---------- A: paksa langsung dari perangkat ----------
await send('Network.setBlockedURLs', { urls: [] });
await go(BASE + '#/');
await ev(`localStorage.clear(); localStorage.setItem('alltool.debug.forceClient','1'); 1`);
await go(BASE + '#/am-finder/template/populer');
await waitFor(`document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length>0 || !!document.querySelector('.notice') || !!document.querySelector('.state-card')`, 60000, 'client template');
await sleep(700);
say('A. TEMPLATE (paksa perangkat): cards', await ev(`document.querySelectorAll('.tgrid .tcard:not(.tcard--sk)').length`), '| foot:', await txt('.hint--foot'), '| notice:', await txt('.notice'), '| state:', await txt('.state-card'), '| skel:', await ev(`document.querySelectorAll('.tcard--sk').length`));
await shot('fb-04-template-client');
say('A. AUDIT:', JSON.stringify(await ev(audit)));

await ev(`location.hash='#/am-finder/link'; 1`); await sleep(600);
await setInput('#am-link', 'https://www.tiktok.com/@bayfprst/video/7696414248796294421');
await click('.btn-primary'); await sleep(600);
await waitFor(`!!document.querySelector('.findres') || !!document.querySelector('.state-card:not(.state-card--load)')`, 60000, 'client find');
await sleep(600);
say('A. FIND (paksa perangkat): heading:', await txt('.resbar__h'), '| meta:', await txt('.resbar__meta'), '| scan:', await txt('.scanline'), '| presets:', await ev(`document.querySelectorAll('.preset').length`), '| state:', await txt('.state-title'));
await ev(`window.scrollTo(0,0); 1`); await sleep(200); await shot('fb-05-find-client');
say('A. AUDIT find:', JSON.stringify(await ev(audit)));

say('NET:', JSON.stringify([...new Set(net)].slice(0,20)));
say('ERRORS:', JSON.stringify(errors));
ws.close(); chrome.kill('SIGKILL'); process.exit(0);
