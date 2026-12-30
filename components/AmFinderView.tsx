'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import GlassFx from './GlassFx';
import PresetCard from './PresetCard';
import VideoSummary from './VideoSummary';
import { clientTemplate, findPresets, loadTemplate, searchSongs } from '@/src/api.js';
import { copyText, errMsg } from '@/lib/client/util';
import { playSfx } from '@/lib/client/sfx';
import { track } from '@/lib/client/track';
import { fmtCount, fmtDuration } from '@/lib/format';
import type { FindResult, TemplateResult, VideoCard } from '@/lib/types';

const CATS = [
  { id: 'populer', label: 'Populer' },
  { id: 'xml', label: 'XML' },
  { id: '5mb', label: '5 MB' },
  { id: 'tutorial', label: 'Tutorial' },
  { id: 'trend', label: 'Trend' },
];

const STEPS = ['Membuka tautan', 'Mengambil data video', 'Membaca komentar dan balasan', 'Menyaring tautan preset'];

type Tab = 'link' | 'template';
type Status = 'idle' | 'loading' | 'done' | 'error';

function Sheet({ item, onClose, onFind }: { item: VideoCard & { play?: string }; onClose: () => void; onFind: (url: string) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="sheet-back" role="dialog" aria-modal="true" aria-label="Pratinjau video template" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet__grip" aria-hidden="true" />
        <div className="sheet__head">
          <span className="sheet__title">Pratinjau</span>
          <button type="button" className="iconbtn iconbtn--sm" onClick={onClose} aria-label="Tutup pratinjau">
            <Icon name="x" size={18} />
          </button>
        </div>

        {item.play ? (
          <video src={item.play} poster={item.cover || undefined} controls playsInline preload="metadata" />
        ) : item.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="sheet__poster" src={item.cover} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="sheet__blank">Cuplikan video tidak tersedia dari katalog. Buka di TikTok untuk melihatnya.</div>
        )}

        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="vcard__who">@{item.author.unique_id} · {fmtCount(item.stats.plays)} tayang · {fmtCount(item.stats.likes)} suka</span>
          <p className="card__title" style={{ fontSize: 16 }}>{item.title || 'Template Alight Motion'}</p>
          {item.music?.title ? (
            <span className="preset__note" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name="music" size={14} /> {item.music.title}
            </span>
          ) : null}
        </div>

        <div className="stack" style={{ marginTop: 14 }}>
          <button type="button" className="btn btn--ink" onClick={() => onFind(item.url)}>
            <GlassFx kind="lens" tone="light" prio={1} pos="50% 45%" />
            <Icon name="spark" size={18} />
            Cari preset dari video ini
          </button>
          <a className="btn btn--ghost" href={item.url} target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={17} />
            Buka di TikTok
          </a>
        </div>
      </div>
    </div>
  );
}

