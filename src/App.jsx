import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon, Spinner, StateCard, SkeletonGrid, PresetSkeleton, useModalA11y } from './ui.jsx';
import {
  appError, downloadMeta, fmtCount, fmtDuration, findPresets, loadTemplate, searchSongs,
} from './api.js';
import { detectPlatform, fmtBytes, platformLabel } from './lib/downloader.js';
import { TEMPLATE_CATS, parseFindInput } from './lib/amfind.js';
import seedData from './data/seed.json';

/* --------------------------------- data ---------------------------------- */

const CATEGORIES = [
  { id: 'anime', label: 'Anime', icon: 'film' },
  { id: 'komik', label: 'Komik', icon: 'book' },
  { id: 'downloader', label: 'Downloader', icon: 'download' },
  { id: 'utility', label: 'Utility', icon: 'wrench' },
  { id: 'design', label: 'Design', icon: 'palette' },
  { id: 'ai', label: 'AI Tools', icon: 'spark' },
];

const CATALOG = [
  { id: 'am-finder', name: 'AM Finder', cat: 'design', status: 'aktif', icon: 'spark', tone: 'teal', badge: 'Aktif', href: '#/am-finder/link', sub: 'Design · Finder Link & Template', foot: 'Gratis', kw: 'alight motion preset tiktok finder xml 5mb template link link preset' },
  { id: 'palet', name: 'Palet Warna', cat: 'design', status: 'segera', icon: 'palette', tone: 'rose', sub: 'Design · untuk konten dan poster', kw: 'warna color palette desain' },
  { id: 'jadwal-anime', name: 'Jadwal Anime', cat: 'anime', status: 'segera', icon: 'film', tone: 'violet', sub: 'Anime · jadwal rilis mingguan', kw: 'anime jadwal rilis ongoing' },
  { id: 'komik', name: 'Komik Digital', cat: 'komik', status: 'segera', icon: 'book', tone: 'amber', sub: 'Komik · katalog dan baca', kw: 'komik manga manhwa baca' },
  { id: 'downloader', name: 'Downloader', cat: 'downloader', status: 'aktif', icon: 'download', tone: 'blue', badge: 'Aktif', href: '#/downloader', sub: 'Downloader · video, audio, dan foto publik', foot: 'Gratis', kw: 'download unduh video tiktok youtube instagram pinterest douyin facebook mp3 mp4 foto' },
  { id: 'utility', name: 'Utility Harian', cat: 'utility', status: 'segera', icon: 'bolt', tone: 'green', sub: 'Utility · hitung dan konversi cepat', kw: 'utility kalkulator konversi alat' },
  { id: 'ai', name: 'AI Prompt Kit', cat: 'ai', status: 'segera', icon: 'spark', tone: 'violet', sub: 'AI Tools · kumpulan prompt siap pakai', kw: 'ai prompt chatgpt gambar video' },
];

const HOME_TOOLS = [
  { label: 'AM Finder', icon: 'spark', tone: 'teal', hash: '#/am-finder/link', feature: true },
  { label: 'Downloader', icon: 'download', tone: 'blue', hash: '#/downloader' },
];

const QUICK = [
  { label: 'Cari dari Link', icon: 'link', tone: 'teal', hash: '#/am-finder/link' },
  { label: 'Template Populer', icon: 'play', tone: 'violet', hash: '#/am-finder/template/populer' },
  { label: 'Preset XML', icon: 'film', tone: 'amber', hash: '#/am-finder/template/xml' },
  { label: 'Preset 5 MB', icon: 'layers', tone: 'blue', hash: '#/am-finder/template/5mb' },
  { label: 'Tutorial', icon: 'book', tone: 'rose', hash: '#/am-finder/template/tutorial' },
  { label: 'Sedang Trend', icon: 'bolt', tone: 'green', hash: '#/am-finder/template/trend' },
];

const NAV = [
  { id: 'home', label: 'Home', icon: 'home', hash: '#/' },
  { id: 'tools', label: 'Tools', icon: 'grid', hash: '#/tools' },
  { id: 'panduan', label: 'Panduan', icon: 'book', hash: '#/panduan' },
  { id: 'profil', label: 'Profil', icon: 'user', hash: '#/profil' },
];

const SEED_DATE = (() => {
  try {
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(seedData.builtAt));
  } catch {
    return 'terakhir';
  }
})();

/* -------------------------------- routing -------------------------------- */

function parseHash() {
  const h = typeof location !== 'undefined' ? location.hash : '';
  const parts = h.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'am-finder') {
    if (parts[1] === 'template') {
      const cat = TEMPLATE_CATS.some((c) => c.id === parts[2]) ? parts[2] : 'populer';
      return { view: 'am-finder', mode: 'template', cat };
    }
    return { view: 'am-finder', mode: 'link', cat: 'populer' };
  }
  if (parts[0] === 'downloader') {
    return { view: 'downloader', mode: '', cat: '' };
  }
  if (parts[0] === 'tools' || parts[0] === 'panduan' || parts[0] === 'profil') {
    return { view: parts[0], mode: '', cat: '' };
  }
  return { view: 'home', mode: '', cat: '' };
}

function filterCatalog(items, filter, q) {
  const tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((t) => {
    // Saat mencari, abaikan filter kategori supaya tool tetap ketemu walau kategori lain sedang dipilih.
    if (!tokens.length && filter && filter !== 'semua' && t.cat !== filter) return false;
    if (!tokens.length) return true;
    const hay = (t.name + ' ' + t.sub + ' ' + t.kw + ' ' + t.cat).toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });
}

const catLabel = (id) => (CATEGORIES.find((c) => c.id === id) || { label: 'Design' }).label;

/* --------------------------------- header -------------------------------- */

function Header({ view, onBack }) {
  const isTool = view === 'am-finder' || view === 'downloader';
  const isDl = view === 'downloader';
  return (
    <header className="hdr">
      {isTool ? (
        <div className="hdr__left">
          <button type="button" className="icon-btn icon-btn--line" onClick={onBack} aria-label="Kembali ke Home">
            <Icon name="back" size={20} />
          </button>
          <div className="brand__txt">
            <p className="brand__name">{isDl ? 'Downloader' : 'AM Finder'} <span className={'badge ' + (isDl ? 'badge--blue' : 'badge--teal')}>{isDl ? 'TOOL 02' : 'TOOL 01'}</span></p>
            <p className="brand__sub">{isDl ? 'Simpan video & foto' : 'Preset Alight Motion'}</p>
          </div>
        </div>
      ) : (
        <a className="brand" href="#/" aria-label="ALLTOOL, kembali ke Home">
          <span className="brand__logo"><Icon name="spark" size={21} filled /></span>
          <span className="brand__txt">
            <span className="brand__name">ALLTOOL <span className="badge badge--teal">BETA</span></span>
            <span className="brand__sub">All tool, satu tempat</span>
          </span>
        </a>
      )}
      <div className="hdr__right">
        <a className="pill-acct" href="#/profil" aria-label="Profil: Tamu"><span className="pill-acct__ava" aria-hidden="true">S</span>Tamu</a>
        {isTool ? null : <span className="pill-plan"><span className="dot" aria-hidden="true" />GRATIS</span>}
      </div>
    </header>
  );
}

