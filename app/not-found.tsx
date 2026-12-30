import Link from 'next/link';
import TopBar from '@/components/TopBar';
import { Icon } from '@/components/Icon';

export default function NotFound() {
  return (
    <>
      <TopBar title="Tidak ditemukan" sub="404" back="/" />
      <section className="block">
        <div className="state">
          <span className="state__ic">
            <Icon name="search" size={22} />
          </span>
          <span className="state__title">Halaman ini tidak ada</span>
          <span className="state__text">Mungkin tautannya salah atau halamannya sudah dipindahkan.</span>
          <Link href="/" className="btn btn--ink btn--sm" style={{ marginTop: 6 }}>
            <Icon name="home" size={16} />
            Ke beranda
          </Link>
        </div>
      </section>
    </>
  );
}
