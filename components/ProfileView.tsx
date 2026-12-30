'use client';

import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { initSfx, isSfxOn, setSfx } from '@/lib/client/sfx';

type Stat = { tool: string; total: number; last_7d: number; last_24h: number };

function fmt(n: number) {
  return (Number(n) || 0).toLocaleString('id-ID');
}

export default function ProfileView({ stats, presetCount, videoCount }: { stats: Stat[]; presetCount: number; videoCount: number }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    initSfx();
    setOn(isSfxOn());
    const sync = (e: Event) => setOn(!!(e as CustomEvent).detail);
    window.addEventListener('alltool:sfx', sync);
    return () => window.removeEventListener('alltool:sfx', sync);
  }, []);

  const by = (id: string) => stats.find((s) => s.tool === id);
  const find = by('amfind');
  const dl = by('downloader');
  const total = stats.reduce((a, s) => a + (Number(s.total) || 0), 0);

  return (
    <>
      <section className="rise" style={{ ['--i' as string]: 0 }}>
        <p className="kicker kicker--mute">Profil &amp; pengaturan</p>
        <h1 className="display" style={{ fontSize: 'clamp(36px, 11vw, 46px)' }}>
          Pengaturan<span className="display__dot" aria-hidden="true" />
        </h1>
        <p className="lead">Tidak ada akun, tidak ada riwayat pribadi. Preferensi hanya tersimpan di perangkat ini.</p>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 1 }} aria-labelledby="stat-title">
        <div className="section-head">
          <h2 id="stat-title">Pemakaian alat</h2>
          <span className="section-head__meta">anonim · 24 jam</span>
        </div>
        <div className="statgrid">
          <div className="stat">
            <b>{fmt(find?.last_24h ?? 0)}</b>
            <span>AM Finder 24 jam</span>
          </div>
          <div className="stat">
            <b>{fmt(dl?.last_24h ?? 0)}</b>
            <span>Unduhan 24 jam</span>
          </div>
          <div className="stat">
            <b>{fmt(total)}</b>
            <span>Total aksi</span>
          </div>
        </div>
        <div className="card card--soft" style={{ marginTop: 10 }}>
          <p className="card__text">
            Angka dihitung dari catatan anonim: hanya nama alat, jenis aksi, dan status berhasil. Tanpa IP, tanpa identitas.
          </p>
        </div>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 2 }} aria-labelledby="set-title">
        <div className="section-head">
          <h2 id="set-title">Preferensi</h2>
        </div>
        <div className="card" style={{ padding: 0 }}>
          <div className="row">
            <span className="row__ic">
              <Icon name={on ? 'volume' : 'volumeOff'} size={18} />
            </span>
            <span className="row__body">
              <b>Efek suara</b>
              <span>{on ? 'Nyala. Bunyi ketuk singkat di tombol.' : 'Senyap. Ini bawaan, bisa dinyalakan kapan saja.'}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label="Efek suara"
              className="switch"
              onClick={() => setSfx(!on)}
            />
          </div>
          <div className="row">
            <span className="row__ic">
              <Icon name="image" size={18} />
            </span>
            <span className="row__body">
              <b>Tampilan</b>
              <span>Kaca cair monokrom: hitam pekat, cahaya putih. Tombol aktif memakai kilau kaca.</span>
            </span>
            <span className="chip chip--line">Tetap</span>
          </div>
          <div className="row">
            <span className="row__ic">
              <Icon name="layers" size={18} />
            </span>
            <span className="row__body">
              <b>Katalog preset</b>
              <span>{fmt(videoCount)} video · {fmt(presetCount)} tautan preset tersimpan di katalog.</span>
            </span>
          </div>
        </div>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 3 }} aria-labelledby="about-title">
        <div className="section-head">
          <h2 id="about-title">Tentang</h2>
        </div>
        <div className="card" style={{ padding: 0 }}>
          <div className="row">
            <span className="row__ic">
              <Icon name="info" size={18} />
            </span>
            <span className="row__body">
              <b>All Tool v2.0</b>
              <span>Next.js di Cloudflare Workers, data di Supabase. Sumber preset: video publik TikTok lewat TikWM.</span>
            </span>
          </div>
          <div className="row">
            <span className="row__ic">
              <Icon name="music" size={18} />
            </span>
            <span className="row__body">
              <b>Efek suara</b>
              <span>Mixkit Free License: Select click, Opening software interface, Positive interface beep, Click error.</span>
            </span>
          </div>
          <div className="row">
            <span className="row__ic">
              <Icon name="shield" size={18} />
            </span>
            <span className="row__body">
              <b>Privasi</b>
              <span>Tanpa login, tanpa cookie iklan. Preferensi suara disimpan di localStorage peramban ini.</span>
            </span>
          </div>
        </div>
      </section>

      <p className="footnote">All Tool · Edisi 02</p>
    </>
  );
}
