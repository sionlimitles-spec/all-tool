'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import GlassFx from './GlassFx';
import { fmtCount } from '@/lib/format';
import type { VideoCard } from '@/lib/types';

type Tile = { id: string; label: string; icon: string; href?: string; lead?: boolean };

const TILES: Tile[] = [
  { id: 'am', label: 'AM Finder', icon: 'spark', href: '/am-finder', lead: true },
  { id: 'dl', label: 'Downloader', icon: 'download', href: '/downloader' },
  { id: 'tpl', label: 'Template', icon: 'layers', href: '/am-finder?tab=template' },
  { id: 'design', label: 'Design', icon: 'image' },
  { id: 'anime', label: 'Anime', icon: 'film' },
  { id: 'komik', label: 'Komik', icon: 'book' },
  { id: 'utility', label: 'Utility', icon: 'bolt' },
  { id: 'ai', label: 'AI Tools', icon: 'star' },
];

type Cat = { id: string; name: string; icon: string; status: 'aktif' | 'segera'; href?: string; sub: string };

const CATALOG: Cat[] = [
  { id: 'am-finder', name: 'AM Finder', icon: 'spark', status: 'aktif', href: '/am-finder', sub: 'Design · cari preset dari tautan TikTok' },
  { id: 'downloader', name: 'Downloader', icon: 'download', status: 'aktif', href: '/downloader', sub: 'Enam platform · video, audio, foto' },
  { id: 'palet', name: 'Palet Warna', icon: 'image', status: 'segera', sub: 'Design · untuk konten dan poster' },
  { id: 'ai', name: 'AI Prompt Kit', icon: 'star', status: 'segera', sub: 'AI Tools · prompt siap pakai' },
  { id: 'anime', name: 'Jadwal Anime', icon: 'film', status: 'segera', sub: 'Anime · jadwal rilis mingguan' },
  { id: 'komik', name: 'Komik Digital', icon: 'book', status: 'segera', sub: 'Komik · katalog dan baca' },
  { id: 'utility', name: 'Utility Harian', icon: 'bolt', status: 'segera', sub: 'Utility · hitung dan konversi cepat' },
];

