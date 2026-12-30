import TopBar from '@/components/TopBar';
import HomeView from '@/components/HomeView';
import { allVideos, guidesFromDb } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

export default async function Page() {
  let videos: Awaited<ReturnType<typeof allVideos>> = [];
  let guideCount = 0;
  try {
    const [v, g] = await Promise.all([allVideos(14), guidesFromDb()]);
    videos = v;
    guideCount = g.length;
  } catch {
    /* katalog tetap tampil walau Supabase sedang tidak bisa dihubungi */
  }
  return (
    <>
      <TopBar title="All Tool" sub="Edisi 02 · Hitam putih" />
      <HomeView videos={videos} guideCount={guideCount} />
    </>
  );
}
