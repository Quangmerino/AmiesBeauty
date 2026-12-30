import type { NewsArticle } from '../types/models';

// Các bản tin cũ trên GitHub hoặc trong cache có thể dùng chung ID bị cắt ngắn.
export function normalizeNews(data: unknown): NewsArticle[] {
  if (!Array.isArray(data)) return [];
  const articles = new Map<string, NewsArticle>();
  for (const row of data) {
    if (typeof row?.url !== 'string' || typeof row.title !== 'string' || !row.title.trim()) continue;
    try {
      const url = new URL(row.url);
      if (!['http:', 'https:'].includes(url.protocol)) continue;
      url.hash = '';
      const id = url.href;
      if (!articles.has(id)) articles.set(id, { ...row, url: id, id });
    } catch {
      continue;
    }
  }
  return [...articles.values()];
}
