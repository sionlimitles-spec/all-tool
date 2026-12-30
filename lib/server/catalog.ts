// Data katalog dari Supabase: cadangan saat sumber TikTok sedang limit, juga isi halaman Home, Panduan, Profil.

export type CatalogItem = {
  id: string;
  url: string;
  title: string;
  cover: string;
  play: string;
  duration: number;
  created: number;
  stats: { plays: number; likes: number; comments: number; shares: number };
  author: { unique_id: string; nickname: string; avatar: string };
  music: { id: string; title: string; author: string; cover: string };
};

type VideoRow = {
  video_id: string;
  url: string;
  title: string;
  creator: string;
  creator_name: string;
  cover_url: string | null;
  duration_s: number;
  plays: number;
  likes: number;
  category: string;
  tags: string[] | null;
  featured: boolean;
};

type PresetRow = { video_id: string; url: string; kind: string; label: string; tags: string[] | null; note: string; likes: number };
export type GuideRow = { slug: string; title: string; summary: string; body: string; icon: string; position: number };
export type VideoCard = CatalogItem & { category: string; tags: string[]; featured: boolean };

import { sbSelect, sbRpc } from './sb';

const VIDEO_COLS = 'video_id,url,title,creator,creator_name,cover_url,duration_s,plays,likes,category,tags,featured';

function toItem(v: VideoRow): VideoCard {
  return {
    id: v.video_id,
    url: v.url,
    title: v.title || '',
    cover: v.cover_url || '',
    play: '',
    duration: v.duration_s || 0,
    created: 0,
    stats: { plays: v.plays || 0, likes: v.likes || 0, comments: 0, shares: 0 },
    author: { unique_id: v.creator || '', nickname: v.creator_name || v.creator || '', avatar: '' },
    music: { id: '', title: '', author: '', cover: '' },
    category: v.category || 'populer',
    tags: Array.isArray(v.tags) ? v.tags : [],
    featured: !!v.featured,
  };
}

export async function videosByCategory(cat: string, limit = 24): Promise<VideoCard[]> {
  const safe = String(cat || 'populer').replace(/[^a-z0-9]/gi, '').slice(0, 16) || 'populer';
  const rows = await sbSelect<VideoRow>(
    'am_videos?select=' + VIDEO_COLS + '&active=eq.true&category=eq.' + safe + '&order=likes.desc&limit=' + limit
  );
  return (rows || []).map(toItem);
}

export async function allVideos(limit = 60): Promise<VideoCard[]> {
  const rows = await sbSelect<VideoRow>('am_videos?select=' + VIDEO_COLS + '&active=eq.true&order=featured.desc,likes.desc&limit=' + limit);
  return (rows || []).map(toItem);
}

export async function presetsFor(videoId: string) {
  const rows = await sbSelect<PresetRow>(
    'am_presets?select=video_id,url,kind,label,tags,note,likes&video_id=eq.' + encodeURIComponent(videoId) + '&active=eq.true&order=likes.desc'
  );
  return rows || [];
}

// Bentuk hasil sama dengan action=template (buildTemplateResult).
export async function templateFromDb(cat: string) {
  const items = await videosByCategory(cat);
  return { ok: true, cat, items, songs: [], total: items.length, via: 'supabase' };
}

export async function guidesFromDb(): Promise<GuideRow[]> {
  const rows = await sbSelect<GuideRow>('guides?select=slug,title,summary,body,icon,position&published=eq.true&order=position.asc');
  return rows || [];
}

export async function statsFromDb(): Promise<{ tool: string; total: number; last_7d: number; last_24h: number }[]> {
  const rows = await sbRpc<{ tool: string; total: number; last_7d: number; last_24h: number }[]>('tool_stats');
  return Array.isArray(rows) ? rows : [];
}
