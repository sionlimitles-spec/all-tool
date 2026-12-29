import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, fmtCount, fmtDuration, isValidTiktokLink } from './api.js';
import {
  Icon,
  Spinner,
  EmptyState,
  ErrorState,
  SkeletonGrid,
  PresetSkeleton,
  useModalA11y,
} from './ui.jsx';

const TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'find', label: 'Finder', icon: 'link' },
  { id: 'unduh', label: 'Unduh', icon: 'download' },
];

const CATS = [
  { k: 'populer', t: 'Populer' },
  { k: 'xml', t: 'XML' },
  { k: '5mb', t: '5 MB' },
  { k: 'tutorial', t: 'Tutorial' },
  { k: 'trend', t: 'Trend' },
];

const HIST_KEY = 'alltool.amfind.history.v2';

/* --------------------------------- helpers -------------------------------- */

function useFetch(action, params, enabled = true) {
  const key = action + '|' + JSON.stringify(params || {});
  const [state, setState] = useState({ status: enabled ? 'loading' : 'idle', data: null, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState({ status: 'idle', data: null, error: null });
      return undefined;
    }
    const ctl = new AbortController();
    let alive = true;
    setState({ status: 'loading', data: null, error: null });
    api(action, params, { signal: ctl.signal })
      .then((d) => {
        if (alive) setState({ status: 'ok', data: d, error: null });
      })
      .catch((e) => {
        if (!alive || (e && e.code === 'ABORTED')) return;
        setState({ status: 'error', data: null, error: e });
      });
    return () => {
      alive = false;
      ctl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, retry };
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* lanjut ke cara lama */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function prettyUrl(u) {
  const s = String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  if (s.length <= 48) return s;
  return s.slice(0, 30) + '…' + s.slice(-14);
}

// Link Google Drive diubah ke endpoint unduh langsung. Link lain dibuka apa adanya.
function downloadHref(p) {
  const m = /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/.exec(p.url || '');
  if (p.kind === 'drive' && m) return 'https://drive.google.com/uc?export=download&id=' + m[1];
  return p.url;
}

function loadHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function pushHistory(entry) {
  try {
    const cur = loadHistory().filter((x) => x.url !== entry.url);
    cur.unshift(entry);
    localStorage.setItem(HIST_KEY, JSON.stringify(cur.slice(0, 6)));
  } catch {
    /* penyimpanan bisa dimatikan */
  }
}

/* --------------------------------- atoms ---------------------------------- */

function Avatar({ src, name, size = 34 }) {
  const [bad, setBad] = useState(false);
  const initial = String(name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {src && !bad ? <img src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} /> : initial}
    </span>
  );
}

function Chip({ active, onClick, children, ...rest }) {
  return (
    <button type="button" className={'chip' + (active ? ' is-on' : '')} aria-pressed={active} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}

function VideoCard({ item, onOpen }) {
  const [bad, setBad] = useState(false);
  return (
    <button
      type="button"
      className="tcard"
      onClick={() => onOpen(item)}
      aria-label={'Lihat video dan cari preset: ' + (item.title || 'video TikTok oleh @' + item.author.unique_id)}
    >
      <span className="tcard__cover">
        {item.cover && !bad ? (
          <img src={item.cover} alt="" width="264" height="330" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} />
        ) : (
          <span className="tcard__noimg">
            <Icon name="play" size={26} />
          </span>
        )}
        <span className="tcard__shade" aria-hidden="true" />
        <span className="tcard__stat tcard__stat--play">
          <Icon name="play" size={12} />
          {fmtCount(item.stats.plays)}
        </span>
        {item.duration ? <span className="tcard__stat tcard__stat--dur">{fmtDuration(item.duration)}</span> : null}
        <span className="tcard__cta" aria-hidden="true">
          <Icon name="search" size={15} />
          Lihat preset
        </span>
      </span>
      <span className="tcard__body">
        <span className="tcard__title">{item.title || 'Tanpa judul'}</span>
        <span className="tcard__meta">
          <span className="tcard__author">@{item.author.unique_id}</span>
          <span className="tcard__likes">
            <Icon name="heart" size={13} />
            {fmtCount(item.stats.likes)}
          </span>
        </span>
      </span>
    </button>
  );
}

const KIND_ICON = { alight: 'link', drive: 'drive', mirror: 'link' };

function PresetItem({ p, onCopy }) {
  const isDrive = p.kind === 'drive';
  return (
    <li className="preset">
      <div className="preset__top">
        <span className={'plabel plabel--' + p.kind}>
          <Icon name={KIND_ICON[p.kind] || 'link'} size={14} />
          {p.label}
        </span>
        {p.tags && p.tags.length
          ? p.tags.map((t) => (
              <span className={'ptag' + (t === '5MB' ? ' ptag--5mb' : '')} key={t}>
                {t}
              </span>
            ))
          : null}
      </div>
      {p.note ? <p className="preset__note">{p.note}</p> : null}
      <p className="preset__url" title={p.url}>
        {prettyUrl(p.url)}
      </p>
      <p className="preset__meta">
        Dari {p.fromLabel}
        {p.author && p.author.unique_id ? ' · @' + p.author.unique_id : ''}
        {p.likes ? ' · ' + fmtCount(p.likes) + ' suka' : ''}
      </p>
      <div className="preset__acts">
        <a className="btn btn-primary btn-sm" href={downloadHref(p)} target="_blank" rel="noopener noreferrer nofollow">
          <Icon name={isDrive ? 'download' : 'external'} size={16} />
          {isDrive ? 'Unduh file' : 'Buka link'}
        </a>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => onCopy(p.url)}>
          <Icon name="copy" size={16} />
          Salin
        </button>
      </div>
    </li>
  );
}

