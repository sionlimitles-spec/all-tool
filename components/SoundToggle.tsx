'use client';

import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import GlassFx from './GlassFx';
import { initSfx, isSfxOn, setSfx } from '@/lib/client/sfx';

export default function SoundToggle() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    initSfx();
    setOn(isSfxOn());
    const sync = (e: Event) => setOn(!!(e as CustomEvent).detail);
    window.addEventListener('alltool:sfx', sync);
    return () => window.removeEventListener('alltool:sfx', sync);
  }, []);

  return (
    <button
      type="button"
      className="iconbtn"
      aria-pressed={on}
      aria-label={on ? 'Matikan efek suara' : 'Nyalakan efek suara'}
      title={on ? 'Efek suara: nyala' : 'Efek suara: senyap'}
      onClick={() => setSfx(!on)}
    >
      {on ? <GlassFx kind="blob" tone="light" prio={3} pos="50% 55%" /> : null}
      <Icon name={on ? 'volume' : 'volumeOff'} size={20} />
      <span className="iconbtn__dot" aria-hidden="true" />
    </button>
  );
}
