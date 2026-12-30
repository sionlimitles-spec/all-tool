'use client';

export type SfxName = 'tap' | 'start' | 'ok' | 'err';

const FILES: Record<SfxName, string> = {
  tap: '/sfx/tap.mp3',
  start: '/sfx/start.mp3',
  ok: '/sfx/ok.mp3',
  err: '/sfx/err.mp3',
};
const VOLUME: Record<SfxName, number> = { tap: 0.3, start: 0.45, ok: 0.5, err: 0.45 };
const KEY = 'alltool.sfx';

let on = false;
let ready = false;
const pool: Partial<Record<SfxName, HTMLAudioElement>> = {};

function ensure() {
  if (ready || typeof window === 'undefined' || typeof Audio === 'undefined') return;
  ready = true;
  (Object.keys(FILES) as SfxName[]).forEach((n) => {
    try {
      const a = new Audio(FILES[n]);
      a.preload = 'auto';
      pool[n] = a;
    } catch {
      /* abaikan */
    }
  });
}

export function isSfxOn(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function initSfx() {
  on = isSfxOn();
  ensure();
}

export function setSfx(v: boolean) {
  on = v;
  try {
    window.localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* abaikan */
  }
  if (v) {
    ensure();
    playSfx('tap');
  }
  try {
    window.dispatchEvent(new CustomEvent('alltool:sfx', { detail: v }));
  } catch {
    /* abaikan */
  }
}

export function playSfx(name: SfxName) {
  if (!on || typeof window === 'undefined') return;
  try {
    ensure();
    const base = pool[name];
    const a = base || new Audio(FILES[name]);
    const node = a.cloneNode(true) as HTMLAudioElement;
    node.volume = VOLUME[name];
    const p = node.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    /* suara opsional */
  }
}
