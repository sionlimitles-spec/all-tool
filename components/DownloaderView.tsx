'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import GlassFx from './GlassFx';
import { downloadMeta } from '@/src/api.js';
import { errMsg } from '@/lib/client/util';
import { playSfx } from '@/lib/client/sfx';
import { track } from '@/lib/client/track';
import { fmtBytes, fmtDuration } from '@/lib/format';
import type { DlFormat, DlResult } from '@/lib/types';

const PLATS = [
  { id: 'tiktok', code: 'TT', name: 'TikTok', ph: 'https://vt.tiktok.com/...' },
  { id: 'youtube', code: 'YT', name: 'YouTube', ph: 'https://youtu.be/...' },
  { id: 'instagram', code: 'IG', name: 'Instagram', ph: 'https://www.instagram.com/reel/...' },
  { id: 'pinterest', code: 'PT', name: 'Pinterest', ph: 'https://pin.it/...' },
  { id: 'douyin', code: 'DY', name: 'Douyin', ph: 'https://v.douyin.com/...' },
  { id: 'facebook', code: 'FB', name: 'Facebook', ph: 'https://www.facebook.com/watch/?v=...' },
];

const KINDS: { id: 'video' | 'audio' | 'image'; label: string; icon: string }[] = [
  { id: 'video', label: 'Video', icon: 'play' },
  { id: 'audio', label: 'Audio', icon: 'music' },
  { id: 'image', label: 'Foto', icon: 'image' },
];

type Status = 'idle' | 'loading' | 'done' | 'error';

