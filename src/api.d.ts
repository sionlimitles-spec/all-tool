declare module '@/src/api.js' {
  export type FindStep = 'video' | string;
  export function findPresets(raw: string, opts?: { signal?: AbortSignal; onStep?: (s: string) => void }): Promise<any>;
  export function loadTemplate(cat: string, opts?: { signal?: AbortSignal }): Promise<any>;
  export function clientTemplate(cat: string, opts?: { signal?: AbortSignal }): Promise<any>;
  export function searchSongs(q: string, pool: any[], opts?: { signal?: AbortSignal }): Promise<any>;
  export function downloadMeta(raw: string, opts?: { signal?: AbortSignal }): Promise<any>;
  export function fmtCount(n: number): string;
  export function fmtDuration(s: number): string;
}