export default function AmFinderView({ initialUrl = '', initialTab = 'link' }: { initialUrl?: string; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [input, setInput] = useState(initialUrl);
  const [status, setStatus] = useState<Status>('idle');
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<FindResult | null>(null);
  const [error, setError] = useState('');
  const [fieldErr, setFieldErr] = useState(false);
  const [toast, setToast] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Template state
  const [cat, setCat] = useState('populer');
  const [tplStatus, setTplStatus] = useState<Status>('idle');
  const [tpl, setTpl] = useState<TemplateResult | null>(null);
  const [tplErr, setTplErr] = useState('');
  const [q, setQ] = useState('');
  const [songStatus, setSongStatus] = useState<Status>('idle');
  const [songs, setSongs] = useState<VideoCard[] | null>(null);
  const [preview, setPreview] = useState<(VideoCard & { play?: string }) | null>(null);
  const tplAbort = useRef<AbortController | null>(null);

  const say = useCallback((m: string) => {
    setToast(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      tplAbort.current?.abort();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const runFind = useCallback(
    async (raw: string) => {
      const text = String(raw || '').trim();
      if (!text) {
        setFieldErr(true);
        setError('Tempel tautan video TikTok dulu, misalnya https://vt.tiktok.com/...');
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
      setResult(null);
      setStep(0);
      playSfx('start');
      const t0 = performance.now();
      const tick = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 1500);
      try {
        const d = (await findPresets(text, { signal: ctl.signal, onStep: () => setStep((s) => Math.max(s, 1)) })) as FindResult;
        if (ctl.signal.aborted) return;
        setResult(d);
        setStatus('done');
        const ok = d.presets.length > 0;
        playSfx(ok ? 'ok' : 'err');
        track('amfind', 'search', { ok, ms: Math.round(performance.now() - t0), r: d.video?.id });
        setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      } catch (e) {
        if (ctl.signal.aborted) return;
        setError(errMsg(e, 'Pencarian gagal. Coba lagi sebentar.'));
        setStatus('error');
        playSfx('err');
      } finally {
        clearInterval(tick);
      }
    },
    []
  );

  // Jalankan otomatis bila datang dari tautan ?url=
  const bootRef = useRef(false);
  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    if (initialUrl && initialTab === 'link') void runFind(initialUrl);
  }, [initialUrl, initialTab, runFind]);

  const switchTab = (t: Tab) => {
    setTab(t);
    if (t === 'template') setPreview(null);
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim()) {
        setInput(t.trim().slice(0, 600));
        say('Tautan ditempel dari papan klip.');
        return;
      }
      say('Papan klip kosong. Salin tautan TikTok dulu.');
    } catch {
      inputRef.current?.focus();
      say('Tempel manual: tekan lama di kotak isian lalu pilih Tempel.');
    }
  };

  const onFindFromSheet = (url: string) => {
    setPreview(null);
    setInput(url);
    setTab('link');
    void runFind(url);
  };

  /* ------------------------------ template ------------------------------ */

  const loadTpl = useCallback(async (c: string) => {
    tplAbort.current?.abort();
    const ctl = new AbortController();
    tplAbort.current = ctl;
    setTplStatus('loading');
    setTplErr('');
    setSongs(null);
    setSongStatus('idle');
    const t0 = performance.now();
    try {
      const d = (await loadTemplate(c, { signal: ctl.signal })) as TemplateResult;
      if (ctl.signal.aborted) return;
      setTpl(d);
      setTplStatus('done');
      track('template', 'view', { ok: true, ms: Math.round(performance.now() - t0), r: c });
      if (!d.items || !d.items.length) playSfx('err');
      // Katalog cadangan tidak menyimpan cover/video (tautannya cepat kedaluwarsa).
      // Kalau perangkat bisa menjangkau sumber langsung, segarkan di belakang layar.
      if (d.via !== 'client') {
        clientTemplate(c, { signal: ctl.signal })
          .then((fresh) => {
            if (ctl.signal.aborted || !fresh || !fresh.items || !fresh.items.length) return;
            setTpl((prev) => {
              if (!prev || prev.cat !== c) return prev;
              const songs = fresh.songs && fresh.songs.length ? fresh.songs : prev.songs;
              return { ...prev, ...fresh, songs: songs || prev.songs };
            });
          })
          .catch(() => {});
      }
    } catch (e) {
      if (ctl.signal.aborted) return;
      setTplErr(errMsg(e, 'Daftar template belum bisa dimuat. Coba lagi.'));
      setTplStatus('error');
      playSfx('err');
    }
  }, []);

  const bootTpl = useRef(false);
  useEffect(() => {
    if (tab !== 'template' || bootTpl.current) return;
    bootTpl.current = true;
    void loadTpl('populer');
  }, [tab, loadTpl]);

  const pickCat = (c: string) => {
    if (c === cat && tplStatus !== 'error') return;
    setCat(c);
    void loadTpl(c);
  };

  const runSong = async () => {
    const query = q.trim();
    if (query.length < 2) {
      say('Tulis minimal dua huruf nama lagu.');
      return;
    }
    setSongStatus('loading');
    try {
      const d = (await searchSongs(query, tpl?.items || [])) as TemplateResult;
      setSongs((d.items || []) as VideoCard[]);
      setSongStatus('done');
      playSfx((d.items || []).length ? 'ok' : 'err');
      track('song', 'search', { ok: (d.items || []).length > 0, r: query.slice(0, 40) });
    } catch (e) {
      setSongStatus('error');
      setTplErr(errMsg(e, 'Pencarian lagu gagal. Coba lagi.'));
      playSfx('err');
    }
  };

  const clearSong = () => {
    setQ('');
    setSongs(null);
    setSongStatus('idle');
  };

  const shown = useMemo(() => (songs ? songs : tpl?.items || []), [songs, tpl]);

  const copyUrl = async () => {
    if (!result) return;
    const ok = await copyText(result.video.url);
    say(ok ? 'Tautan video disalin.' : 'Gagal menyalin tautan.');
  };

  const originText = result?.origin === 'relay' ? 'relay server' : result?.origin === 'direct' ? 'server langsung' : '';
  const viaText = result?.via === 'cache' ? 'simpanan perangkat' : result?.via === 'client' ? 'perangkat' : originText || 'server';
  const viaLabel = result?.via === 'cache' || result?.via === 'client' ? 'Sumber: ' + viaText : 'Sumber: ' + viaText;

  return (
    <>
      <section className="rise" style={{ ['--i' as string]: 0 }}>
        <p className="kicker kicker--mute">Tool 01 · Design</p>
        <h1 className="display" style={{ fontSize: 'clamp(36px, 11vw, 46px)' }}>
          AM Finder<span className="display__dot" aria-hidden="true" />
        </h1>
        <p className="lead">Tempel tautan TikTok. Kami baca deskripsi, komentar, dan balasan kreator untuk menyaring tautan preset Alight Motion yang ada di dalamnya.</p>
      </section>

      <div className="block rise" style={{ ['--i' as string]: 1 }}>
        <div className="seg" role="group" aria-label="Mode AM Finder">
          <button type="button" aria-pressed={tab === 'link'} onClick={() => switchTab('link')}>
            {tab === 'link' ? <GlassFx kind="blob" tone="light" prio={2} pos="50% 55%" /> : null}
            <Icon name="link" size={16} />
            Finder Link
          </button>
          <button type="button" aria-pressed={tab === 'template'} onClick={() => switchTab('template')}>
            {tab === 'template' ? <GlassFx kind="blob" tone="light" prio={2} pos="50% 55%" /> : null}
            <Icon name="layers" size={16} />
            Template
          </button>
        </div>
      </div>

      {tab === 'link' ? (
        <div className="fadein" key="link">
          <form
            className="block"
            onSubmit={(e) => {
              e.preventDefault();
              void runFind(input);
            }}
            noValidate
          >
            <div className={`field${fieldErr ? ' field--err' : ''}`}>
              <label className="field__label" htmlFor="af-input">
                Tautan TikTok
              </label>
              <input
                id="af-input"
                ref={inputRef}
                className="field__input mono"
                style={{ fontSize: 13.5 }}
                type="url"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="https://vt.tiktok.com/..."
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError('');
                }}
                aria-describedby="af-hint"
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
            <p className={`hint${error ? ' hint--err' : ''}`} id="af-hint" role={error ? 'alert' : undefined}>
              {error || 'Boleh tautan panjang, tautan pendek vt.tiktok.com, atau ID video 19 digit.'}
            </p>

            <div style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn--ink" disabled={status === 'loading'}>
                <GlassFx kind="lens" tone="light" prio={2} pos="50% 45%" />
                {status === 'loading' ? <Icon name="refresh" size={18} className="spin" /> : <Icon name="search" size={18} />}
                {status === 'loading' ? 'Mencari preset...' : 'Cari preset'}
              </button>
            </div>
          </form>

          <div ref={resultRef} aria-live="polite" style={{ scrollMarginTop: 80 }}>
            {status === 'loading' ? (
              <section className="block stack" aria-label="Sedang mencari">
                <div className="progress">
                  <div className="progress__body">
                    <div className="progress__step">{STEPS[step]}</div>
                    <div className="progress__sub">Langkah {step + 1} dari {STEPS.length}</div>
                  </div>
                  <div className="bars" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
                <div className="card" style={{ display: 'flex', gap: 12 }}>
                  <div className="sk sk-cover" />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="sk sk-line" style={{ width: '45%' }} />
                    <div className="sk sk-line" style={{ width: '92%' }} />
                    <div className="sk sk-line" style={{ width: '70%' }} />
                  </div>
                </div>
                <div className="sk sk-card" />
              </section>
            ) : null}

            {status === 'error' ? (
              <section className="block" role="alert">
                <div className="state">
                  <span className="state__ic">
                    <Icon name="info" size={22} />
                  </span>
                  <span className="state__title">Belum berhasil</span>
                  <span className="state__text">{error}</span>
                  <button type="button" className="btn btn--ink btn--sm" onClick={() => void runFind(input)} style={{ marginTop: 6 }}>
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
                    <Icon name="link" size={22} />
                  </span>
                  <span className="state__title">Hasil akan muncul di sini</span>
                  <span className="state__text">Cari preset tidak perlu masuk akun. Semua tautan diambil dari video publik.</span>
                </div>
                <div className="card card--soft">
                  <p className="card__title" style={{ marginBottom: 10 }}>Cara kerjanya</p>
                  <ol className="steps">
                    <li>
                      <span className="steps__n">1</span>
                      <span>Salin <b>tautan video TikTok</b> lewat menu Bagikan.</span>
                    </li>
                    <li>
                      <span className="steps__n">2</span>
                      <span>Tempel di kotak atas, lalu tekan <b>Cari preset</b>.</span>
                    </li>
                    <li>
                      <span className="steps__n">3</span>
                      <span>Sistem membaca deskripsi, komentar, dan balasan kreator, lalu menyaring tautan preset: Alight Motion, Drive, atau mirror.</span>
                    </li>
                  </ol>
                </div>
              </section>
            ) : null}

            {status === 'done' && result ? (
              <section className="block stack fadein">
                <div className="section-head" style={{ marginTop: 6 }}>
                  <h2>Video sumber</h2>
                  <button type="button" className="linkish" onClick={copyUrl} style={{ border: 0, gap: 6 }}>
                    <Icon name="copy" size={14} />
                    Salin tautan
                  </button>
                </div>
                <VideoSummary video={result.video} />
                <div className="scanline">
                  <span>{result.video.duration ? fmtDuration(result.video.duration) : 'video'}</span>
                  <span>{result.scan.commentsRead} komentar dibaca</span>
                  {result.scan.repliesRead > 0 ? <span>{result.scan.repliesRead} balasan</span> : null}
                  <span>{result.scan.ms ? (result.scan.ms / 1000).toFixed(1).replace('.', ',') + ' dtk' : 'baru'}</span>
                  <span className="scanline__via">{viaLabel}</span>
                </div>

                <div className="section-head">
                  <h2>Preset ditemukan</h2>
                  <span className="section-head__meta">{result.presets.length} tautan</span>
                </div>

                {result.presets.length ? (
                  <>
                    {result.presets.map((p) => (
                      <PresetCard key={p.url} p={p} onCopied={say} />
                    ))}
                    <p className="hint">
                      Tautan berasal dari isi publik video. Kalau tautan Alight Motion sudah kedaluwarsa, itu di luar kendali kami. Coba tautan lain di daftar.
                    </p>
                  </>
                ) : (
                  <div className="state">
                    <span className="state__ic">
                      <Icon name="search" size={22} />
                    </span>
                    <span className="state__title">Belum ada tautan preset di video ini</span>
                    <span className="state__text">
                      {result.scan.commentsOk
                        ? `Kami sudah membaca ${result.scan.commentsRead} komentar, tetapi tidak menemukan tautan preset yang dikenali. Presetnya mungkin dibagikan lewat pesan pribadi atau video lain.`
                        : 'Komentar video ini tidak bisa dibaca saat ini. Coba lagi nanti atau cari lewat tab Template.'}
                    </span>
                    <div className="stack" style={{ width: '100%', marginTop: 6 }}>
                      <a className="btn btn--ghost btn--sm" href={result.video.url} target="_blank" rel="noopener noreferrer">
                        <Icon name="external" size={16} />
                        Buka video di TikTok
                      </a>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => switchTab('template')}>
                        <Icon name="layers" size={16} />
                        Cari di Template
                      </button>
                    </div>
                  </div>
                )}
              </section>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="fadein" key="template">
          <div className="block">
            <div className="chips" role="group" aria-label="Kategori template">
              {CATS.map((c) => (
                <button key={c.id} type="button" className="chipbtn" aria-pressed={c.id === cat} onClick={() => pickCat(c.id)}>
                  {c.id === cat ? <GlassFx kind="blob" tone="light" prio={4} pos="50% 55%" /> : null}
                  {c.label}
                </button>
              ))}
            </div>

            <form
              style={{ marginTop: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runSong();
              }}
              role="search"
            >
              <div className="field">
                <label className="field__label" htmlFor="af-song">
                  Cari lagu
                </label>
                <input
                  id="af-song"
                  className="field__input"
                  type="search"
                  enterKeyHint="search"
                  placeholder="Judul atau artis lagu"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  autoComplete="off"
                />
                {q ? (
                  <button type="button" className="iconbtn iconbtn--sm" onClick={clearSong} aria-label="Hapus pencarian lagu">
                    <Icon name="x" size={16} />
                  </button>
                ) : null}
                <button type="submit" className="iconbtn iconbtn--sm" aria-label="Cari lagu" disabled={songStatus === 'loading'}>
                  <Icon name={songStatus === 'loading' ? 'refresh' : 'search'} size={17} className={songStatus === 'loading' ? 'spin' : undefined} />
                </button>
              </div>
            </form>
          </div>

          <div className="section-head">
            <h2>{songs ? 'Hasil pencarian lagu' : `Template ${CATS.find((c) => c.id === cat)?.label || ''}`}</h2>
            <span className="section-head__meta">
              {songStatus === 'loading' || tplStatus === 'loading' ? 'memuat' : songs ? `${shown.length} video` : tpl ? `${shown.length} video` : ''}
            </span>
          </div>

          {tplStatus === 'loading' ? (
            <div className="tgrid" aria-label="Memuat template">
              {[0, 1, 2, 3].map((i) => (
                <div className="tpl tpl--sk" key={i}>
                  <div className="tpl__cover sk" style={{ animationDelay: i * 90 + 'ms' }} />
                  <div className="tpl__meta">
                    <div className="sk" style={{ width: '42%' }} />
                    <div className="sk" style={{ width: '86%' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : tplStatus === 'error' && !tpl ? (
            <div className="state" role="alert">
              <span className="state__ic">
                <Icon name="info" size={22} />
              </span>
              <span className="state__title">Daftar template belum bisa dimuat</span>
              <span className="state__text">{tplErr}</span>
              <button type="button" className="btn btn--ink btn--sm" onClick={() => void loadTpl(cat)} style={{ marginTop: 6 }}>
                <Icon name="refresh" size={16} />
                Coba lagi
              </button>
            </div>
          ) : shown.length ? (
            <div className="tgrid">
              {shown.map((v, i) => (
                <button
                  key={v.id}
                  type="button"
                  className="tpl rise"
                  style={{ ['--i' as string]: Math.min(i, 8) }}
                  onClick={() => setPreview(v as VideoCard & { play?: string })}
                  aria-label={`Pratinjau ${v.title || 'template'} oleh @${v.author.unique_id}`}
                >
                  <span className={v.cover ? 'tpl__cover' : 'tpl__cover is-empty'}>
                    {v.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={v.cover}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget;
                          img.style.display = 'none';
                          img.parentElement?.classList.add('is-empty');
                        }}
                      />
                    ) : (
                      <span className="tpl__cover__ph" aria-hidden="true">Alight Motion</span>
                    )}
                    <span className="tpl__play" aria-hidden="true">
                      <Icon name="play" size={13} />
                    </span>
                    {v.duration ? <span className="tpl__dur">{fmtDuration(v.duration)}</span> : null}
                  </span>
                  <span className="tpl__meta">
                    <span className="tpl__who">@{v.author.unique_id}</span>
                    <span className="tpl__title">{v.title || 'Template Alight Motion'}</span>
                    <span className="tpl__stats">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Icon name="heart" size={11} /> {fmtCount(v.stats.likes)}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Icon name="play" size={11} /> {fmtCount(v.stats.plays)}
                      </span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="state">
              <span className="state__ic">
                <Icon name="film" size={22} />
              </span>
              <span className="state__title">{songs ? 'Belum ada yang cocok' : 'Belum ada template di kategori ini'}</span>
              <span className="state__text">
                {songs ? 'Coba kata kunci lain, misalnya nama lagu atau artisnya.' : 'Pilih kategori lain atau muat ulang.'}
              </span>
              {songs ? (
                <button type="button" className="btn btn--ghost btn--sm" onClick={clearSong} style={{ marginTop: 6 }}>
                  Kembali ke daftar
                </button>
              ) : (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => void loadTpl(cat)} style={{ marginTop: 6 }}>
                  <Icon name="refresh" size={16} /> Muat ulang
                </button>
              )}
            </div>
          )}

          {tplStatus === 'error' && tpl ? (
            <p className="hint hint--err" role="alert">
              {tplErr}
            </p>
          ) : null}

          <div className="block">
            <div className="note">
              <Icon name="info" size={16} />
              <span>
                Ketuk kartu untuk pratinjau, lalu pilih <b>Cari preset dari video ini</b>. Daftar template berasal dari video publik bertag Alight Motion.
              </span>
            </div>
          </div>
        </div>
      )}

      <div aria-live="polite" role="status">
        {toast ? <div className="toast">{toast}</div> : null}
      </div>

      {preview && typeof document !== 'undefined'
        ? createPortal(<Sheet item={preview} onClose={() => setPreview(null)} onFind={onFindFromSheet} />, document.body)
        : null}

      <p className="footnote">
        Tool lain: <Link href="/downloader" style={{ textDecoration: 'underline' }}>Downloader</Link>
      </p>
    </>
  );
}