/* ---------------------------------- dock --------------------------------- */

function Dock({ view }) {
  const active = view === 'am-finder' || view === 'downloader' ? 'home' : view;
  return (
    <nav className="dock" aria-label="Navigasi utama">
      {NAV.map((n) => (
        <a key={n.id} href={n.hash} className={'dock__item' + (active === n.id ? ' is-on' : '')} aria-current={active === n.id ? 'page' : undefined}>
          <Icon name={n.icon} size={21} />
          <span>{n.label}</span>
        </a>
      ))}
    </nav>
  );
}

/* ------------------------------- katalog UI ------------------------------- */

function CatalogGrid({ items, emptyText }) {
  if (!items.length) return <p className="empty-line">{emptyText}</p>;
  return (
    <div className="cgrid">
      {items.map((t) =>
        t.status === 'aktif' ? (
          <a key={t.id} className="ccard ccard--on" href={t.href || '#/am-finder/link'}>
            <span className="ccard__top">
              <span className={'ccard__ic ccard__ic--' + t.tone}><Icon name={t.icon} size={22} /></span>
              <span className="ccard__badge ccard__badge--on">{t.badge}</span>
            </span>
            <span className="ccard__name">{t.name}</span>
            <span className="ccard__sub">{t.sub}</span>
            <span className="ccard__foot ccard__foot--on">{t.foot}</span>
          </a>
        ) : (
          <article key={t.id} className="ccard" aria-label={t.name + ', segera hadir'}>
            <span className="ccard__top">
              <span className={'ccard__ic ccard__ic--' + t.tone}><Icon name={t.icon} size={22} /></span>
              <span className="ccard__badge">Segera</span>
            </span>
            <span className="ccard__name">{t.name}</span>
            <span className="ccard__sub">{t.sub}</span>
            <span className="ccard__foot">Belum dibangun</span>
          </article>
        )
      )}
    </div>
  );
}

function ToolSearch({ q, setQ, label = 'Cari tool' }) {
  return (
    <div className="searchbar" role="search">
      <Icon name="search" size={18} />
      <input
        id="tool-search"
        name="tool-search"
        type="search"
        enterKeyHint="search"
        placeholder="Cari tool…"
        aria-label={label}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {q ? (
        <button type="button" className="searchbar__x" onClick={() => setQ('')} aria-label="Hapus pencarian">
          <Icon name="x" size={16} />
        </button>
      ) : null}
    </div>
  );
}

/* --------------------------------- home ---------------------------------- */

