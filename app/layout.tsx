import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';
import BottomNav from '@/components/BottomNav';
import SoundLayer from '@/components/SoundLayer';

export const metadata: Metadata = {
  title: { default: 'All Tool · AM Finder & Downloader', template: '%s · All Tool' },
  description:
    'All Tool: AM Finder (cari preset Alight Motion dari tautan TikTok) dan Downloader video, audio, foto publik dari enam platform. Gratis, tanpa akun.',
  applicationName: 'All Tool',
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#010101',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <div className="page">{children}</div>
        <BottomNav />
        <SoundLayer />
      </body>
    </html>
  );
}
