# ALLTOOL · AM Finder

Web all-tool bertema gelap untuk mencari template atau preset Alight Motion dari video TikTok.
Tahap sekarang: dua tool aktif (AM Finder dan Downloader) di dalam web all-tool. Home berisi grid ubin tool; pilih AM Finder dulu, lalu muncul dua mode: **Finder Link** (tempel link TikTok) dan **Template** (jelajahi preset Alight Motion ala CapCut).

Live: https://all-tool-jbm.pages.dev

## Fitur

- **Home**: grid ubin tool (AM Finder sebagai tool pertama, Downloader sebagai tool kedua, plus kategori lain seperti Anime, Komik, Utility, Design, AI Tools), daftar tool, dan pencarian global.
- **Downloader** (`#/downloader`): tempel tautan publik dari TikTok, YouTube, Instagram (Reels), Pinterest (foto), Douyin, atau Facebook. Platform dikenali otomatis dari tautannya, lalu muncul kartu info (sampul, judul, kreator, durasi) dan pilihan format dengan ukuran berkas: MP4, M4A, atau JPG. Tombol Unduh memakai `/api/dl` yang hanya meneruskan stream dari CDN resmi (tidak ada berkas yang disimpan di server).
- **AM Finder, mode Finder Link**: tempel link TikTok (termasuk link pendek `vt.tiktok.com`) atau ID video 19 digit, lalu lihat info video (statistik, sound) dan link preset yang ditemukan dari deskripsi, komentar, balasan, dan bio kreator. Kartu preset menampilkan sumbernya (deskripsi, komentar, balasan kreator, bio), label jenis (Alight Motion, Google Drive, cermin, saluran WhatsApp), tag seperti `XML`/`5MB`, serta judul dan ukuran paket untuk share link Alight Motion.
- **AM Finder, mode Template**: feed preset dari hashtag TikTok dengan chip kategori (Populer, XML, 5 MB, Tutorial, Trend) dan pencarian judul lagu.
- **Cadangan berlapis**: server (TikWM, cache tepi) -> langsung dari perangkat -> data tersimpan di perangkat bila sumber gagal total.
- **Pratinjau**: sheet video dengan tombol putar, statistik, dan daftar link preset. Fallback ke tautan TikTok bila video tidak bisa diputar langsung.

## Cara kerja

- UI statis (Vite + React) di `dist/`.
- API di `functions/api/amfind.js` (Cloudflare Pages Function), aksi: `health | find | presetmeta | template | song | songs | unduh`. Logika ekstraksi bersama ada di `src/lib/amfind.js` (dipakai server dan jalur langsung dari perangkat).
- Sumber data: API publik TikWM, dipanggil serial dengan jeda minimal 1,1 detik per request (menghormati rate limit sumber).
- Urutan sumber data: **relay -> TikWM langsung -> jalur perangkat (klien) -> katalog Supabase**. IP Cloudflare diblokir TikWM ("Free Api Limit"), jadi panggilan lebih dulu lewat relay Supabase Edge Function `tikwm-relay` (`supabase/functions/tikwm-relay/index.ts`). Relay hanya meneruskan GET ke `https://www.tikwm.com/api/*` (host + path di-allowlist, wajib header `x-relay-key`, batas 3 MB, timeout 9 detik, tanpa menyimpan data). URL + kunci relay disimpan sebagai secret Worker `TIKWM_RELAY_URL` / `TIKWM_RELAY_KEY`; kunci yang sama menjadi secret Supabase `TIKWM_RELAY_KEY`. Field `origin` pada respons `find` (`relay | direct`) dan baris "Sumber: ..." di UI menunjukkan jalur yang dipakai.
- Supaya hemat kuota (TikWM membatasi 1 permintaan/detik), komentar dibaca per halaman dan balasan hanya diambil untuk thread yang paling mungkin memuat tautan; begitu balasan kreator memuat link preset, sisa thread dilewati.
- `find` menyelesaikan link pendek (ikut redirect), mengambil metadata postingan (termasuk sound), membaca deskripsi, komentar berhalaman (maks. 3 halaman) dan balasan kreator, bio kreator bila belum ada link, lalu mengambil link preset (share `alightcreative.com`, `alight.link`, Google Drive, cermin, saluran WhatsApp, file XML) dan mengelompokkannya.
- `presetmeta` mengambil judul, gambar, dan ukuran paket dari share link Alight Motion (og:title + og:image), lalu digabungkan ke kartu hasil.
- Cache tepi (`caches.default`) dipakai untuk `find`, `template`, `song`, `songs`, dan `unduh` (5 sampai 15 menit; 6 jam untuk `unduh`).
- Downloader: `functions/api/downloader.js` (`GET /api/downloader?url=`) dan `functions/api/dl.js` (`GET /api/dl?u=&n=`, proxy stream dengan allowlist host CDN; khusus YouTube ditambah `&yt=<id>&it=<itag>` agar URL googlevideo yang terikat IP diminta ulang dari Worker yang sama dengan yang mengunduh). Pengenal tautan bersama ada di `src/lib/downloader.js`. Sumber tanpa API key (diuji 30 Des 2026): siputzx `/api/d/tiktok` (cadangan TikWM), clipto `/api/youtube`, siputzx `/api/d/socialdl` (Instagram), meta halaman pin Pinterest + cadangan 9xbuddy (foto), siputzx `/api/d/douyin`, siputzx `/api/d/facebook`.
- Rate limit per IP: 30 permintaan per menit untuk `find`, 60 untuk aksi lain.

