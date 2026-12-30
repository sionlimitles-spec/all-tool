-- All Tool · skema inti: katalog preset AM, statistik pemakaian, cache API, panduan.
-- Aturan akses: RLS aktif di semua tabel.
--   anon/authenticated : baca konten publik + cache yang belum kedaluwarsa, insert event pemakaian (tanpa bisa membaca barisnya).
--   service_role       : tulis administratif (seed katalog, upsert cache) hanya dari server.

create extension if not exists pgcrypto;

-- 1. Katalog video preset Alight Motion (kurasi)
create table if not exists public.am_videos (
  video_id      text primary key check (video_id ~ '^[0-9]{15,20}$'),
  url           text not null,
  title         text not null default '',
  creator       text not null default '',
  creator_name  text not null default '',
  cover_url     text,
  duration_s    integer not null default 0 check (duration_s >= 0),
  plays         bigint not null default 0,
  likes         bigint not null default 0,
  category      text not null default 'populer',
  tags          text[] not null default '{}',
  featured      boolean not null default false,
  active        boolean not null default true,
  fetched_at    timestamptz not null default now()
);
create index if not exists am_videos_category_idx on public.am_videos(category) where active;

-- 2. Tautan preset per video
create table if not exists public.am_presets (
  id          uuid primary key default gen_random_uuid(),
  video_id    text not null references public.am_videos(video_id) on delete cascade,
  url         text not null,
  kind        text not null default 'link',
  label       text not null default '',
  tags        text[] not null default '{}',
  note        text not null default '',
  source      text not null default 'katalog',
  likes       integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (video_id, url)
);
create index if not exists am_presets_video_idx on public.am_presets(video_id) where active;

-- 3. Statistik pemakaian tool (append-only)
create table if not exists public.tool_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  tool        text not null check (tool in ('amfind','template','song','downloader','preset','sound')),
  action      text not null check (action in ('search','view','download','meta','error','play')),
  platform    text check (platform is null or platform ~ '^[a-z0-9_-]{2,24}$'),
  ok          boolean not null default true,
  ms          integer check (ms is null or (ms >= 0 and ms <= 600000)),
  ref         text check (ref is null or ref ~ '^[A-Za-z0-9:_-]{1,64}$')
);
create index if not exists tool_events_created_idx on public.tool_events(created_at desc);
create index if not exists tool_events_tool_idx on public.tool_events(tool, created_at desc);

-- 4. Cache / cadangan hasil API upstream
create table if not exists public.api_cache (
  key         text primary key check (char_length(key) <= 200),
  payload     jsonb not null,
  fetched_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists api_cache_expires_idx on public.api_cache(expires_at);

-- 5. Konten Panduan
create table if not exists public.guides (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  title       text not null,
  summary     text not null default '',
  body        text not null,
  icon        text not null default 'book',
  position    integer not null default 0,
  published   boolean not null default true,
  updated_at  timestamptz not null default now()
);

-- RLS aktif
alter table public.am_videos   enable row level security;
alter table public.am_presets  enable row level security;
alter table public.tool_events enable row level security;
alter table public.api_cache   enable row level security;
alter table public.guides      enable row level security;

-- Hak akses dasar: anon tidak boleh menulis tabel konten
revoke all on public.am_videos, public.am_presets, public.api_cache, public.guides, public.tool_events from anon, authenticated;

-- Baca publik
grant select on public.am_videos, public.am_presets, public.api_cache, public.guides to anon, authenticated;
-- Event: hanya insert kolom tertentu, tidak bisa baca
grant insert (tool, action, platform, ok, ms, ref) on public.tool_events to anon, authenticated;
-- service_role (server)
grant all on public.am_videos, public.am_presets, public.tool_events, public.api_cache, public.guides to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Policies
drop policy if exists am_videos_read_public on public.am_videos;
create policy am_videos_read_public on public.am_videos
  for select to anon, authenticated using (active);

drop policy if exists am_presets_read_public on public.am_presets;
create policy am_presets_read_public on public.am_presets
  for select to anon, authenticated using (active);

drop policy if exists api_cache_read_live on public.api_cache;
create policy api_cache_read_live on public.api_cache
  for select to anon, authenticated using (expires_at > now());

drop policy if exists guides_read_published on public.guides;
create policy guides_read_published on public.guides
  for select to anon, authenticated using (published);

drop policy if exists tool_events_insert_public on public.tool_events;
create policy tool_events_insert_public on public.tool_events
  for insert to anon, authenticated
  with check (created_at > now() - interval '1 minute' and created_at < now() + interval '1 minute');

-- Ringkasan statistik untuk publik (hanya agregat, tanpa baris mentah)
create or replace function public.tool_stats()
returns table (tool text, total bigint, last_7d bigint, last_24h bigint)
language sql
stable
security definer
set search_path = public
as $$
  select e.tool,
         count(*)::bigint,
         count(*) filter (where e.created_at >= now() - interval '7 days')::bigint,
         count(*) filter (where e.created_at >= now() - interval '24 hours')::bigint
  from public.tool_events e
  group by e.tool
  order by 2 desc;
$$;
revoke all on function public.tool_stats() from public;
grant execute on function public.tool_stats() to anon, authenticated;

-- Simpan/segarkan event dari server memakai RPC (opsional, service role)
create or replace function public.tool_stat_total()
returns bigint
language sql stable security definer set search_path = public
as $$ select count(*)::bigint from public.tool_events $$;
revoke all on function public.tool_stat_total() from public;
grant execute on function public.tool_stat_total() to anon, authenticated;
