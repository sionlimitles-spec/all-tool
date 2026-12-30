import type { Metadata } from 'next';
import TopBar from '@/components/TopBar';
import ProfileView from '@/components/ProfileView';
import { statsFromDb, allVideos, presetsFor } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Profil & pengaturan' };

export default async function Page() {
  let stats: Awaited<ReturnType<typeof statsFromDb>> = [];
  let videos = 0;
  let presets = 0;
  try {
    stats = await statsFromDb();
  } catch {
    stats = [];
  }
  try {
    const vids = await allVideos(40);
    videos = vids.length;
    const lists = await Promise.all(vids.slice(0, 12).map((v) => presetsFor(v.id)));
    presets = lists.reduce((a, l) => a + l.length, 0);
  } catch {
    videos = 0;
  }
  return (
    <>
      <TopBar title="Profil" sub="Pengaturan & info" back="/" backLabel="Kembali ke beranda" />
      <ProfileView stats={stats} presetCount={presets} videoCount={videos} />
    </>
  );
}