export default function HomeView({ videos, guideCount }: { videos: VideoCard[]; guideCount: number }) {
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((m: string) => {
    setToast(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 2200);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const soon = (name: string) => say(`${name} lagi disiapkan. Sementara ini AM Finder dan Downloader dulu.`);

  return (
    <>
      <section className="rise" style={{ ['--i' as string]: 0 }}>
        <p className="kicker">Dua alat aktif · tanpa akun</p>
        <h1 className="display">
          All Tool<span className="display__dot" aria-hidden="true" />
        </h1>
        <p className="lead">Alat kecil untuk urusan edit dan scrolling harian. Tanpa akun, tanpa iklan, langsung pakai.</p>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 1 }} aria-labelledby="spot-title">
        <div className="spot">
          <GlassFx kind="lens" prio={2} pos="50% 42%" />
          <div className="spot__top">
            <span className="chip chip--live">Tool 01</span>
            <span className="chip chip--live">
              <span className="chip__dot" aria-hidden="true" />
              Aktif
            </span>
          </div>
          <h2 className="spot__name" id="spot-title">
            AM Finder
          </h2>
          <p className="spot__desc">Tempel tautan TikTok, biarkan sistem membaca balasan kreator dan menemukan tautan preset Alight Motion-nya.</p>
          <div className="spot__flow" aria-hidden="true">
            <span>Link TikTok</span>
            <i />
            <span>Baca komentar</span>
            <i />
            <span>Preset</span>
          </div>
          <div className="spot__cta">
            <Link href="/am-finder" className="btn btn--paper">
              <GlassFx kind="lens" tone="light" prio={3} pos="50% 45%" />
              Buka AM Finder
              <Icon name="chevronRight" size={18} />
            </Link>
          </div>
          <span className="spot__scan" aria-hidden="true" />
        </div>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 2 }} aria-labelledby="kat-title">
        <div className="section-head">
          <h2 id="kat-title">Kategori</h2>
          <span className="section-head__meta">08 ubin</span>
        </div>
        <div className="tiles">
          {TILES.map((t) =>
            t.href ? (
              <Link key={t.id} href={t.href} className={`tile${t.lead ? ' tile--lead' : ''}`}>
                {t.lead ? <GlassFx kind="lens" prio={4} pos="50% 50%" /> : null}
                <span className="tile__ic">
                  <Icon name={t.icon} size={19} />
                </span>
                <span className="tile__label">{t.label}</span>
              </Link>
            ) : (
              <button key={t.id} type="button" className="tile tile--soon" onClick={() => soon(t.label)} aria-label={`${t.label}, segera hadir`}>
                <span className="tile__ic">
                  <Icon name={t.icon} size={19} />
                </span>
                <span className="tile__label">{t.label}</span>
              </button>
            )
          )}
        </div>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 3 }} aria-labelledby="katalog-title">
        <div className="section-head">
          <h2 id="katalog-title">Katalog alat</h2>
          <span className="section-head__meta">02 aktif · 05 segera</span>
        </div>
        <div className="katalog">
          {CATALOG.map((c, i) =>
            c.status === 'aktif' && c.href ? (
              <Link key={c.id} href={c.href} className={`tcard${i === 0 ? ' tcard--lead' : ''}`}>
                {i === 0 ? (
                  <>
                    <GlassFx kind="lens" prio={4} pos="30% 50%" />
                    <span className="tcard__ic">
                      <Icon name={c.icon} size={22} />
                    </span>
                    <span className="tcard__body">
                      <span className="tcard__num">01 / UNGGULAN</span>
                      <span className="tcard__name">{c.name}</span>
                      <span className="tcard__sub">{c.sub}</span>
                    </span>
                    <span className="tcard__go" aria-hidden="true">
                      <Icon name="chevronRight" size={18} />
                    </span>
                  </>
                ) : (
                  <>
                    <span className="tcard__num">02</span>
                    <span className="tcard__ic">
                      <Icon name={c.icon} size={20} />
                    </span>
                    <span className="tcard__name">{c.name}</span>
                    <span className="tcard__sub">{c.sub}</span>
                    <span className="tcard__foot">
                      <span className="chip chip--solid">Aktif</span>
                      <Icon name="chevronRight" size={16} />
                    </span>
                  </>
                )}
              </Link>
            ) : (
              <button key={c.id} type="button" className="tcard tcard--soon" onClick={() => soon(c.name)} aria-label={`${c.name}, segera hadir`}>
                <span className="tcard__num">{String(i + 1).padStart(2, '0')}</span>
                <span className="tcard__ic">
                  <Icon name={c.icon} size={20} />
                </span>
                <span className="tcard__name">{c.name}</span>
                <span className="tcard__sub">{c.sub}</span>
                <span className="tcard__foot">
                  <span className="chip chip--line">Segera</span>
                </span>
              </button>
            )
          )}
        </div>
      </section>

      {videos.length > 0 && (
        <section className="block rise" style={{ ['--i' as string]: 4 }} aria-labelledby="ramai-title">
          <div className="section-head">
            <h2 id="ramai-title">Katalog preset</h2>
            <span className="section-head__meta">{videos.length} video pilihan</span>
          </div>
          <div className="rail">
            {videos.slice(0, 10).map((v) => (
              <Link key={v.id} href={`/am-finder?url=${encodeURIComponent(v.url)}`} className="tpl">
                <span className="tpl__cover">
                  {v.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="tpl__play" style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 36, height: 36 }}>
                      <Icon name="play" size={16} />
                    </span>
                  )}
                  <span className="tpl__dur">{fmtCount(v.stats.likes)} suka</span>
                </span>
                <span className="tpl__meta">
                  <span className="tpl__who">@{v.author.unique_id}</span>
                  <span className="tpl__title">{v.title || 'Preset Alight Motion'}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="block rise" style={{ ['--i' as string]: 5 }}>
        <Link href="/panduan" className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="row__ic">
            <Icon name="book" size={18} />
          </span>
          <span className="row__body">
            <b>Panduan singkat</b>
            <span>{guideCount || 5} topik: cara pakai, batasan, sumber data, hak cipta.</span>
          </span>
          <Icon name="chevronRight" size={18} />
        </Link>
      </div>

      <p className="footnote">All Tool · dibangun dengan Next.js di Cloudflare</p>

      <div aria-live="polite" role="status">
        {toast && <div className="toast">{toast}</div>}
      </div>
    </>
  );
}