function ScanLine({ scan }) {
  if (!scan) return null;
  const parts = [];
  parts.push(scan.commentsRead + ' dari ' + scan.commentsTotal + ' komentar dibaca');
  if (scan.repliesRead) parts.push(scan.repliesRead + ' balasan diperiksa');
  if (scan.ms) parts.push((scan.ms / 1000).toFixed(1).replace('.', ',') + ' detik');
  return (
    <p className="scanline">
      <Icon name="info" size={14} />
      <span>
        {parts.join(' · ')}
        {scan.commentsOk === false ? ' · komentar tidak bisa dibaca saat ini' : ''}
      </span>
    </p>
  );
}

function PresetResults({ data, onCopy, emptyNote }) {
  const presets = data.presets || [];
  if (presets.length) {
    return (
      <>
        <ul className="plist">
          {presets.map((p) => (
            <PresetItem p={p} key={p.url} onCopy={onCopy} />
          ))}
        </ul>
        <ScanLine scan={data.scan} />
      </>
    );
  }
  return (
    <>
      <EmptyState icon="link" title="Belum ada link preset yang ketemu">
        {data.video && data.video.title && /bio/i.test(data.video.title)
          ? 'Video ini menyebut preset ada di bio. Bio kreator belum bisa dibaca dari sini. '
          : ''}
        {emptyNote || 'Coba buka komentar video di TikTok, atau pilih video lain di Home.'}
      </EmptyState>
      <ScanLine scan={data.scan} />
    </>
  );
}

/* ------------------------------ preview sheet ----------------------------- */