## Jalankan lokal

```bash
npm install
npm run dev          # UI saja, /api tidak aktif
# atau uji penuh (UI + Pages Function):
npm run build
node test/serve.mjs  # http://127.0.0.1:8788
```

## Uji UI

Butuh Chromium dan Node 22+ (WebSocket bawaan):

```bash
node test/serve.mjs &
SHOT_DIR=/tmp/shots-app node test/ui.mjs
```

Harness CDP ini memeriksa viewport 360x800: overflow horizontal, tap target minimal 44px, focus trap dan Esc di sheet, state kosong/loading/error, serta error konsol.

Uji jalur cadangan (perlu server kedua yang sengaja diblokir):

```bash
APP_PORT=8789 BLOCK=1 node test/serve.mjs &
SHOT_DIR=/tmp/shots-fb node test/fallback.mjs
```

## Deploy

Web ini berjalan sebagai Cloudflare Worker (OpenNext, Next.js 16) di `https://all-tool.sionlimitles.workers.dev`.

- Build: `npx opennextjs-cloudflare build`
- Deploy: `npx wrangler deploy`
- Secret Worker: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY` (jangan pernah masuk repo).
- Secret Worker tambahan untuk relay: `TIKWM_RELAY_URL` (`https://<ref>.supabase.co/functions/v1/tikwm-relay`), `TIKWM_RELAY_KEY` (acak 40 hex; juga disimpan sebagai secret Supabase `TIKWM_RELAY_KEY`). Tanpa `TIKWM_RELAY_URL`, Worker langsung memanggil TikWM (dari IP Cloudflare akan kena limit dan jatuh ke jalur perangkat).
- Cloudflare Pages lama memakai `scripts/pages-bridge.mjs` untuk mengalihkan ke Worker.

## Supabase

Project `xkmridijfezrykvryiga`: tabel `am_videos`, `am_presets`, `api_cache`, `guides`, `tool_events` + fungsi `tool_stats()`. RLS aktif. Katalog preset, cache, panduan, dan statistik dibaca dari sini; kalau sumber langsung menolak, UI memakai data katalog.

## Efek suara

Semua SFX di `public/sfx/` berasal dari Mixkit (Mixkit Free License, boleh dipakai komersial tanpa atribusi): `tap.mp3` (sfx/1109), `start.mp3` (sfx/2578), `ok.mp3` (sfx/221), `err.mp3` (sfx/1110). Default senyap; tombol suara di kanan atas, status tersimpan di localStorage `alltool.sfx`.

## Batasan Downloader

- YouTube: hanya format 360p (itag 18) yang sudah menyatu dengan suara. Resolusi lebih tinggi (1080p, 720p, 480p) dikirim tanpa suara dan diberi label "Tanpa suara".
- Instagram: Reels dan postingan video tunggal. Postingan carousel dan akun privat belum didukung.
- Pinterest: hanya pin foto (JPG resolusi asli dan 736px). Pin video belum didukung.
- Douyin dan Facebook: label format mengikuti petunjuk dari sumber (kualitas atau nama berkas); ukuran bisa kosong bila CDN tidak mengirim Content-Length.
- Semua sumber adalah API publik gratis tanpa jaminan ketersediaan. Bila sumber menolak, UI menampilkan pesan galat apa adanya dengan tombol Coba lagi.
- Tautan unduhan CDN punya masa berlaku (sekitar 1 jam). Unduhan hanya untuk keperluan pribadi; hargai hak cipta kreator.

## Batasan

- TikWM menolak IP datacenter Cloudflare dengan pesan `Free Api Limit: 1 request/second`, jadi semua panggilan lewat relay. Kalau relay mati atau kunci salah, Worker otomatis mencoba TikWM langsung lalu jalur perangkat (lebih lambat, 8-10 detik).
- TikWM memblokir sebagian endpoint dari IP tertentu (misalnya `feed/search`, `user/*`, `music/*`). Kode hanya memakai endpoint yang lolos saat pengujian: `feed/list`, `challenge/info`, `challenge/posts`, `comment/list`, `comment/reply`, `detail`, `user/info`.
- Hasil feed mengikuti postingan publik terbaru, jadi isi dan jumlah kartu bisa berubah dan tidak semua video punya link preset.
- Video memakai mp4 langsung dari CDN TikTok; sebagian browser atau perangkat tidak bisa memutarnya, jadi disediakan fallback ke TikTok.
- Sumber link preset adalah konten publik milik kreator. Gunakan untuk keperluan pribadi dan hargai hak kreator, aturan TikTok, dan aturan Alight Motion.
