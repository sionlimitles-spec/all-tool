import React, { useEffect, useRef } from 'react';

const PATHS = {
  home: (
    <>
      <path d="M3 10.6 12 3.5l9 7.1V20a1 1 0 0 1-1 1h-5v-6.2H9V21H4a1 1 0 0 1-1-1z" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5.5l10.5-2v12.2" />
      <circle cx="6.5" cy="18" r="2.6" />
      <circle cx="17" cy="15.7" r="2.4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m16.4 16.4 4.6 4.6" />
    </>
  ),
  link: (
    <>
      <path d="M10.2 13.8a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1.3 1.3" />
      <path d="M13.8 10.2a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1.3-1.3" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
      <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M19 14.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4.5" />
    </>
  ),
  play: <path d="M8 5.2v13.6L19 12z" />,
  heart: <path d="M12 20s-7.2-4.4-7.2-9.6A4 4 0 0 1 12 7.9a4 4 0 0 1 7.2 2.5C19.2 15.6 12 20 12 20z" />,
  chat: <path d="M4 5.5h16v10.2H9.6L4 20z" />,
  x: (
    <>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4.5V10h-5.2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <path d="M12 7.8v.2" />
    </>
  ),
  chevron: <path d="m9 5.5 6.5 6.5L9 18.5" />,
  clipboard: (
    <>
      <rect x="6" y="4.5" width="12" height="16" rx="2.5" />
      <path d="M9.5 4.5V3.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v.7" />
      <path d="M9.5 11h5" />
      <path d="M9.5 15h3.5" />
    </>
  ),
  drive: (
    <>
      <path d="M9.2 3.5h5.6L21 14.2l-2.9 5.3H5.9L3 14.2z" />
      <path d="M9.2 3.5 6 9.3h12.2L15 3.5" />
      <path d="M6 9.3 8.9 19.5M18.1 9.3 15.1 19.5" />
    </>
  ),
  check: <path d="m5 12.5 4.4 4.4L19 7.3" />,
  download: (
    <>
      <path d="M12 4v11" />
      <path d="m7.5 10.8 4.5 4.5 4.5-4.5" />
      <path d="M5 19.5h14" />
    </>
  ),
};

export function Icon({ name, size = 22, className = '' }) {
  return (
    <svg
      className={'ic ' + className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name] || null}
    </svg>
  );
}

export function Spinner({ size = 18 }) {
  return (
    <svg className="spin" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".22" strokeWidth="2.6" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyState({ icon = 'search', title, children, action }) {
  return (
    <div className="state-card" role="status">
      <span className="state-ic">
        <Icon name={icon} size={24} />
      </span>
      <p className="state-title">{title}</p>
      {children ? <p className="state-body">{children}</p> : null}
      {action || null}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const hint =
    error && error.code === 'RATE_LIMITED'
      ? 'Tunggu sebentar lalu coba lagi.'
      : error && (error.code === 'UPSTREAM_BLOCKED' || error.code === 'UPSTREAM_RATE_LIMITED')
        ? 'Sumber data publik sedang membatasi akses. Coba lagi beberapa saat.'
        : 'Periksa koneksi lalu coba lagi.';
  return (
    <div className="state-card state-card--err" role="alert">
      <span className="state-ic state-ic--err">
        <Icon name="info" size={24} />
      </span>
      <p className="state-title">Belum berhasil</p>
      <p className="state-body">{(error && error.message) || 'Terjadi galat.'} {hint}</p>
      {onRetry ? (
        <button type="button" className="btn btn-soft btn-sm" onClick={onRetry}>
          <Icon name="refresh" size={17} />
          Coba lagi
        </button>
      ) : null}
    </div>
  );
}

// Skeleton kartu untuk grid template / hasil lagu.
export function SkeletonGrid({ count = 4 }) {
  return (
    <div className="tgrid" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="tcard tcard--sk" key={i}>
          <div className="tcard__cover sk" />
          <div className="tcard__body">
            <div className="sk sk-line" style={{ width: '92%' }} />
            <div className="sk sk-line" style={{ width: '62%' }} />
            <div className="sk sk-line sk-line--sm" style={{ width: '44%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PresetSkeleton() {
  return (
    <div className="plist" aria-hidden="true">
      {[0, 1].map((i) => (
        <div className="preset preset--sk" key={i}>
          <div className="sk sk-line" style={{ width: '38%' }} />
          <div className="sk sk-line" style={{ width: '78%' }} />
          <div className="sk sk-line sk-line--sm" style={{ width: '52%' }} />
        </div>
      ))}
    </div>
  );
}

// Kunci scroll halaman + fokus saat sheet terbuka.
export function useModalA11y(ref, onClose, active) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!active) return undefined;
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = ref.current;
    if (el) {
      const first = el.querySelector('[data-autofocus]') || el;
      try {
        first.focus({ preventScroll: true });
      } catch {
        /* noop */
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const nodes = el.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      const list = Array.from(nodes).filter((n) => n.offsetParent !== null || n === el);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try {
          prevFocus.focus({ preventScroll: true });
        } catch {
          /* noop */
        }
      }
    };
  }, [ref, active]);
}
