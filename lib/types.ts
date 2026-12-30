export type VideoCard = {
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
  category: string;
  tags: string[];
  featured: boolean;
};

export type Preset = {
  url: string;
  kind: string;
  label?: string;
  tags: string[];
  note?: string;
  from?: string;
  fromLabel?: string;
  likes?: number | null;
  author?: { unique_id?: string; nickname?: string } | null;
  meta?: { title?: string; image?: string; size?: string; description?: string };
};

export type FindVideo = {
  id: string;
  url: string;
  title: string;
  cover: string;
  play: string;
  duration: number;
  stats: { plays: number; likes: number; comments: number; shares: number; collects?: number };
  author: { unique_id: string; nickname: string; avatar: string };
  music?: { title?: string; author?: string };
};

export type FindResult = {
  ok: boolean;
  video: FindVideo;
  presets: Preset[];
  scan: {
    commentsRead: number;
    commentsTotal: number;
    repliesRead: number;
    replyThreads: number;
    bioOk: boolean;
    commentsOk: boolean;
    ms: number;
  };
  via?: string;
  origin?: string;
};

export type TemplateResult = { ok: boolean; cat: string; items: VideoCard[]; songs?: VideoCard[]; total?: number; via?: string };

export type DlFormat = { id: string; kind: 'video' | 'audio' | 'image'; label: string; note?: string; size?: number; dl: string; ext?: string };

export type DlResult = {
  ok: boolean;
  platform: string;
  platformLabel: string;
  title?: string;
  author?: string;
  thumbnail?: string;
  duration?: number;
  formats: DlFormat[];
};
