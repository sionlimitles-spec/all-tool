'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './Icon';
import GlassFx from './GlassFx';

const ITEMS = [
  { href: '/', label: 'Beranda', icon: 'home' },
  { href: '/am-finder', label: 'AM Finder', icon: 'spark' },
  { href: '/downloader', label: 'Unduh', icon: 'download' },
  { href: '/panduan', label: 'Panduan', icon: 'book' },
];

export default function BottomNav() {
  const pathname = usePathname() || '/';
  return (
    <nav className="nav" aria-label="Navigasi utama">
      <div className="nav__in">
        <GlassFx kind="lens" prio={9} pos="50% 40%" />
        {ITEMS.map((it) => {
          const active = it.href === '/' ? pathname === '/' : pathname === it.href || pathname.startsWith(it.href + '/');
          return (
            <Link key={it.href} href={it.href} className="nav__item" aria-current={active ? 'page' : undefined}>
              {active ? <GlassFx kind="blob" tone="light" prio={1} pos="50% 62%" /> : null}
              <Icon name={it.icon} size={20} stroke={1.8} />
              <span>{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