export default function DownloaderView() {
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [res, setRes] = useState<DlResult | null>(null);
  const [error, setError] = useState('');
  const [fieldErr, setFieldErr] = useState(false);
  const [plat, setPlat] = useState('tiktok');
  const [kind, setKind] = useState<'video' | 'audio' | 'image'>('video');
  const [toast, setToast] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const say = useCallback((m: string) => {
    setToast(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const run = useCallback(async (raw: string) => {
    const text = String(raw || '').trim();
    if (!text) {
      setFieldErr(true);
      setError('Tempel tautan video atau foto dulu.');
      setTimeout(() => setFieldErr(false), 360);
      playSfx('err');
      inputRef.current?.focus();
      return;
    }
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    setError('');
    setStatus('loading');
    setRes(null);
    playSfx('start');
    const t0 = performance.now();
    try {
      const d = (await downloadMeta(text, { signal: ctl.signal })) as DlResult;
      if (ctl.signal.aborted) return;
      setRes(d);
      setStatus('done');
      const firstKind = KINDS.find((k) => d.formats.some((f) => f.kind === k.id))?.id || 'video';
      setKind(firstKind);
      playSfx(d.formats.length ? 'ok' : 'err');
      track('downloader', 'meta', { ok: true, p: d.platform, ms: Math.round(performance.now() - t0) });
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e) {
      if (ctl.signal.aborted) return;
      setError(errMsg(e, 'Tautan belum bisa diproses. Coba lagi sebentar.'));
      setStatus('error');
      playSfx('err');
      track('downloader', 'meta', { ok: false, ms: Math.round(performance.now() - t0) });
    }
  }, []);

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim()) {
        setInput(t.trim().slice(0, 600));
        say('Tautan ditempel dari papan klip.');
        return;
      }
      say('Papan klip kosong. Salin tautan video dulu.');
    } catch {
      inputRef.current?.focus();
      say('Tempel manual: tekan lama di kotak isian lalu pilih Tempel.');
    }
  };

  const groups = useMemo(() => {
    const list = res?.formats || [];
    return KINDS.map((k) => ({ ...k, items: list.filter((f) => f.kind === k.id) })).filter((g) => g.items.length > 0);
  }, [res]);

  const activeGroup = groups.find((g) => g.id === kind) || groups[0];
  const activePlat = PLATS.find((p) => p.id === (res?.platform || plat)) || PLATS[0];

  const pickPlat = (id: string) => {
    setPlat(id);
    inputRef.current?.focus();
  };

  return (
    <>
      <section className="rise" style={{ ['--i' as string]: 0 }}>
        <p className="kicker kicker--mute">Tool 02 · Downloader</p>
        <h1 className="display" style={{ fontSize: 'clamp(36px, 11vw, 46px)' }}>
          Downloader<span className="display__dot" aria-hidden="true" />
        </h1>
        <p className="lead">Unduh video, audio, atau foto dari konten publik. Enam platform, tanpa aplikasi tambahan.</p>
      </section>

      <section className="block rise" style={{ ['--i' as string]: 1 }} aria-labelledby="plat-title">
        <div className="section-head" style={{ marginTop: 20 }}>
          <h2 id="plat-title">Pilih platform</h2>
          <span className="section-head__meta">06 aktif</span>
        </div>
        <div className="plats">
          {PLATS.map((p) => (
            <button key={p.id} type="button" className="plat" aria-pressed={plat === p.id} onClick={() => pickPlat(p.id)}>
              {plat === p.id ? <GlassFx kind="blob" tone="light" prio={4} pos="50% 55%" /> : null}
              <span className="mono-badge" aria-hidden="true">
                {p.code}
              </span>
              {p.name}
            </button>
          ))}
        </div>
      </section>

      <form
        className="block rise"
        style={{ ['--i' as string]: 2 }}
        onSubmit={(e) => {
          e.preventDefault();
          void run(input);
        }}
        noValidate
      >
        <div className={`field${fieldErr ? ' field--err' : ''}`}>
          <label className="field__label" htmlFor="dl-input">
            Tautan {activePlat.name}
          </label>
          <input
            id="dl-input"
            ref={inputRef}
            className="field__input mono"
            style={{ fontSize: 13.5 }}
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={(PLATS.find((p) => p.id === plat) || PLATS[0]).ph}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError('');
            }}
            aria-describedby="dl-hint"
            aria-invalid={!!fieldErr}
          />
          {input ? (
            <button
              type="button"
              className="iconbtn iconbtn--sm"
              onClick={() => {
                setInput('');
                setError('');
                inputRef.current?.focus();
              }}
              aria-label="Kosongkan isian"
            >
              <Icon name="x" size={16} />
            </button>
          ) : null}
          <button type="button" className="iconbtn iconbtn--sm" onClick={paste} aria-label="Tempel dari papan klip">
            <Icon name="clipboard" size={17} />
          </button>
        </div>
        <p className={`hint${error ? ' hint--err' : ''}`} id="dl-hint" role={error ? 'alert' : undefined}>
          {error || 'Tempel tautan postingan publik. Konten terkunci atau pribadi tidak bisa diunduh.'}
        </p>
        <div style={{ marginTop: 12 }}>
          <button type="submit" className="btn btn--ink" disabled={status === 'loading'}>
            <GlassFx kind="lens" tone="light" prio={2} pos="50% 45%" />
            {status === 'loading' ? <Icon name="refresh" size={18} className="spin" /> : <Icon name="download" size={18} />}
            {status === 'loading' ? 'Menyiapkan format...' : 'Ambil format'}
          </button>
        </div>
      </form>

      <div ref={resultRef} aria-live="polite" style={{ scrollMarginTop: 80 }}>
        {status === 'loading' ? (
          <section className="block stack" aria-label="Sedang menyiapkan format">
            <div className="progress">
              <div className="progress__body">
                <div className="progress__step">Membaca halaman video</div>
                <div className="progress__sub">Menyiapkan pilihan unduhan</div>
              </div>
              <div className="bars" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="sk sk-card" />
            <div className="sk sk-card" style={{ height: 64 }} />
            <div className="sk sk-card" style={{ height: 64 }} />
          </section>
        ) : null}

        {status === 'error' ? (
          <section className="block" role="alert">
            <div className="state">
              <span className="state__ic">
                <Icon name="info" size={22} />
              </span>
              <span className="state__title">Tautan belum bisa diproses</span>
              <span className="state__text">{error}</span>
              <button type="button" className="btn btn--ink btn--sm" onClick={() => void run(input)} style={{ marginTop: 6 }}>
                <GlassFx kind="lens" tone="light" prio={2} />
                <Icon name="refresh" size={16} />
                Coba lagi
              </button>
            </div>
          </section>
        ) : null}

        {status === 'idle' ? (
          <section className="block stack">
            <div className="state">
              <span className="state__ic">
                <Icon name="download" size={22} />
              </span>
              <span className="state__title">Format unduhan muncul di sini</span>
              <span className="state__text">Tanpa akun dan tanpa aplikasi. Pilih platform di atas untuk melihat contoh tautannya.</span>
            </div>
            <div className="card card--soft">
              <p className="card__title" style={{ marginBottom: 10 }}>Cara kerjanya</p>
              <ol className="steps">
                <li>
                  <span className="steps__n">1</span>
                  <span>Salin tautan video atau foto lewat menu <b>Bagikan</b>.</span>
                </li>
                <li>
                  <span className="steps__n">2</span>
                  <span>Tempel di kotak atas, lalu tekan <b>Ambil format</b>.</span>
                </li>
                <li>
                  <span className="steps__n">3</span>
                  <span>Pilih kualitas lalu tekan <b>Unduh</b>. Simpan untuk keperluan pribadi.</span>
                </li>
              </ol>
            </div>
          </section>
        ) : null}

        {status === 'done' && res ? (
          <section className="block stack fadein">
            <div className="section-head" style={{ marginTop: 6 }}>
              <h2>Video sumber</h2>
              <span className="chip chip--line">{res.platformLabel || activePlat.name}</span>
            </div>
            <article className="vcard">
              {res.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="vcard__cover" src={res.thumbnail} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" />
              ) : (
                <span className="vcard__cover" />
              )}
              <div className="vcard__body">
                <span className="vcard__who">{res.author || res.platformLabel || 'video publik'}</span>
                <span className="vcard__title">{res.title || 'Tanpa judul'}</span>
                <span className="vcard__stats">
                  {res.duration ? (
                    <span>
                      <Icon name="clock" size={12} /> {fmtDuration(res.duration)}
                    </span>
                  ) : null}
                  <span>{res.formats.length} format</span>
                </span>
              </div>
            </article>

            {groups.length ? (
              <>
                <div className="seg" role="group" aria-label="Jenis unduhan">
                  {KINDS.map((k) => {
                    const g = groups.find((x) => x.id === k.id);
                    const n = g ? g.items.length : 0;
                    return (
                      <button key={k.id} type="button" aria-pressed={activeGroup?.id === k.id} disabled={!n} onClick={() => n && setKind(k.id)} style={!n ? { opacity: 0.38, cursor: 'not-allowed' } : undefined}>
                        {activeGroup?.id === k.id ? <GlassFx kind="blob" tone="light" prio={2} pos="50% 55%" /> : null}
                        <Icon name={k.icon} size={15} />
                        {k.label} {n ? `(${n})` : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="section-head" style={{ marginTop: 8, marginBottom: 4 }}>
                  <h2 style={{ fontSize: 16 }}>{KINDS.find((k) => k.id === activeGroup?.id)?.label}</h2>
                  <span className="section-head__meta">{activeGroup?.items.length || 0} pilihan</span>
                </div>

                <div className="stack" style={{ gap: 8 }}>
                  {(activeGroup?.items || []).map((f: DlFormat) => (
                    <div className="fmt" key={f.id}>
                      <span className="fmt__kind" aria-hidden="true">
                        {f.kind === 'audio' ? 'AUD' : f.kind === 'image' ? 'IMG' : f.ext ? String(f.ext).toUpperCase().slice(0, 4) : 'VID'}
                      </span>
                      <div className="fmt__body">
                        <div className="fmt__label">{f.label}</div>
                        {f.note || f.size ? (
                          <div className="fmt__meta">
                            {[f.note, f.size ? fmtBytes(f.size) : ''].filter(Boolean).join(' · ')}
                          </div>
                        ) : null}
                      </div>
                      <a
                        className="fmt__go"
                        href={f.dl}
                        download
                        aria-label={`Unduh ${f.label}${res.platformLabel ? ' dari ' + res.platformLabel : ''}`}
                        onClick={() => {
                          playSfx('ok');
                          track('downloader', 'download', { ok: true, p: res.platform });
                        }}
                      >
                        <GlassFx kind="lens" tone="light" prio={4} pos="50% 45%" />
                        <Icon name="download" size={15} />
                        Unduh
                      </a>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="state">
                <span className="state__ic">
                  <Icon name="info" size={22} />
                </span>
                <span className="state__title">Tidak ada format yang bisa diunduh</span>
                <span className="state__text">Konten ini mungkin dikunci, pribadi, atau sudah dihapus.</span>
              </div>
            )}

            <p className="hint">
              Ukuran bisa berbeda sedikit tergantung sumbernya. Kalau tombol Unduh tidak merespons, coba lagi beberapa detik. Tautan CDN memang punya masa berlaku.
            </p>
          </section>
        ) : null}
      </div>

      <div className="block">
        <div className="note">
          <Icon name="shield" size={16} />
          <span>Gunakan hanya untuk konten publik dan keperluan pribadi. Jangan mengunggah ulang karya orang lain tanpa izin.</span>
        </div>
      </div>

      <div aria-live="polite" role="status">
        {toast ? <div className="toast">{toast}</div> : null}
      </div>

      <p className="footnote">All Tool · Downloader</p>
    </>
  );
}
