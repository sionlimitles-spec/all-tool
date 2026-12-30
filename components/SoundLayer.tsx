'use client';

import { useEffect } from 'react';
import { initSfx, playSfx } from '@/lib/client/sfx';

// Satu pendengar untuk semua tombol: bunyi ketuk singkat saat elemen interaktif ditekan.
export default function SoundLayer() {
  useEffect(() => {
    initSfx();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || typeof t.closest !== 'function') return;
      const el = t.closest('button, a[href], summary, [role="button"]') as HTMLElement | null;
      if (!el || el.closest('[data-nosfx]')) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
      playSfx('tap');
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  return null;
}
