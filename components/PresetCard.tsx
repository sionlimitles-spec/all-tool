'use client';

import { useState } from 'react';
import { Icon } from './Icon';
import GlassFx from './GlassFx';
import { fmtCount } from '@/lib/format';
import { copyText } from '@/lib/client/util';
import { playSfx } from '@/lib/client/sfx';
import type { Preset } from '@/lib/types';

const KIND: Record<string, string> = { alight: 'ALIGHT', drive: 'DRIVE', mirror: 'MIRROR' };

function hostOf(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
}

export default function PresetCard({ p, onCopied }: { p: Preset; onCopied: (m: string) => void }) {
  const [copied, setCopied] = useState(false);
  const title = p.meta?.title || p.note || hostOf(p.url);
  const img = p.meta?.image || '';
  const kind = KIND[p.kind] || (p.label || p.kind || 'LINK').toUpperCase();

  const copy = async () => {
    const ok = await copyText(p.url);
    if (ok) {
      setCopied(true);
      playSfx('ok');
      onCopied('Tautan disalin. Tempel di browser atau Alight Motion.');
      setTimeout(() => setCopied(false), 1800);
    } else {
      playSfx('err');
      onCopied('Gagal menyalin. Tekan lama kotak tautan untuk menyalin manual.');
    }
  };

  return (
    <article className="preset">
      <div className="preset__top">
        <span className="tag tag--ink">{kind}</span>
        {p.tags.map((t) => (
          <span className="tag" key={t}>
            {t}
          </span>
        ))}
        {p.fromLabel ? <span className="preset__from">{p.fromLabel}</span> : null}
      </div>

      <div className="preset__thumb">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" />
        ) : null}
        <div style={{ minWidth: 0 }}>
          <h3 className="preset__title">{title}</h3>
          <p className="preset__note">
            {p.meta?.size ? `${p.meta.size} · ` : ''}
            {hostOf(p.url)}
            {typeof p.likes === 'number' && p.likes > 0 ? ` · ${fmtCount(p.likes)} suka` : ''}
          </p>
        </div>
      </div>

      <span className="urlbox">{p.url}</span>

      <div className="preset__acts">
        <button type="button" className="btn btn--ink btn--sm" onClick={copy} aria-label="Salin tautan preset">
          <GlassFx kind="lens" tone="light" prio={3} pos="50% 45%" />
          <Icon name={copied ? 'check' : 'copy'} size={16} />
          {copied ? 'Tersalin' : 'Salin'}
        </button>
        <a className="btn btn--ghost btn--sm" href={p.url} target="_blank" rel="noopener noreferrer nofollow" aria-label="Buka tautan preset di tab baru">
          <Icon name="external" size={16} />
          Buka
        </a>
      </div>
    </article>
  );
}