function HomeView({ go }) {
  const [filter, setFilter] = useState('semua');
  const [q, setQ] = useState('');

  const pickCat = (id) => {
    setFilter((cur) => (cur === id ? 'semua' : id));
    setQ('');
    requestAnimationFrame(() => {
      const el = document.getElementById('katalog');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const visible = useMemo(() => filterCatalog(CATALOG, filter, q), [filter, q]);
  const onlySoon = visible.length > 0 && visible.every((t) => t.status !== 'aktif');

  return (
    <div className="view">
      <section className="sec sec--first" aria-labelledby="sec-cats">
        <div className="sec__hd">
          <h2 className="sec__title" id="sec-cats">Tool &amp; Kategori</h2>
        </div>
        <div className="tiles">
          {HOME_TOOLS.map((t) => (
            <button key={t.hash} type="button" className={'tile tile--tool' + (t.feature ? ' tile--feature' : ' tile--blue')} onClick={() => go(t.hash)}>
              <span className="tile__box">
                <Icon name={t.icon} size={26} />
                <span className="tile__dot" aria-hidden="true" />
              </span>
              <span className="tile__label">{t.label}</span>
            </button>
          ))}
          {CATEGORIES.filter((c) => c.id !== 'downloader').map((c) => (
            <button key={c.id} type="button" className={'tile' + (filter === c.id ? ' tile--on' : '')} aria-pressed={filter === c.id} onClick={() => pickCat(c.id)}>
              <span className="tile__box"><Icon name={c.icon} size={24} /></span>
              <span className="tile__label">{c.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="sec" aria-labelledby="sec-quick">
        <div className="sec__hd">
          <h2 className="sec__title" id="sec-quick">Mulai Cepat</h2>
        </div>
        <div className="qlist">
          {QUICK.map((it) => (
            <a key={it.label} className="qitem" href={it.hash}>
              <span className={'qitem__ic qitem__ic--' + it.tone}><Icon name={it.icon} size={19} /></span>
              <span className="qitem__label">{it.label}</span>
            </a>
          ))}
        </div>
        <a className="more" href="#/am-finder/template/populer">Lihat semua template <Icon name="chevron" size={14} /></a>
      </section>

      <section className="sec" id="katalog" aria-labelledby="sec-katalog">
        <div className="sec__hd">
          <h2 className="sec__title" id="sec-katalog">Katalog Tool</h2>
        </div>
        <p className="sec__sub">Pilih tool yang kamu butuhkan. Tool bertanda Segera belum dibangun.</p>
        <ToolSearch q={q} setQ={setQ} />
        {filter !== 'semua' ? (
          <div className="filterbar">
            <span className="filterbar__chip">
              Kategori: {catLabel(filter)}
              <button type="button" onClick={() => setFilter('semua')} aria-label="Hapus filter kategori"><Icon name="x" size={13} /></button>
            </span>
          </div>
        ) : null}
        <CatalogGrid
          items={visible}
          emptyText={q ? 'Tidak ada tool yang cocok dengan pencarianmu.' : 'Belum ada tool di kategori ini.'}
        />
        {onlySoon ? <p className="hint hint--foot">Tool di kategori ini belum dibangun. AM Finder sudah bisa dipakai di kategori Design.</p> : null}
      </section>
    </div>
  );
}

/* --------------------------------- tools --------------------------------- */

function ToolsView() {
  const [q, setQ] = useState('');
  const visible = useMemo(() => filterCatalog(CATALOG, 'semua', q), [q]);
  return (
    <div className="view">
      <section className="page-head">
        <p className="kicker">SEMUA TOOL</p>
        <h1 className="page-title">Daftar tool</h1>
        <p className="lead">Satu tempat untuk tool harian. Yang sudah aktif bisa langsung dipakai, sisanya ditandai Segera.</p>
      </section>
      <ToolSearch q={q} setQ={setQ} />
      <CatalogGrid items={visible} emptyText="Tidak ada tool yang cocok dengan pencarianmu." />
    </div>
  );
}

/* -------------------------------- panduan -------------------------------- */

function PanduanView() {
  return (
    <div className="view">
      <section className="page-head">
        <p className="kicker">PANDUAN</p>
        <h1 className="page-title">Cara pakai ALLTOOL</h1>
        <p className="lead">AM Finder punya dua mode. Pilih salah satu dari halaman tool-nya.</p>
      </section>

      <section className="guide">
        <h2 className="guide__h"><span className="guide__n">1</span> Mode Finder Link</h2>
        <ol className="steps">
          <li>Dari Home, pilih ubin <b>AM Finder</b>.</li>
          <li>Pilih mode <b>Finder Link</b>.</li>
          <li>Tempel tautan video TikTok: <code>vt.tiktok.com</code>, <code>vm.tiktok.com</code>, atau <code>www.tiktok.com/@user/video/…</code>.</li>
          <li>Tekan <b>Cari preset</b>. Deskripsi, komentar, balasan, dan bio kreator dibaca untuk mencari tautan preset.</li>
          <li>Salin tautan yang ditemukan atau buka langsung di tab baru.</li>
        </ol>
      </section>

      <section className="guide">
        <h2 className="guide__h"><span className="guide__n">2</span> Mode Template</h2>
        <ol className="steps">
          <li>Di halaman AM Finder, pilih mode <b>Template</b>.</li>
          <li>Pilih kategori <b>Populer</b>, <b>XML</b>, <b>5 MB</b>, <b>Tutorial</b>, atau <b>Trend</b>.</li>
          <li>Ketik judul lagu bila ingin mencari preset yang memakai lagu itu.</li>
          <li>Ketuk kartu video untuk melihat preview dan memindai tautan preset di dalamnya.</li>
        </ol>
      </section>

      <section className="guide">
        <h2 className="guide__h">Pertanyaan umum</h2>
        <details className="acc">
          <summary>Kenapa hasil link kadang kosong?</summary>
          <p>Tidak semua video membagikan preset di deskripsi atau komentar. Hasil hanya berisi tautan yang benar-benar tertulis di video, komentar, balasan, atau bio kreator.</p>
        </details>
        <details className="acc">
          <summary>Dari mana datanya?</summary>
          <p>Data publik TikTok lewat API pihak ketiga (TikWM), tanpa kunci API. Bila server sedang kena batas kuota, permintaan dikirim langsung dari perangkatmu lalu dihapus otomatis setelah beberapa jam.</p>
        </details>
        <details className="acc">
          <summary>Kenapa video di preview tidak mau diputar?</summary>
          <p>Tautan video berasal dari CDN TikTok dan bisa ditolak di sebagian perangkat atau jaringan. Tombol <b>Buka di TikTok</b> selalu tersedia.</p>
        </details>
        <details className="acc">
          <summary>Apakah ini berafiliasi dengan TikTok atau Alight Motion?</summary>
          <p>Tidak. ALLTOOL adalah alat bantu independen dan tidak terhubung dengan TikTok, Alight Motion, maupun CapCut.</p>
        </details>
      </section>

      <p className="fineprint">Preset dan template adalah karya kreatornya. Pakai untuk belajar atau pemakaian pribadi, dan minta izin bila ingin memakai ulang untuk hal komersial. ALLTOOL hanya merangkum tautan yang sudah dibagikan publik.</p>
    </div>
  );
}

/* -------------------------------- profil --------------------------------- */

function ProfilView({ notify }) {
  const clear = () => {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('alltool.')) keys.push(k);
      }
      keys.forEach((k) => localStorage.removeItem(k));
      notify(keys.length ? 'Riwayat di perangkat sudah dibersihkan.' : 'Belum ada riwayat yang tersimpan.');
    } catch {
      notify('Penyimpanan perangkat tidak bisa diakses.');
    }
  };
  return (
    <div className="view">
      <section className="pcard">
        <span className="brand__logo brand__logo--lg"><Icon name="spark" size={28} filled /></span>
        <div>
          <p className="pcard__name">ALLTOOL <span className="badge badge--teal">BETA</span></p>
          <p className="pcard__sub">All tool, satu tempat</p>
        </div>
      </section>

      <dl className="kv">
        <div><dt>Versi</dt><dd>1.0.0 · BETA</dd></div>
        <div><dt>Sumber data</dt><dd>API publik TikWM, tanpa kunci</dd></div>
        <div><dt>Penyimpanan</dt><dd>Riwayat pencarian hanya di perangkat ini</dd></div>
        <div><dt>Kode sumber</dt><dd><a className="inline-link" href="https://github.com/sionlimitles-spec/all-tool" target="_blank" rel="noopener noreferrer">github.com/sionlimitles-spec/all-tool <Icon name="external" size={12} /></a></dd></div>
      </dl>

      <button type="button" className="btn-ghost btn-wide" onClick={clear}>
        <Icon name="refresh" size={16} /> Bersihkan riwayat di perangkat
      </button>

      <p className="fineprint">ALLTOOL tidak berafiliasi dengan TikTok, Alight Motion, atau CapCut. Semua merek adalah milik pemiliknya masing-masing.</p>
    </div>
  );
}

/* ------------------------------- presets UI ------------------------------- */

function shortUrl(u) {
  return String(u || '').replace(/^https?:\/\/(www\.)?/, '');
}

const KIND_ICON = { alight: 'play', drive: 'drive', mirror: 'download', channel: 'chat' };

function PresetCard({ p, onCopy }) {
  const m = p.meta || {};
  const alight = p.kind === 'alight';
  const channel = p.kind === 'channel';
  const title = alight && m.title ? m.title : p.label;
  const author = p.author && p.author.unique_id ? '@' + p.author.unique_id : '';
  const facts = [];
  if (alight && m.size) facts.push('paket ' + m.size);
  if (author) facts.push((facts.length ? 'dari ' : 'dari ') + author);
  if (!alight && p.likes) facts.push(fmtCount(p.likes) + ' suka');
  return (
    <li className={'preset preset--' + p.kind}>
      <div className="preset__body">
        <div className="preset__thumb" aria-hidden="true">
          {alight && m.image ? (
            <img src={m.image} alt="" width="64" height="64" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          ) : (
            <span className="preset__thumbic"><Icon name={KIND_ICON[p.kind] || 'link'} size={22} /></span>
          )}
          {alight && m.image ? <span className="preset__thumbplay"><Icon name="play" size={12} filled /></span> : null}
        </div>
        <div className="preset__main">
          <p className="preset__title">{title}</p>
          <div className="preset__chips">
            <span className={'kchip kchip--' + p.kind}><Icon name={p.kind === 'drive' ? 'drive' : p.kind === 'channel' ? 'chat' : 'link'} size={12} /> {p.label}</span>
            {p.tags.map((t) => <span className="tagchip" key={t}>{t}</span>)}
            <span className="srcchip">{p.fromLabel}</span>
          </div>
          {facts.length ? <p className="preset__sub">{facts.join(' · ')}</p> : null}
        </div>
      </div>
      <p className="preset__url"><Icon name="link" size={12} /><span>{shortUrl(p.url)}</span></p>
      {p.note ? <p className="preset__note">“{p.note}”</p> : null}
      <div className="preset__acts">
        <button type="button" className="preset__btn" onClick={() => onCopy(p.url)}>
          <Icon name="copy" size={15} /> Salin tautan
        </button>
        <a className="preset__btn preset__btn--go" href={p.url} target="_blank" rel="noopener noreferrer">
          <Icon name={channel ? 'download' : 'external'} size={15} /> {channel ? 'Ambil file' : 'Buka'}
        </a>
      </div>
    </li>
  );
}

function scanText(s) {
  const bits = [];
  if (s.commentsOk) bits.push(s.commentsRead + ' dari ' + fmtCount(s.commentsTotal) + ' komentar');
  else bits.push('komentar tidak terbaca');
  if (s.replyThreads > 0) bits.push(s.repliesRead + ' balasan (' + s.replyThreadsOk + '/' + s.replyThreads + ' thread)');
  if (s.bioOk) bits.push('bio memuat link');
  else if (s.bioChecked) bits.push('bio ikut diperiksa');
  return bits.join(' · ');
}

function viaText(via) {
  if (via === 'cache') return 'dari riwayat tersimpan';
  if (via === 'client') return 'langsung dari perangkat';
  return 'dari server';
}

/* ------------------------------- finder link ------------------------------ */

const FIND_STEPS = [
  { id: 'video', label: 'Mengambil data video' },
  { id: 'comments', label: 'Membaca komentar' },
  { id: 'replies', label: 'Memeriksa balasan komentar' },
  { id: 'bio', label: 'Mengecek bio kreator' },
];

function FinderLink({ notify, onCopy }) {
  const [input, setInput] = useState('');
  const [st, setSt] = useState('idle');
  const [step, setStep] = useState('video');
  const [res, setRes] = useState(null);
  const [err, setErr] = useState(null);
  const ctlRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => () => { if (ctlRef.current) ctlRef.current.abort(); }, []);

  const run = useCallback(async (raw) => {
    const value = String(raw == null ? '' : raw).trim();
    if (!parseFindInput(value)) {
      setErr(appError('INVALID_URL', 'Tautan atau ID tidak dikenali. Tempel tautan video TikTok, misalnya https://vt.tiktok.com/..., atau ID video 19 digit.'));
      setSt('error');
      if (inputRef.current) inputRef.current.focus();
      return;
    }
    if (ctlRef.current) ctlRef.current.abort();
    const ctl = new AbortController();
    ctlRef.current = ctl;
    setSt('loading');
    setStep('video');
    setErr(null);
    setRes(null);
    try {
      const d = await findPresets(value, {
        signal: ctl.signal,
        onStep: (s) => { if (!ctl.signal.aborted) setStep(s); },
      });
      if (ctl.signal.aborted) return;
      setRes(d);
      setSt('done');
    } catch (e) {
      if (e.code === 'ABORTED' || ctl.signal.aborted) return;
      setErr(e);
      setSt('error');
    }
  }, []);

  const onSubmit = (e) => {
    e.preventDefault();
    run(input);
  };

  const onPaste = async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('no clipboard');
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        notify('Papan klip kosong. Salin tautan TikTok dulu.');
        if (inputRef.current) inputRef.current.focus();
        return;
      }
      setInput(text.trim());
      if (inputRef.current) inputRef.current.focus();
    } catch {
      notify('Papan klip tidak bisa dibaca. Tempel manual di kolom ya.');
      if (inputRef.current) inputRef.current.focus();
    }
  };

  const loading = st === 'loading';
  const idx = FIND_STEPS.findIndex((s) => s.id === step);

  return (
    <div className="mode-panel">
      <form className="findform" onSubmit={onSubmit} noValidate>
        <label className="kicker" htmlFor="am-link">TEMPEL LINK TIKTOK</label>
        <div className="inputrow">
          <Icon name="link" size={18} />
          <input
            id="am-link"
            ref={inputRef}
            name="tiktok-link"
            type="text"
            inputMode="url"
            enterKeyHint="search"
            placeholder="Tempel link TikTok atau ID video"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="button" className="btn-paste" onClick={onPaste} disabled={loading}>
            <Icon name="clipboard" size={16} /> Tempel
          </button>
        </div>
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? <Spinner size={18} /> : <Icon name="search" size={19} />}
          {loading ? 'Mencari preset…' : 'Cari preset'}
        </button>
        <p className="hint">Mendukung link vt.tiktok.com, tautan video biasa, atau ID video 19 digit.</p>
      </form>

      <div className="result" aria-live="polite">
        {st === 'idle' ? (
          <div className="guide-card">
            <p className="guide-card__title">Cara pakai</p>
            <ol className="steps steps--tight">
              <li>Tempel tautan video TikTok yang membagikan preset.</li>
              <li>Tekan <b>Cari preset</b>, lalu tunggu beberapa detik.</li>
              <li>Salin tautan preset yang muncul atau buka langsung.</li>
            </ol>
          </div>
        ) : null}

        {st === 'loading' ? (
          <div className="state-card state-card--load">
            <p className="state-title"><Spinner size={17} /> Mencari preset…</p>
            <ul className="prog">
              {FIND_STEPS.map((s, i) => {
                const state = idx > i || step === 'done' ? 'done' : idx === i ? 'now' : 'wait';
                return (
                  <li key={s.id} className={'prog__row prog__row--' + state}>
                    <span className="prog__mark" aria-hidden="true">
                      {state === 'done' ? <Icon name="check" size={13} /> : state === 'now' ? <Spinner size={13} /> : null}
                    </span>
                    {s.label}
                  </li>
                );
              })}
            </ul>
            <p className="state-body">Biasanya 3 sampai 8 detik, tergantung jumlah komentar.</p>
          </div>
        ) : null}

        {st === 'error' && err ? (
          <StateCard
            icon="info"
            tone="bad"
            title="Belum berhasil"
            action={
              <button type="button" className="btn-ghost" onClick={() => run(input)}>
                <Icon name="refresh" size={15} /> Coba lagi
              </button>
            }
          >
            {err.message}
          </StateCard>
        ) : null}

        {st === 'done' && res ? <FindResult res={res} onCopy={onCopy} onAgain={() => { if (inputRef.current) { inputRef.current.focus(); inputRef.current.select(); } window.scrollTo({ top: 0, behavior: 'smooth' }); }} /> : null}
      </div>
    </div>
  );
}

