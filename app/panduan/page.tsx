import type { Metadata } from 'next';
import Link from 'next/link';
import TopBar from '@/components/TopBar';
import { Icon } from '@/components/Icon';
import { guidesFromDb } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Panduan', description: 'Cara pakai AM Finder dan Downloader, batasan, sumber data, dan hak cipta.' };

export default async function Page() {
  let guides: Awaited<ReturnType<typeof guidesFromDb>> = [];
  try {
    guides = await guidesFromDb();
  } catch {
    guides = [];
  }
  return (
    <>
      <TopBar title="Panduan" sub="Cara pakai & batasan" back="/" backLabel="Kembali ke beranda" />
      <section className="rise" style={{ ['--i' as string]: 0 }}>
        <p className="kicker kicker--mute">Baca dulu · 5 menit</p>
        <h1 className="display" style={{ fontSize: 'clamp(36px, 11vw, 46px)' }}>
          Panduan<span className="display__dot" aria-hidden="true" />
        </h1>
        <p className="lead">Semua yang perlu diketahui sebelum memakai AM Finder dan Downloader.</p>
      </section>

      <div className="block rise" style={{ ['--i' as string]: 1 }}>
        {guides.length ? (
          guides.map((g, i) => (
            <details className="acc" key={g.slug} open={i === 0}>
              <summary>
                <span className="acc__n" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="acc__t">
                  <b>{g.title}</b>
                  <span>{g.summary}</span>
                </span>
                <Icon name="chevronDown" size={18} className="acc__chev" />
              </summary>
              <div className="acc__body">
                {String(g.body || '')
                  .split(/\n\s*\n/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((p, k) => (
                    <p key={k}>{p}</p>
                  ))}
              </div>
            </details>
          ))
        ) : (
          <div className="state">
            <span className="state__ic">
              <Icon name="book" size={22} />
            </span>
            <span className="state__title">Panduan sedang tidak bisa dimuat</span>
            <span className="state__text">Coba muat ulang halaman sebentar lagi.</span>
          </div>
        )}
      </div>

      <div className="block">
        <Link href="/am-finder" className="btn btn--ink">
          <Icon name="spark" size={18} />
          Coba AM Finder
        </Link>
      </div>
      <p className="footnote">All Tool · Panduan</p>
    </>
  );
}
