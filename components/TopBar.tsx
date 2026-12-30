import Link from 'next/link';
import { Icon } from './Icon';
import SoundToggle from './SoundToggle';

export default function TopBar({ title, sub, back, backLabel }: { title: string; sub?: string; back?: string; backLabel?: string }) {
  return (
    <header className="topbar">
      <Link href={back || '/'} className="topbar__brand" aria-label={back ? backLabel || 'Kembali' : 'All Tool, ke beranda'}>
        <span className="brandmark">{back ? <Icon name="arrowLeft" size={18} /> : 'AT'}</span>
        <span className="topbar__name">
          <b>{title}</b>
          <span>{sub || 'All Tool'}</span>
        </span>
      </Link>
      <div className="topbar__acts">
        <SoundToggle />
        <Link href="/profil" className="iconbtn" aria-label="Profil dan pengaturan" title="Profil">
          <Icon name="settings" size={20} />
        </Link>
      </div>
    </header>
  );
}
