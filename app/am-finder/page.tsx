import type { Metadata } from 'next';
import TopBar from '@/components/TopBar';
import AmFinderView from '@/components/AmFinderView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'AM Finder · cari preset Alight Motion dari tautan TikTok',
  description: 'Tempel tautan TikTok, temukan tautan preset Alight Motion (XML, 5 MB, Google Drive) dari deskripsi, komentar, dan balasan kreator.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ url?: string | string[]; tab?: string | string[] }> }) {
  const sp = await searchParams;
  const rawUrl = Array.isArray(sp.url) ? sp.url[0] : sp.url;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const url = typeof rawUrl === 'string' && /tiktok\.com|^\d{15,25}$/i.test(rawUrl) ? rawUrl.slice(0, 600) : '';
  const tab = rawTab === 'template' ? 'template' : 'link';
  return (
    <>
      <TopBar title="AM Finder" sub="Tool 01 · Alight Motion" back="/" backLabel="Kembali ke beranda" />
      <AmFinderView initialUrl={url} initialTab={tab} />
    </>
  );
}
