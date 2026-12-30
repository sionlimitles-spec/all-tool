import type { Metadata } from 'next';
import TopBar from '@/components/TopBar';
import DownloaderView from '@/components/DownloaderView';

export const metadata: Metadata = {
  title: 'Downloader · video, audio, foto dari 6 platform',
  description: 'Unduh video, audio, dan foto publik dari TikTok, YouTube, Instagram, Pinterest, Douyin, dan Facebook.',
};

export default function Page() {
  return (
    <>
      <TopBar title="Downloader" sub="Tool 02 · 6 platform" back="/" backLabel="Kembali ke beranda" />
      <DownloaderView />
    </>
  );
}