function PreviewSheet({ item, onClose, notify }) {
  const ref = useRef(null);
  useModalA11y(ref, onClose, true);
  const hasPre = Array.isArray(item.presets);
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState(() =>
    hasPre ? { status: 'ok', data: { presets: item.presets, scan: item.scan || null }, error: null } : { status: 'loading', data: null, error: null }
  );
  const [playing, setPlaying] = useState(false);
  const [videoBad, setVideoBad] = useState(false);
  const [imgBad, setImgBad] = useState(false);

  useEffect(() => {
    if (hasPre) return undefined;
    const ctl = new AbortController();
    let alive = true;
    setState({ status: 'loading', data: null, error: null });
    api('find', { url: item.url }, { signal: ctl.signal })
      .then((d) => {
        if (alive) setState({ status: 'ok', data: d, error: null });
      })
      .catch((e) => {
        if (!alive || (e && e.code === 'ABORTED')) return;
        setState({ status: 'error', data: null, error: e });
      });
    return () => {
      alive = false;
      ctl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.url, nonce, hasPre]);

  const v = (state.data && state.data.video) || null;
  const title = (v && v.title) || item.title || 'Video TikTok';
  const author = (v && v.author) || item.author;
  const stats = (v && v.stats) || item.stats;
  const cover = (v && v.cover) || item.cover;
  const play = (v && v.play) || item.play || '';
  const music = (v && v.music) || item.music || {};
  const dur = (v && v.duration) || item.duration;
  const canPlay = !!play && !videoBad;

  const onCopy = async (url) => {
    const ok = await copyText(url);
    notify(ok ? 'Link disalin ke clipboard' : 'Gagal menyalin, salin manual dari alamat di atas');
  };

  return (
    <div className="sheet-wrap">
      <button type="button" className="sheet-backdrop" aria-label="Tutup pratinjau" onClick={onClose} tabIndex={-1} />
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="pv-title" ref={ref} tabIndex={-1}>
        <div className="sheet__head">
          <span className="sheet__grab" aria-hidden="true" />
          <p className="eyebrow">Pratinjau</p>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Tutup pratinjau" data-autofocus>
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className="sheet__scroll">
          <div className="pv-cover">
            {playing && canPlay ? (
              <video
                className="pv-video"
                src={play}
                poster={cover || undefined}
                controls
                autoPlay
                playsInline
                width="360"
                height="480"
                onError={() => {
                  setVideoBad(true);
                  setPlaying(false);
                }}
              />
            ) : (
              <>
                {cover && !imgBad ? (
                  <img src={cover} alt="" width="360" height="225" decoding="async" referrerPolicy="no-referrer" onError={() => setImgBad(true)} />
                ) : (
                  <span className="pv-cover__noimg">
                    <Icon name="play" size={34} />
                  </span>
                )}
                <span className="pv-cover__shade" aria-hidden="true" />
                {canPlay ? (
                  <button type="button" className="pv-playbtn" onClick={() => setPlaying(true)} aria-label="Putar video di sini">
                    <Icon name="play" size={26} />
                  </button>
                ) : null}
                {dur ? <span className="pv-cover__dur">{fmtDuration(dur)}</span> : null}
                <div className="pv-cover__author">
                  <Avatar src={author.avatar} name={author.nickname || author.unique_id} size={36} />
                  <span>
                    <span className="pv-name">{author.nickname || author.unique_id}</span>
                    <span className="pv-id">@{author.unique_id}</span>
                  </span>
                </div>
              </>
            )}
          </div>

          {videoBad ? (
            <p className="fine">
              Video tidak bisa diputar langsung di sini. Pakai tombol Buka di TikTok di bawah.
            </p>
          ) : null}

          <h2 className="pv-title" id="pv-title">
            {title}
          </h2>

          <div className="pv-stats">
            <div className="pv-stat">
              <span className="pv-stat__n">{fmtCount(stats.plays)}</span>
              <span className="pv-stat__l">Tayangan</span>
            </div>
            <div className="pv-stat">
              <span className="pv-stat__n">{fmtCount(stats.likes)}</span>
              <span className="pv-stat__l">Suka</span>
            </div>
            <div className="pv-stat">
              <span className="pv-stat__n">{fmtCount(stats.comments)}</span>
              <span className="pv-stat__l">Komentar</span>
            </div>
          </div>

          {music.title ? (
            <p className="pv-music">
              <Icon name="music" size={15} />
              <span>{music.title}</span>
              {music.author ? <span className="pv-music__by"> · {music.author}</span> : null}
            </p>
          ) : null}

          <div className="pv-acts">
            <a className="btn btn-soft btn-block" href={item.url} target="_blank" rel="noopener noreferrer">
              <Icon name="external" size={17} />
              Buka di TikTok
            </a>
          </div>

          <div className="pv-sec">
            <div className="sec-head">
              <h3>Link preset</h3>
              {state.status === 'loading' ? (
                <span className="scanning">
                  <Spinner size={14} />
                  Memindai
                </span>
              ) : null}
              {state.status === 'ok' ? <span className="countpill">{state.data.presets.length} link</span> : null}
            </div>

            {state.status === 'loading' ? (
              <>
                <p className="hint">Membaca deskripsi, komentar, dan balasan video ini. Bisa beberapa detik.</p>
                <PresetSkeleton />
              </>
            ) : null}

            {state.status === 'error' ? <ErrorState error={state.error} onRetry={() => setNonce((n) => n + 1)} /> : null}

            {state.status === 'ok' ? <PresetResults data={state.data} onCopy={onCopy} /> : null}
          </div>

          <p className="fine">
            Diambil dari teks publik video: deskripsi, komentar, dan balasan yang dikembalikan sumber data. Jumlah komentar yang
            terbaca bisa terbatas.
          </p>
        </div>
      </section>
    </div>
  );
}

/* --------------------------------- Home ----------------------------------- */

function HomeScreen({ onOpen }) {
  const [cat, setCat] = useState('populer');
  const tpl = useFetch('template', { cat });
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [qErr, setQErr] = useState('');
  const song = useFetch('song', { q: query }, !!query);

  const runSong = (value) => {
    const v = String(value || '').trim();
    if (v.length < 2) {
      setQErr('Ketik minimal 2 huruf judul lagu.');
      return;
    }
    setQErr('');
    setQ(v);
    setQuery(v);
  };

  const clearSong = () => {
    setQuery('');
    setQ('');
    setQErr('');
  };

  const onSubmit = (e) => {
    e.preventDefault();
    runSong(q);
  };

  const songs = query ? (song.data && song.data.songs) || [] : (tpl.data && tpl.data.songs) || [];
  const items = query ? (song.data && song.data.items) || [] : (tpl.data && tpl.data.items) || [];
  const st = query ? song : tpl;

  return (
    <div className="screen">
      <header className="page-head">
        <p className="eyebrow">Feed preset</p>
        <h1 className="page-title">Preset Alight Motion</h1>
        <p className="page-desc">Video preset dari TikTok, siap dilihat dan diambil linknya. Ketuk kartu buat lihat videonya.</p>
      </header>

      <form className="searchbar" role="search" onSubmit={onSubmit}>
        <span className="searchbar__ic" aria-hidden="true">
          <Icon name="music" size={18} />
        </span>
        <label className="sr-only" htmlFor="song-q">
          Cari template berdasarkan judul lagu
        </label>
        <input
          id="song-q"
          name="song"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={60}
          placeholder="Cari judul lagu, mis. rewind…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (qErr) setQErr('');
          }}
          aria-describedby="song-help"
          aria-invalid={qErr ? 'true' : undefined}
        />
        {q ? (
          <button type="button" className="searchbar__btn" onClick={clearSong} aria-label="Hapus pencarian lagu">
            <Icon name="x" size={17} />
          </button>
        ) : null}
        <button type="submit" className="searchbar__btn searchbar__btn--go" aria-label="Cari lagu">
          <Icon name="search" size={18} />
        </button>
      </form>
      {qErr ? (
        <p className="formerr" id="song-help" role="alert">
          {qErr}
        </p>
      ) : (
        <p className="help" id="song-help">
          Ketik judul lagu buat cari preset yang memakainya. Hasil diambil dari indeks video Alight Motion.
        </p>
      )}

      {query ? (
        <section className="result" aria-labelledby="songres-title">
          <div className="res-head">
            <h2 id="songres-title">Lagu: {query}</h2>
            {st.status === 'ok' ? <span className={'countpill' + (items.length ? ' countpill--ok' : '')}>{items.length} video</span> : null}
          </div>

          {st.status === 'loading' ? (
            <div className="state-card state-card--load" role="status" aria-live="polite">
              <Spinner size={22} />
              <p className="state-title">Mencocokkan lagu dengan indeks template…</p>
              <p className="state-body">Biasanya selesai dalam beberapa detik.</p>
            </div>
          ) : null}

          {st.status === 'error' ? <ErrorState error={st.error} onRetry={st.retry} /> : null}

          {st.status === 'ok' && items.length ? (
            <>
              <p className="resultmeta">
                Dari indeks {st.data.indexCount} template Alight Motion · {items.length} cocok
                {st.data.directOk ? ' · termasuk hasil pencarian TikTok' : ''}
              </p>
              <div className="tgrid">
                {items.map((it) => (
                  <VideoCard item={it} key={it.id} onOpen={onOpen} />
                ))}
              </div>
            </>
          ) : null}

          {st.status === 'ok' && !items.length ? (
            <EmptyState
              icon="music"
              title="Belum ada template di indeks yang cocok"
              action={
                <button type="button" className="btn btn-soft btn-sm" onClick={clearSong}>
                  Kembali ke feed
                </button>
              }
            >
              Indeks saat ini berisi {st.data.indexCount} video dari hashtag template Alight Motion, jadi belum mencakup semua TikTok. Coba
              kata kunci yang lebih pendek, misalnya satu kata saja.
            </EmptyState>
          ) : null}

          {st.status === 'loading' ? <SkeletonGrid count={4} /> : null}

          {st.status === 'ok' && songs.length ? (
            <div className="songpick">
              <p className="songpick__label">
                <Icon name="music" size={13} /> Lagu yang muncul di indeks
              </p>
              <div className="chips chips--tight">
                {songs.map((s) => (
                  <Chip key={s.title} active={query.toLowerCase() === s.title.toLowerCase()} onClick={() => runSong(s.title)}>
                    {s.title}
                  </Chip>
                ))}
              </div>
            </div>
          ) : null}

          <div className="res-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearSong}>
              Tutup pencarian lagu
            </button>
          </div>
        </section>
      ) : (
        <section aria-labelledby="feed-title">
          <div className="sec-head">
            <h2 id="feed-title">Jelajahi preset</h2>
            <span className="sec-note">dari hashtag TikTok</span>
          </div>
          <div className="chips" role="group" aria-label="Kategori preset">
            {CATS.map((c) => (
              <Chip key={c.k} active={cat === c.k} onClick={() => setCat(c.k)}>
                {c.t}
              </Chip>
            ))}
          </div>

          {tpl.status === 'loading' ? (
            <>
              <p className="sr-only" role="status" aria-live="polite">
                Memuat preset…
              </p>
              <SkeletonGrid count={6} />
            </>
          ) : null}

          {tpl.status === 'error' ? <ErrorState error={tpl.error} onRetry={tpl.retry} /> : null}

          {tpl.status === 'ok' && items.length ? (
            <>
              {songs.length ? (
                <div className="songpick">
                  <p className="songpick__label">
                    <Icon name="music" size={13} /> Lagu di kategori ini
                  </p>
                  <div className="chips chips--tight">
                    {songs.map((s) => (
                      <Chip key={s.title} onClick={() => runSong(s.title)}>
                        {s.title}
                      </Chip>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="tgrid">
                {items.map((it) => (
                  <VideoCard item={it} key={it.id} onOpen={onOpen} />
                ))}
              </div>
              <p className="fine">Diurutkan dari video yang paling banyak dipakai di tag ini. Data dari sumber publik TikTok.</p>
            </>
          ) : null}

          {tpl.status === 'ok' && !items.length ? (
            <EmptyState
              icon="grid"
              title="Belum ada video untuk kategori ini"
              action={
                <button type="button" className="btn btn-soft btn-sm" onClick={tpl.retry}>
                  Muat ulang
                </button>
              }
            >
              Sumber data sedang tidak mengirim video untuk tag ini. Coba kategori lain.
            </EmptyState>
          ) : null}
        </section>
      )}
    </div>
  );
}

/* --------------------------------- Unduh ---------------------------------- */

function UnduhScreen({ onOpen, notify }) {
  const { status, data, error, retry } = useFetch('unduh', {});
  const groups = (data && data.groups) || [];
  const onCopy = async (link) => {
    const ok = await copyText(link);
    notify(ok ? 'Link disalin ke clipboard' : 'Gagal menyalin, salin manual dari alamat di atas');
  };

  return (
    <div className="screen">
      <header className="page-head">
        <p className="eyebrow">Ambil preset</p>
        <h1 className="page-title">Unduh preset</h1>
        <p className="page-desc">Kumpulan preset yang linknya sudah ditemukan di video TikTok. Pilih paket, lalu unduh file XML atau buka link Alight Motion-nya.</p>
      </header>

      {status === 'loading' ? (
        <div className="state-card state-card--load" role="status" aria-live="polite">
          <Spinner size={22} />
          <p className="state-title">Menyiapkan daftar preset…</p>
          <p className="state-body">Membaca beberapa video TikTok sekaligus. Saat pertama dibuka bisa sampai sekitar 20 detik, setelah itu daftar tersimpan.</p>
          <PresetSkeleton />
        </div>
      ) : null}

      {status === 'error' ? <ErrorState error={error} onRetry={retry} /> : null}

      {status === 'ok' && !groups.length ? (
        <EmptyState icon="download" title="Belum ada preset yang siap diunduh" action={<button type="button" className="btn btn-soft btn-sm" onClick={retry}>Muat ulang</button>}>
          Coba lagi sebentar lagi, atau tempel link video sendiri di tab Finder.
        </EmptyState>
      ) : null}

      {status === 'ok' && groups.length ? (
        <>
          <p className="resultmeta">
            {groups.length} video · {data.links} link preset
          </p>
          <div className="packlist">
            {groups.map((g) => (
              <article className="pack" key={g.video.id} aria-labelledby={'pack-' + g.video.id}>
                <div className="pack__head">
                  <button
                    type="button"
                    className="pack__thumb"
                    onClick={() => onOpen({ ...g.video, presets: g.presets, scan: g.scan })}
                    aria-label={'Putar video ' + (g.video.title || '@' + g.video.author.unique_id)}
                  >
                    {g.video.cover ? <img src={g.video.cover} alt="" width="78" height="104" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <Icon name="play" size={22} />}
                    <span className="pack__play" aria-hidden="true">
                      <Icon name="play" size={13} />
                    </span>
                  </button>
                  <div className="pack__meta">
                    <p className="pack__author">@{g.video.author.unique_id}</p>
                    <h2 className="pack__title" id={'pack-' + g.video.id}>
                      {g.video.title || 'Tanpa judul'}
                    </h2>
                    <p className="pack__sub">
                      {g.presets.length} link preset · {fmtCount(g.video.stats.likes)} suka
                    </p>
                  </div>
                </div>
                <ul className="plist plist--tight">
                  {g.presets.map((p) => (
                    <PresetItem p={p} key={p.url} onCopy={onCopy} />
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <p className="fine">Daftar ini dikurasi manual dari video yang link presetnya publik di deskripsi atau komentar. Link bisa kedaluwarsa kapan saja.</p>
        </>
      ) : null}
    </div>
  );
}

/* --------------------------------- Finder --------------------------------- */

const LOAD_STEPS = ['Mengambil data video', 'Membaca deskripsi', 'Memindai komentar', 'Memeriksa balasan'];

function FindScreen({ onOpen, notify }) {
  const [url, setUrl] = useState('');
  const [formErr, setFormErr] = useState('');
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | loading | ok | error
  const [err, setErr] = useState(null);
  const [step, setStep] = useState(0);
  const [hist, setHist] = useState(() => loadHistory());
  const ctlRef = useRef(null);

  useEffect(() => {
    if (status !== 'loading') return undefined;
    setStep(0);
    const t = setInterval(() => setStep((s) => (s + 1) % LOAD_STEPS.length), 1600);
    return () => clearInterval(t);
  }, [status]);

  useEffect(() => () => { if (ctlRef.current) ctlRef.current.abort(); }, []);

  const run = async (raw) => {
    const value = String(raw ?? url).trim();
    if (!value) {
      setFormErr('Tempel dulu link video TikTok-nya.');
      return;
    }
    if (!isValidTiktokLink(value)) {
      setFormErr('Itu bukan link TikTok. Contoh yang benar: https://vt.tiktok.com/… atau https://www.tiktok.com/@user/video/…');
      return;
    }
    setFormErr('');
    if (ctlRef.current) ctlRef.current.abort();
    const ctl = new AbortController();
    ctlRef.current = ctl;
    setStatus('loading');
    setErr(null);
    setResult(null);
    try {
      const d = await api('find', { url: value }, { signal: ctl.signal });
      setResult(d);
      setStatus('ok');
      pushHistory({
        url: d.video.url,
        title: d.video.title || 'Video TikTok',
        creator: d.video.author.unique_id,
        presetCount: d.presets.length,
        cover: d.video.cover,
        t: Date.now(),
      });
      setHist(loadHistory());
    } catch (e) {
      if (e && e.code === 'ABORTED') return;
      setErr(e);
      setStatus('error');
    }
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) {
        setUrl(t.trim());
        setFormErr('');
      } else {
        notify('Clipboard kosong');
      }
    } catch {
      notify('Clipboard tidak bisa dibaca. Tempel manual dengan menekan lama kolom.');
    }
  };

  const onCopy = async (link) => {
    const ok = await copyText(link);
    notify(ok ? 'Link disalin ke clipboard' : 'Gagal menyalin, salin manual dari alamat di atas');
  };

  return (
    <div className="screen">
      <header className="page-head">
        <p className="eyebrow">Tempel link TikTok</p>
        <h1 className="page-title">Finder link</h1>
        <p className="page-desc">Tempel link video TikTok. Link preset Alight Motion dicari di deskripsi, komentar, dan balasan komentarnya.</p>
      </header>

      <form
        className="findbox"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <label className="sr-only" htmlFor="am-url">
          Link video TikTok
        </label>
        <div className={'findbox__field' + (formErr ? ' has-err' : '')}>
          <span className="findbox__ic" aria-hidden="true">
            <Icon name="link" size={18} />
          </span>
          <input
            id="am-url"
            name="tiktok-url"
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck="false"
            placeholder="Tempel link TikTok di sini…"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (formErr) setFormErr('');
            }}
            aria-describedby={formErr ? 'am-err' : 'am-help'}
            aria-invalid={formErr ? 'true' : undefined}
          />
          <button type="button" className="findbox__paste" onClick={paste}>
            <Icon name="clipboard" size={16} />
            Tempel
          </button>
        </div>
        <button type="submit" className="btn btn-primary btn-block" disabled={status === 'loading'}>
          {status === 'loading' ? <Spinner size={18} /> : <Icon name="search" size={18} />}
          {status === 'loading' ? 'Mencari preset…' : 'Cari preset'}
        </button>
        {formErr ? (
          <p className="formerr" id="am-err" role="alert">
            {formErr}
          </p>
        ) : (
          <p className="help" id="am-help">
            Mendukung link vt.tiktok.com, vm.tiktok.com, dan tautan video biasa.
          </p>
        )}
      </form>

      {status === 'loading' ? (
        <div className="state-card state-card--load" role="status" aria-live="polite">
          <Spinner size={22} />
          <p className="state-title">{LOAD_STEPS[step]}…</p>
          <ol className="loadsteps" aria-hidden="true">
            {LOAD_STEPS.map((s, i) => (
              <li key={s} className={i === step ? 'is-now' : i < step ? 'is-done' : ''}>
                {s}
              </li>
            ))}
          </ol>
          <div className="loadsk">
            <PresetSkeleton />
          </div>
        </div>
      ) : null}

      {status === 'error' ? <ErrorState error={err} onRetry={() => run()} /> : null}

      {status === 'ok' && result ? (
        <section className="result" aria-labelledby="res-title">
          <h2 className="sr-only" id="res-title">
            Hasil pencarian preset
          </h2>

          <div className="vcard">
            <button type="button" className="vcard__thumb" onClick={() => onOpen({ ...result.video, presets: result.presets, scan: result.scan })} aria-label="Lihat pratinjau video">
              {result.video.cover ? <img src={result.video.cover} alt="" width="92" height="116" referrerPolicy="no-referrer" /> : <Icon name="play" size={24} />}
              <span className="vcard__play" aria-hidden="true">
                <Icon name="play" size={14} />
              </span>
            </button>
            <div className="vcard__body">
              <p className="vcard__author">
                <Avatar src={result.video.author.avatar} name={result.video.author.nickname} size={24} />
                <span>@{result.video.author.unique_id}</span>
              </p>
              <p className="vcard__title">{result.video.title || 'Tanpa judul'}</p>
              <p className="vcard__stats">
                <span>
                  <Icon name="play" size={13} /> {fmtCount(result.video.stats.plays)}
                </span>
                <span>
                  <Icon name="heart" size={13} /> {fmtCount(result.video.stats.likes)}
                </span>
                <span>
                  <Icon name="chat" size={13} /> {fmtCount(result.video.stats.comments)}
                </span>
                {result.video.music && result.video.music.title ? (
                  <span className="vcard__music">
                    <Icon name="music" size={13} /> {result.video.music.title}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="res-head">
            <h3>Link preset</h3>
            <span className={'countpill' + (result.presets.length ? ' countpill--ok' : '')}>{result.presets.length} link</span>
          </div>

          <PresetResults data={result} onCopy={onCopy} />

          <div className="res-actions">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => onOpen({ ...result.video, presets: result.presets, scan: result.scan })}
            >
              <Icon name="external" size={16} />
              Lihat pratinjau video
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setResult(null);
                setStatus('idle');
                setUrl('');
              }}
            >
              Cari video lain
            </button>
          </div>
        </section>
      ) : null}

      {status === 'idle' && hist.length > 0 ? (
        <section className="sec" aria-labelledby="hist-title">
          <div className="sec-head">
            <h2 id="hist-title">Pencarian terakhir</h2>
            <button
              type="button"
              className="linkbtn"
              onClick={() => {
                try {
                  localStorage.removeItem(HIST_KEY);
                } catch {
                  /* noop */
                }
                setHist([]);
              }}
            >
              Bersihkan
            </button>
          </div>
          <ul className="histlist">
            {hist.map((h) => (
              <li key={h.url}>
                <button
                  type="button"
                  className="histrow"
                  onClick={() => {
                    setUrl(h.url);
                    run(h.url);
                  }}
                >
                  <span className="histrow__cover">
                    {h.cover ? <img src={h.cover} alt="" width="44" height="54" loading="lazy" referrerPolicy="no-referrer" /> : <Icon name="play" size={16} />}
                  </span>
                  <span className="histrow__txt">
                    <span className="histrow__t">{h.title}</span>
                    <span className="histrow__d">
                      @{h.creator} · {h.presetCount} link preset
                    </span>
                  </span>
                  <Icon name="chevron" size={17} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {status === 'idle' ? (
        <section className="sec" aria-labelledby="tip-title">
          <div className="sec-head">
            <h2 id="tip-title">Biar hasilnya maksimal</h2>
          </div>
          <ul className="tips">
            <li>
              <Icon name="check" size={16} />
              Pakai link video yang komentarnya banyak. Link preset biasanya ditaruh kreator di komentar atau balasan.
            </li>
            <li>
              <Icon name="check" size={16} />
              Kalau video menyebut &ldquo;preset di bio&rdquo;, buka profil kreatornya karena bio belum selalu bisa dibaca dari sini.
            </li>
            <li>
              <Icon name="check" size={16} />
              Link Google Drive biasanya file XML. Link alight.link tinggal dibuka lalu di-import ke Alight Motion.
            </li>
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/* ---------------------------------- shell --------------------------------- */

export default function App() {
  const [tab, setTab] = useState(() => {
    const h = (typeof location !== 'undefined' && location.hash || '').replace('#', '');
    return TABS.some((t) => t.id === h) ? h : 'home';
  });
  const [preview, setPreview] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    try {
      const onHash = () => {
        const h = (location.hash || '').replace('#', '');
        if (TABS.some((t) => t.id === h)) setTab(h);
      };
      window.addEventListener('hashchange', onHash);
      return () => window.removeEventListener('hashchange', onHash);
    } catch {
      return undefined;
    }
  }, []);

  const go = useCallback((id) => {
    setTab(id);
    try {
      history.replaceState(null, '', '#' + id);
    } catch {
      /* noop */
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const notify = useCallback((msg) => {
    setToast({ msg, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  return (
    <div className="app">
      <a className="skip" href="#main">
        Lewati ke konten
      </a>
      <header className="top">
        <button type="button" className="brand" onClick={() => go('home')} aria-label="ALLTOOL, ke beranda">
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M12 3.2 14 9l5.8 2-5.8 2-2 5.8L10 13l-5.8-2L10 9z" fill="currentColor" />
            </svg>
          </span>
          <span className="brand__name">ALLTOOL</span>
          <span className="brand__badge">BETA</span>
        </button>
        <span className="top__note">Semua alat, satu tempat</span>
      </header>

      <main className="main" id="main" tabIndex={-1}>
        {tab === 'home' ? <HomeScreen onOpen={setPreview} /> : null}
        {tab === 'find' ? <FindScreen onOpen={setPreview} notify={notify} /> : null}
        {tab === 'unduh' ? <UnduhScreen onOpen={setPreview} notify={notify} /> : null}
      </main>

      <nav className="dock" aria-label="Navigasi utama">
        <ul className="dock__list">
          {TABS.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className={'dock__btn' + (tab === t.id ? ' is-on' : '')}
                aria-current={tab === t.id ? 'page' : undefined}
                onClick={() => go(t.id)}
              >
                <span className="dock__ic">
                  <Icon name={t.icon} size={21} />
                </span>
                <span className="dock__label">{t.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {preview ? <PreviewSheet item={preview} onClose={() => setPreview(null)} notify={notify} /> : null}

      <div className={'toast' + (toast ? ' is-on' : '')} role="status" aria-live="polite">
        {toast ? toast.msg : ''}
      </div>
    </div>
  );
}