function FindResult({ res, onCopy, onAgain }) {
  const v = res.video;
  const s = res.scan;
  const n = res.presets.length;
  const secs = (Math.max(0, s.ms) / 1000).toFixed(1).replace('.', ',');
  const emptyMsg = s.commentsOk
    ? 'Deskripsi, ' + s.commentsRead + ' komentar, dan ' + s.repliesRead + ' balasan' + (s.bioChecked ? ' serta bio' : '') + ' sudah diperiksa, tapi tidak ada tautan preset yang cocok.'
    : 'Deskripsi' + (s.bioChecked ? ' dan bio' : '') + ' sudah diperiksa. Komentar tidak bisa dibaca saat ini, jadi tautan di komentar mungkin terlewat.';
  return (
    <div className="findres">
      <div className="vsum">
        <div className="vsum__cover">
          {v.cover ? <img src={v.cover} alt="" width="72" height="94" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
          <span className="vsum__dur">{fmtDuration(v.duration)}</span>
        </div>
        <div className="vsum__main">
          <p className="vsum__by">@{v.author.unique_id}</p>
          <p className="vsum__title">{v.title || 'Tanpa judul'}</p>
          <a className="vsum__link" href={v.url} target="_blank" rel="noopener noreferrer">Buka di TikTok <Icon name="external" size={13} /></a>
        </div>
      </div>

      <dl className="vstats">
        <div className="vstats__cell"><dt>Suka</dt><dd>{fmtCount(v.stats.likes)}</dd></div>
        <div className="vstats__cell"><dt>Komentar</dt><dd>{fmtCount(v.stats.comments)}</dd></div>
        <div className="vstats__cell"><dt>Diputar</dt><dd>{fmtCount(v.stats.plays)}</dd></div>
      </dl>

      {v.music && v.music.title ? (
        <p className="sndchip">
          <span className="sndchip__ic" aria-hidden="true"><Icon name="music" size={13} /></span>
          <span className="sndchip__txt"><b>{v.music.title}</b>{v.music.author ? ' · ' + v.music.author : ''}</span>
        </p>
      ) : null}

      <div className="resbar">
        <h2 className="resbar__h">{n > 0 ? n + ' link preset ditemukan' : 'Link preset'}</h2>
        <span className="resbar__meta">{secs} dtk · {viaText(res.via)}</span>
      </div>
      <p className="scanline">{scanText(s)}</p>

      {n > 0 ? (
        <ul className="plist">
          {res.presets.map((p) => <PresetCard key={p.url} p={p} onCopy={onCopy} />)}
        </ul>
      ) : (
        <StateCard
          icon="link"
          title="Belum ada link preset"
          action={
            <button type="button" className="btn-ghost" onClick={onAgain}>
              <Icon name="search" size={15} /> Coba video lain
            </button>
          }
        >
          {emptyMsg}
        </StateCard>
      )}
      {n > 0 && !s.commentsOk ? (
        <p className="notice notice--warn"><Icon name="info" size={15} /> Komentar tidak bisa dibaca saat ini, jadi hasil ini mungkin belum lengkap.</p>
      ) : null}
    </div>
  );
}

/* --------------------------------- sheet --------------------------------- */

function PreviewSheet({ item, onClose, onCopy }) {
  const ref = useRef(null);
  useModalA11y(ref, onClose, true);
  const [media, setMedia] = useState('poster');
  const [pl, setPl] = useState({ status: 'loading', data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setPl({ status: 'loading', data: null, error: null });
    findPresets(item.url, { signal: ctl.signal })
      .then((d) => { if (!ctl.signal.aborted) setPl({ status: 'done', data: d, error: null }); })
      .catch((e) => { if (e.code !== 'ABORTED' && !ctl.signal.aborted) setPl({ status: 'error', data: null, error: e }); });
    return () => ctl.abort();
  }, [item.url, attempt]);

  const play = () => setMedia(item.play ? 'playing' : 'failed');

  return (
    <div className="sheet-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" ref={ref} tabIndex={-1}>
        <div className="sheet__grab" aria-hidden="true" />
        <div className="sheet__top">
          <p className="kicker">PREVIEW TEMPLATE</p>
          <button type="button" className="icon-btn icon-btn--line" onClick={onClose} aria-label="Tutup preview" data-autofocus>
            <Icon name="x" size={19} />
          </button>
        </div>

        <div className="pmedia">
          {media === 'playing' ? (
            <video
              className="pmedia__vid"
              src={item.play}
              poster={item.cover || undefined}
              controls
              autoPlay
              playsInline
              onError={() => setMedia('failed')}
            />
          ) : (
            <>
              {item.cover ? <img src={item.cover} alt="" width="360" height="480" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <Icon name="film" size={40} />}
              <button type="button" className="pmedia__play" onClick={play} aria-label="Putar video di sini">
                <Icon name="play" size={26} filled />
              </button>
              <span className="pmedia__dur">{fmtDuration(item.duration)}</span>
              {media === 'failed' ? <p className="pmedia__msg">Video tidak bisa diputar di sini. Pakai tombol di bawah untuk membukanya di TikTok.</p> : null}
            </>
          )}
        </div>

        <h2 className="sheet__title" id="sheet-title">{item.title || 'Tanpa judul'}</h2>
        <p className="sheet__by">@{item.author.unique_id} · {fmtCount(item.stats.likes)} suka · {fmtCount(item.stats.comments)} komentar · {fmtCount(item.stats.plays)} putar</p>
        {item.music && item.music.title ? (
          <p className="sheet__music"><Icon name="music" size={13} /> {item.music.title}{item.music.author ? ' · ' + item.music.author : ''}</p>
        ) : null}

        <div className="sheet__sec">
          <p className="kicker">LINK PRESET DI VIDEO INI</p>
          {pl.status === 'loading' ? (
            <>
              <p className="hint" role="status">Memindai deskripsi dan komentar video…</p>
              <PresetSkeleton />
            </>
          ) : null}
          {pl.status === 'error' ? (
            <StateCard
              icon="info"
              tone="bad"
              title="Pemindaian gagal"
              action={<button type="button" className="btn-ghost" onClick={() => setAttempt((a) => a + 1)}><Icon name="refresh" size={15} /> Coba lagi</button>}
            >
              {pl.error.message}
            </StateCard>
          ) : null}
          {pl.status === 'done' && pl.data.presets.length === 0 ? (
            <p className="hint">{pl.data.scan.commentsOk ? 'Tidak ada link preset di video ini. Deskripsi, komentar, dan balasan sudah diperiksa.' : 'Tidak ada link preset di deskripsi atau bio. Komentar tidak bisa dibaca saat ini.'}</p>
          ) : null}
          {pl.status === 'done' && pl.data.presets.length > 0 ? (
            <>
              <p className="hint">{pl.data.presets.length} link preset · {scanText(pl.data.scan)}</p>
              <ul className="plist">
                {pl.data.presets.map((p) => <PresetCard key={p.url} p={p} onCopy={onCopy} />)}
              </ul>
            </>
          ) : null}
        </div>

        <a className="btn-ghost btn-wide" href={item.url} target="_blank" rel="noopener noreferrer">
          <Icon name="external" size={16} /> Buka video di TikTok
        </a>
      </div>
    </div>
  );
}

/* ------------------------------- template -------------------------------- */

function VideoCard({ it, onOpen }) {
  return (
    <button type="button" className="tcard" onClick={() => onOpen(it)} aria-label={'Lihat template: ' + (it.title || 'video TikTok')}>
      <span className="tcard__cover">
        <span className="tcard__ph" aria-hidden="true"><Icon name="film" size={26} /></span>
        {it.cover ? <img src={it.cover} alt="" width="300" height="400" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
        <span className="tcard__play" aria-hidden="true"><Icon name="play" size={14} filled /></span>
        <span className="tcard__likes"><Icon name="heart" size={11} filled /> {fmtCount(it.stats.likes)}</span>
      </span>
      <span className="tcard__meta">
        <span className="tcard__title">{it.title || 'Tanpa judul'}</span>
        <span className="tcard__by">@{it.author.unique_id || 'tiktok'} · {fmtCount(it.stats.plays)} putar</span>
      </span>
    </button>
  );
}

function VideoGrid({ items, onOpen }) {
  return (
    <div className="tgrid">
      {items.map((it) => <VideoCard key={it.id} it={it} onOpen={onOpen} />)}
    </div>
  );
}

function TemplateFeed({ cat, go, remember, poolRef, onOpen }) {
  const [tpl, setTpl] = useState({ status: 'loading', data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const [songQ, setSongQ] = useState('');
  const [songErr, setSongErr] = useState('');
  const [song, setSong] = useState({ status: 'idle', q: '', data: null, error: null });
  const songCtl = useRef(null);

  useEffect(() => {
    const ctl = new AbortController();
    setTpl({ status: 'loading', data: null, error: null });
    loadTemplate(cat, { signal: ctl.signal })
      .then((d) => {
        if (ctl.signal.aborted) return;
        remember(d.items);
        setTpl({ status: 'done', data: d, error: null });
      })
      .catch((e) => {
        if (e.code === 'ABORTED' || ctl.signal.aborted) return;
        setTpl({ status: 'error', data: null, error: e });
      });
    return () => ctl.abort();
  }, [cat, attempt, remember]);

  useEffect(() => () => { if (songCtl.current) songCtl.current.abort(); }, []);

  const seedItems = (seedData.cats && seedData.cats[cat]) || [];
  const usingSeed = tpl.status === 'error' && seedItems.length > 0;
  const items = tpl.status === 'done' ? tpl.data.items : usingSeed ? seedItems : [];
  const activeCat = TEMPLATE_CATS.find((c) => c.id === cat);

  const submitSong = (e) => {
    if (e) e.preventDefault();
    const q = songQ.trim();
    if (q.length < 2) {
      setSongErr('Ketik minimal 2 huruf judul lagu.');
      return;
    }
    setSongErr('');
    if (songCtl.current) songCtl.current.abort();
    const ctl = new AbortController();
    songCtl.current = ctl;
    setSong({ status: 'loading', q, data: null, error: null });
    searchSongs(q, poolRef.current, { signal: ctl.signal })
      .then((d) => { if (!ctl.signal.aborted) setSong({ status: 'done', q, data: d, error: null }); })
      .catch((er) => { if (er.code !== 'ABORTED' && !ctl.signal.aborted) setSong({ status: 'error', q, data: null, error: er }); });
  };

  const clearSong = () => {
    if (songCtl.current) songCtl.current.abort();
    setSong({ status: 'idle', q: '', data: null, error: null });
    setSongQ('');
    setSongErr('');
  };

  return (
    <div className="mode-panel">
      <form className="songform" role="search" onSubmit={submitSong} noValidate>
        <label className="sr-only" htmlFor="am-song">Cari judul lagu</label>
        <div className="songbar">
          <Icon name="music" size={18} />
          <input
            id="am-song"
            name="song"
            type="search"
            enterKeyHint="search"
            placeholder="Cari judul lagu, mis. swag…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={songQ}
            onChange={(e) => { setSongQ(e.target.value); if (songErr) setSongErr(''); }}
          />
          <button type="submit" className="songbar__go" aria-label="Cari lagu">
            <Icon name="search" size={20} />
          </button>
        </div>
        <p className="hint" aria-live="polite">{songErr || 'Ketik judul lagu buat cari preset yang memakainya.'}</p>
      </form>

      {song.status !== 'idle' ? (
        <section className="sec songres" aria-labelledby="songres-h">
          <div className="sec__hd sec__hd--split">
            <h2 className="sec__title sec__title--sm" id="songres-h">Hasil lagu “{song.q}”</h2>
            <button type="button" className="linkbtn" onClick={clearSong}>Tutup</button>
          </div>

          {song.status === 'loading' ? (
            <>
              <p className="hint" role="status">Mencari video dengan lagu itu…</p>
              <SkeletonGrid count={2} />
            </>
          ) : null}

          {song.status === 'error' ? (
            <StateCard
              icon="info"
              tone="bad"
              title="Belum berhasil"
              action={<button type="button" className="btn-ghost" onClick={() => submitSong()}><Icon name="refresh" size={15} /> Coba lagi</button>}
            >
              {song.error.message}
            </StateCard>
          ) : null}

          {song.status === 'done' ? (
            song.data.items.length ? (
              <>
                <p className="hint">{song.data.items.length} video · {song.data.directOk ? 'pencarian TikTok + indeks preset' : 'dari indeks preset yang sudah dimuat'}</p>
                <VideoGrid items={song.data.items} onOpen={onOpen} />
              </>
            ) : (
              <StateCard icon="music" title="Belum ada yang cocok">
                Tidak ada video di indeks preset yang memakai judul lagu itu. Coba kata yang lebih pendek, atau telusuri kategori di bawah.
              </StateCard>
            )
          ) : null}
        </section>
      ) : null}

      <section className="sec" aria-labelledby="tpl-explore">
        <div className="sec__hd sec__hd--split">
          <h2 className="sec__title sec__title--sm" id="tpl-explore">Jelajahi template</h2>
          <span className="sec__note">dari hashtag TikTok</span>
        </div>

        <div className="chips" role="group" aria-label="Kategori template">
          {TEMPLATE_CATS.map((c) => (
            <button key={c.id} type="button" className={'chip' + (cat === c.id ? ' is-on' : '')} aria-pressed={cat === c.id} onClick={() => go('#/am-finder/template/' + c.id)}>
              {c.label}
            </button>
          ))}
        </div>

        {usingSeed ? (
          <div className="notice" role="status">
            <Icon name="info" size={16} />
            <p>Sumber langsung belum menjawab. Ini data tersimpan {SEED_DATE}.{' '}
              <button type="button" className="linkbtn" onClick={() => setAttempt((a) => a + 1)}>Coba lagi</button>
            </p>
          </div>
        ) : null}

        {tpl.status === 'loading' ? (
          <>
            <p className="hint" role="status">Memuat template {activeCat ? activeCat.label : ''}…</p>
            <SkeletonGrid count={4} />
          </>
        ) : null}

        {tpl.status === 'error' && !usingSeed ? (
          <StateCard
            icon="info"
            tone="bad"
            title="Belum berhasil"
            action={<button type="button" className="btn-ghost" onClick={() => setAttempt((a) => a + 1)}><Icon name="refresh" size={15} /> Coba lagi</button>}
          >
            {tpl.error.message}
          </StateCard>
        ) : null}

        {items.length && tpl.status !== 'loading' ? <VideoGrid items={items} onOpen={onOpen} /> : null}

        {tpl.status === 'done' ? (
          <p className="hint hint--foot">{items.length} video · {tpl.data.via === 'server' ? 'dari server' : 'langsung dari perangkat'}</p>
        ) : null}
        {usingSeed ? <p className="hint hint--foot">{items.length} video · data tersimpan</p> : null}
      </section>
    </div>
  );
}

/* ------------------------------ AM Finder view ----------------------------- */

function AMFinderView({ mode, cat, go, notify, onCopy, remember, poolRef }) {
  const [sheet, setSheet] = useState(null);

  const setMode = (m) => {
    if (m === mode) return;
    if (m === 'template') go('#/am-finder/template/' + (cat || 'populer'));
    else go('#/am-finder/link');
  };

  return (
    <div className="view">
      <section className="tool-intro">
        <h1 className="tool-title">AM Finder</h1>
        <p className="lead">Cari link preset Alight Motion dari video TikTok, atau jelajahi template preset yang sedang dipakai kreator.</p>
      </section>

      <div className="modes" role="group" aria-label="Pilih mode AM Finder">
        <button type="button" className={'mode' + (mode === 'link' ? ' is-on' : '')} aria-pressed={mode === 'link'} onClick={() => setMode('link')}>
          <Icon name="link" size={19} />
          <span className="mode__txt"><b>Finder Link</b><small>Tempel link TikTok</small></span>
        </button>
        <button type="button" className={'mode' + (mode === 'template' ? ' is-on' : '')} aria-pressed={mode === 'template'} onClick={() => setMode('template')}>
          <Icon name="layers" size={19} />
          <span className="mode__txt"><b>Template</b><small>Jelajahi preset</small></span>
        </button>
      </div>

      {mode === 'link' ? (
        <FinderLink notify={notify} onCopy={onCopy} />
      ) : (
        <TemplateFeed cat={cat || 'populer'} go={go} remember={remember} poolRef={poolRef} onOpen={setSheet} />
      )}

      {sheet ? <PreviewSheet item={sheet} onClose={() => setSheet(null)} onCopy={onCopy} /> : null}
    </div>
  );
}

/* ---------------------------------- App ---------------------------------- */

/* ------------------------------- Downloader ------------------------------- */

const DL_KINDS = [
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'image', label: 'Foto' },
];

function dlKindIcon(kind) {
  if (kind === 'audio') return 'music';
  if (kind === 'image') return 'image';
  return 'play';
}

function DownloaderView({ notify }) {
  const [input, setInput] = useState('');
  const [st, setSt] = useState('idle');
  const [res, setRes] = useState(null);
  const [err, setErr] = useState(null);
  const ctlRef = useRef(null);
  const inputRef = useRef(null);
  const liveRef = useRef(null);

  useEffect(
    () => () => {
      if (ctlRef.current) ctlRef.current.abort();
    },
    []
  );

  const detected = detectPlatform(input);

  const run = async (raw) => {
    const value = String(raw == null ? input : raw).trim();
    if (!value) {
      setRes(null);
      setErr(appError('INVALID_URL', 'Tempel tautan video atau foto dulu.'));
      setSt('error');
      if (inputRef.current) inputRef.current.focus();
      return;
    }
    if (ctlRef.current) ctlRef.current.abort();
    const ctl = new AbortController();
    ctlRef.current = ctl;
    setRes(null);
    setErr(null);
    setSt('loading');
    try {
      const d = await downloadMeta(value, { signal: ctl.signal });
      if (ctl.signal.aborted) return;
      setRes(d);
      setSt('done');
      if (liveRef.current) liveRef.current.textContent = 'Format siap. ' + d.formats.length + ' pilihan untuk diunduh.';
    } catch (e) {
      if (ctl.signal.aborted) return;
      setErr(e);
      setSt('error');
      if (liveRef.current) liveRef.current.textContent = 'Gagal mengambil format.';
    }
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim()) {
        setInput(t.trim());
        run(t.trim());
      } else notify('Papan klip kosong.');
    } catch (e) {
      notify('Tidak bisa membaca papan klip. Tempel manual dengan menekan lama kolom.');
    }
  };

  const groups = useMemo(() => {
    if (!res) return [];
    return DL_KINDS.map((k) => ({ ...k, items: res.formats.filter((f) => f.kind === k.id) })).filter((g) => g.items.length > 0);
  }, [res]);

  const plain = res && res.formats.some((f) => f.note === 'Tanpa suara');

  return (
    <div className="view">
      <section className="tool-intro">
        <p className="kicker">TOOL 02 · DOWNLOADER</p>
        <h1 className="tool-title">Downloader</h1>
        <p className="lead">Tempel tautan video atau foto publik, lalu pilih format yang mau disimpan. Platform dikenali otomatis dari tautannya.</p>
      </section>

      <form
        className="findform"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <label className="kicker" htmlFor="dl-url">TEMPEL TAUTAN VIDEO ATAU FOTO</label>
        <div className="inputrow">
          <Icon name="link" size={18} />
          <input
            ref={inputRef}
            id="dl-url"
            name="dl-url"
            type="url"
            inputMode="url"
            enterKeyHint="go"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Tempel tautan di sini…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={st === 'loading'}
            aria-describedby="dl-detect"
          />
          <button type="button" className="btn-paste" onClick={paste} disabled={st === 'loading'}>
            <Icon name="clipboard" size={16} /> Tempel
          </button>
        </div>
        <p className="hint" id="dl-detect" aria-live="polite">
          {detected ? (
            <>
              Terdeteksi: <b>{platformLabel(detected)}</b>
            </>
          ) : input.trim() ? (
            'Platform belum dikenali. Cek lagi tautannya.'
          ) : (
            'Didukung: TikTok, YouTube, Instagram, Pinterest, Douyin, Facebook.'
          )}
        </p>
        <button type="submit" className="btn-primary" disabled={st === 'loading'}>
          {st === 'loading' ? (
            <>
              <Spinner size={18} /> Mengambil format…
            </>
          ) : (
            <>
              <Icon name="search" size={18} /> Ambil Format
            </>
          )}
        </button>
      </form>

      <p className="sr-only" aria-live="polite" ref={liveRef} role="status" />

      {st === 'idle' ? (
        <section className="guide-card" aria-labelledby="dl-how">
          <h2 className="guide-card__title" id="dl-how">Cara pakai</h2>
          <ol className="steps">
            <li><b>Salin tautan</b> postingan publik dari aplikasi atau browser.</li>
            <li><b>Tempel</b> di kolom atas, lalu tekan <b>Ambil Format</b>.</li>
            <li><b>Pilih format</b> (MP4, MP3, atau foto), lalu tekan <b>Unduh</b>.</li>
          </ol>
          <p className="hint">Berkas diambil langsung dari server aslinya. Tidak ada video yang disimpan di server ini, jadi tautan unduhan berlaku sekitar 1 jam.</p>
        </section>
      ) : null}

      {st === 'loading' ? (
        <div className="state-card state-card--load" aria-busy="true">
          <p className="state-title"><Spinner size={16} /> Membaca tautan…</p>
          <p className="state-body">Mengambil judul, sampul, dan pilihan format dari {detected ? platformLabel(detected) : 'sumber'}. Biasanya 2–5 detik.</p>
        </div>
      ) : null}

      {st === 'error' && err ? (
        <div className="state-card state-card--bad" role="alert">
          <p className="state-title">Belum bisa diunduh</p>
          <p className="state-body">{err.message || 'Terjadi kesalahan. Coba lagi.'}</p>
          <button type="button" className="btn-ghost" onClick={() => run()}>
            <Icon name="refresh" size={16} /> Coba lagi
          </button>
        </div>
      ) : null}

      {st === 'done' && res ? (
        <section className="findres downloader" aria-labelledby="dl-res">
          <h2 className="sr-only" id="dl-res">Format yang bisa diunduh</h2>
          <div className="vsum">
            <div className="vsum__cover">
              {res.thumbnail ? (
                <img src={res.thumbnail} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              ) : (
                <Icon name="film" size={26} />
              )}
              {res.duration ? <span className="vsum__dur">{fmtDuration(res.duration)}</span> : null}
            </div>
            <div className="vsum__main">
              {res.author ? <span className="vsum__by">{res.author}</span> : null}
              <p className="vsum__title">{res.title || 'Tanpa judul'}</p>
              <span className="dlplat"><span className="dlplat__dot" aria-hidden="true" />{res.platformLabel}</span>
            </div>
          </div>

          {plain ? (
            <p className="dlwarn" role="note">
              <Icon name="info" size={15} />
              <span>YouTube: hanya format bertanda <b>Ada suara</b> yang langsung bisa diputar. Format resolusi lebih tinggi <b>Tanpa suara</b>, bisa digabung lagi di editor video.</span>
            </p>
          ) : null}

          {groups.map((g) => (
            <div className="dgroup" key={g.id}>
              <div className="resbar">
                <h3 className="resbar__h">{g.label}</h3>
                <span className="resbar__meta">{g.items.length} pilihan</span>
              </div>
              <ul className="dlist">
                {g.items.map((f) => (
                  <li className="dfmt" key={f.id}>
                    <span className={'dfmt__ic dfmt__ic--' + f.kind} aria-hidden="true">
                      <Icon name={dlKindIcon(f.kind)} size={18} />
                    </span>
                    <span className="dfmt__main">
                      <span className="dfmt__label">{f.label}</span>
                      {f.note || f.size ? (
                        <span className="dfmt__meta">
                          {f.note ? <span>{f.note}</span> : null}
                          {f.note && f.size ? ' · ' : null}
                          {f.size ? <span>{fmtBytes(f.size)}</span> : null}
                        </span>
                      ) : null}
                    </span>
                    <a className="dfmt__go" href={f.dl} download aria-label={'Unduh ' + f.label + (res.platformLabel ? ' dari ' + res.platformLabel : '')}>
                      <Icon name="download" size={16} /> Unduh
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <p className="fineprint">
            Ukuran bisa berbeda sedikit tergantung kualitas dari sumber. Kalau tombol Unduh tidak merespons, coba lagi beberapa detik, tautan CDN memang punya masa berlaku. Pakai untuk keperluan pribadi dan hormati hak kreator.
          </p>
        </section>
      ) : null}
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(0);
  const poolRef = useRef([]);

  useEffect(() => {
    const seen = new Set(poolRef.current.map((x) => x.id));
    Object.values(seedData.cats || {}).forEach((arr) => {
      (arr || []).forEach((it) => {
        if (it && it.id && !seen.has(it.id)) {
          seen.add(it.id);
          poolRef.current.push(it);
        }
      });
    });
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.view, route.mode]);

  const notify = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2400);
  }, []);

  const go = useCallback((hash) => {
    if (location.hash === hash) setRoute(parseHash());
    else location.hash = hash;
  }, []);

  const back = useCallback(() => {
    if (location.hash === '#/' || location.hash === '') setRoute(parseHash());
    else location.hash = '#/';
  }, []);

  const remember = useCallback((items) => {
    const have = new Set(poolRef.current.map((x) => x.id));
    for (const it of items || []) {
      if (it && it.id && !have.has(it.id)) {
        have.add(it.id);
        poolRef.current.push(it);
      }
    }
  }, []);

  const copy = useCallback(async (text) => {
    const manual = 'Tidak bisa menyalin otomatis. Tekan lama tautan untuk menyalin manual.';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        notify('Link disalin.');
        return;
      }
      throw new Error('no clipboard');
    } catch {
      let ok = false;
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
      notify(ok ? 'Link disalin.' : manual);
    }
  }, [notify]);

  const view = route.view;

  return (
    <div className="app">
      <a className="skip" href="#main">Lewati ke konten</a>
      <Header view={view} onBack={back} />
      <main id="main" className="main" tabIndex={-1}>
        {view === 'home' ? <HomeView go={go} /> : null}
        {view === 'tools' ? <ToolsView /> : null}
        {view === 'panduan' ? <PanduanView /> : null}
        {view === 'profil' ? <ProfilView notify={notify} /> : null}
        {view === 'am-finder' ? <AMFinderView mode={route.mode} cat={route.cat} go={go} notify={notify} onCopy={copy} remember={remember} poolRef={poolRef} /> : null}
        {view === 'downloader' ? <DownloaderView notify={notify} /> : null}
      </main>
      <Dock view={view} />
      <div className={'toast' + (toast ? ' is-on' : '')} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
