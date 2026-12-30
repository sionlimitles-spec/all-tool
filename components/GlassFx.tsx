'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Lapisan "kaca cair" untuk keping aktif (pil nav, toggle, chip terpilih):
 * video monokrom pendek yang berdenyut pelan, dengan gradasi CSS sebagai cadangan.
 *
 * Hemat:
 * - video hanya dipasang kalau lingkungan mengizinkan (tidak reduced-motion, tidak hemat data);
 * - hanya elemen yang terlihat di layar yang boleh memutar, dibatasi MAX_PLAYING sekaligus;
 * - kalau video gagal dimuat, cadangan CSS tetap tampil.
 */

type Kind = 'lens' | 'blob';
type Tone = 'dark' | 'light';

const SRC: Record<Kind, { mp4: string; poster: string }> = {
  lens: { mp4: '/glass/lens.mp4', poster: '/glass/lens.jpg' },
  blob: { mp4: '/glass/blob.mp4', poster: '/glass/blob.jpg' },
};

const MAX_PLAYING = 4;

type Entry = { id: number; prio: number; inView: boolean; grant: () => void; revoke: () => void };
const entries = new Set<Entry>();
let seq = 0;

function rebalance() {
  const want = [...entries]
    .filter((e) => e.inView)
    .sort((a, b) => a.prio - b.prio || a.id - b.id)
    .slice(0, MAX_PLAYING);
  const allow = new Set(want.map((e) => e.id));
  for (const e of entries) {
    if (allow.has(e.id)) e.grant();
    else e.revoke();
  }
}

export default function GlassFx({
  kind = 'lens',
  tone = 'dark',
  prio = 5,
  pos,
}: {
  kind?: Kind;
  tone?: Tone;
  prio?: number;
  pos?: string;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [allowed, setAllowed] = useState(false);
  const [armed, setArmed] = useState(false);
  const [slot, setSlot] = useState(false);
  const [dead, setDead] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const slow = !!conn && (conn.saveData === true || /(^|-)2g$/.test(conn.effectiveType || ''));
    const sync = () => setAllowed(!mq.matches && !slow);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (!allowed || dead) return;
    const el = host.current;
    if (!el) return;
    let visible = false;
    const entry: Entry = {
      id: ++seq,
      prio,
      inView: false,
      grant: () => {
        setArmed(true);
        setSlot(true);
      },
      revoke: () => setSlot(false),
    };
    entries.add(entry);
    const apply = () => {
      entry.inView = visible && !document.hidden;
      rebalance();
    };
    const io = new IntersectionObserver(
      (es) => {
        visible = es[0].isIntersecting;
        apply();
      },
      { rootMargin: '60px' }
    );
    io.observe(el);
    document.addEventListener('visibilitychange', apply);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', apply);
      entries.delete(entry);
      rebalance();
    };
  }, [allowed, dead, prio]);

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (slot) {
      v.muted = true;
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      v.pause();
    }
  }, [slot, armed]);

  const poster = SRC[kind].poster;
  const src = SRC[kind].mp4;

  return (
    <span ref={host} className={`gfx gfx--${kind}${tone === 'light' ? ' gfx--light' : ''}${live ? ' is-live' : ''}`} aria-hidden="true">
      <span className="gfx__css" />
      {allowed && armed && !dead ? (
        <video
          ref={vid}
          className="gfx__v"
          src={src}
          poster={poster}
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          disablePictureInPicture
          tabIndex={-1}
          style={pos ? { objectPosition: pos } : undefined}
          onPlaying={() => setLive(true)}
          onError={() => setDead(true)}
        />
      ) : null}
    </span>
  );
}
