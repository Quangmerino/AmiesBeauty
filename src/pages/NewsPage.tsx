import { useEffect, useMemo, useState } from 'react';
import { Bookmark, ExternalLink, Newspaper, Search, Sparkles } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Button, Input, ToggleChip } from '../components/ui/form';
import type { NewsArticle } from '../types/models';
import { formatDateVN, normalizeVietnamese } from '../utils/format';

type NewsFilter = 'all' | 'dermatology' | 'nail' | 'lash' | 'saved';

const BOOKMARKS_KEY = 'amies_news_bookmarks';

type CategoryMeta = { label: string; badge: 'rose' | 'warning' | 'success' | 'neutral' };

const CATEGORY_META: Record<NewsArticle['category'], CategoryMeta> = {
  dermatology: { label: 'Da liễu & Điều trị', badge: 'success' },
  nail: { label: 'Mẫu Móng (Nail)', badge: 'rose' },
  lash: { label: 'Mẫu Mi (Lash)', badge: 'warning' },
};

const FALLBACK_META: CategoryMeta = { label: 'Tin tức khác', badge: 'neutral' };

function getCategoryMeta(category: string | undefined): CategoryMeta {
  return (category && CATEGORY_META[category as NewsArticle['category']]) || FALLBACK_META;
}

function formatPublished(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10) return '';
  return formatDateVN(value.slice(0, 10));
}

export function NewsPage() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<NewsFilter>('all');
  const [query, setQuery] = useState('');
  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    const rawNewsUrl =
      'https://raw.githubusercontent.com/Quangmerino/AmiesBeauty/main/public/data/news.json';
    fetch(rawNewsUrl)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .catch(() => fetch('./data/news.json').then((res) => res.json()))
      .then((data) => {
        if (!active) return;
        const list: NewsArticle[] = Array.isArray(data?.articles)
          ? data.articles.filter(
              (a: Partial<NewsArticle> | null) => a && typeof a.id === 'string' && a.title
            )
          : [];
        setArticles(list);
        setUpdatedAt(typeof data?.updatedAt === 'string' ? data.updatedAt : '');
      })
      .catch(() => {
        if (active) setArticles([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {
        /* bộ nhớ đầy / chế độ riêng tư: vẫn giữ trong phiên */
      }
      return next;
    });
  };

  /** Chỉ đếm bài đã lưu còn tồn tại trong danh sách tin hiện tại */
  const savedCount = useMemo(() => {
    const ids = new Set(articles.map((a) => a.id));
    return bookmarks.filter((id) => ids.has(id)).length;
  }, [articles, bookmarks]);

  const filtered = useMemo(() => {
    const q = normalizeVietnamese(query);
    return articles.filter((a) => {
      if (filter === 'saved' && !bookmarks.includes(a.id)) return false;
      if (filter !== 'all' && filter !== 'saved' && a.category !== filter) {
        return false;
      }
      if (q) {
        const haystack = normalizeVietnamese(
          [a.title, a.summary, a.sourceName].filter(Boolean).join(' ')
        );
        return haystack.includes(q);
      }
      return true;
    });
  }, [articles, filter, query, bookmarks]);

  const tabs: { key: NewsFilter; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'dermatology', label: 'Bệnh lý & Da' },
    { key: 'nail', label: 'Nail Trend' },
    { key: 'lash', label: 'Mi (Lash)' },
    { key: 'saved', label: loading ? 'Đã lưu' : `Đã lưu (${savedCount})` },
  ];

  const updatedLabel = formatPublished(updatedAt);

  return (
    <MobileShell
      title="Tin tức chuyên ngành"
      subtitle={updatedLabel ? `Cập nhật: ${updatedLabel}` : 'Da liễu, Nail & Mi Trend'}
    >
      <Input
        type="search"
        leftIcon={<Search className="w-4 h-4" />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Tìm kiến thức da liễu, mẫu nail, mi..."
        aria-label="Tìm bài viết"
      />

      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <ToggleChip key={t.key} active={filter === t.key} onClick={() => setFilter(t.key)}>
            {t.label}
          </ToggleChip>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-white border border-spa-border animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Newspaper className="w-6 h-6" />}
          title={articles.length === 0 ? 'Chưa tải được tin tức' : 'Chưa có bài viết phù hợp'}
          description={
            articles.length === 0
              ? 'Kiểm tra kết nối mạng rồi mở lại trang này.'
              : 'Thử chọn chuyên mục khác hoặc xóa từ khóa tìm kiếm.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((article) => {
            const meta = getCategoryMeta(article.category);
            const isSaved = bookmarks.includes(article.id);
            const published = formatPublished(article.publishedAt);

            return (
              <Card key={article.id} className="space-y-2.5">
                {article.imageUrl ? (
                  <img
                    src={article.imageUrl}
                    alt={article.title}
                    loading="lazy"
                    className="w-full h-36 object-cover rounded-xl bg-spa-rose-soft"
                  />
                ) : (
                  <div className="w-full h-24 rounded-xl bg-gradient-to-r from-spa-rose-soft via-spa-cream to-spa-rose/15 border border-spa-border flex items-center justify-center gap-2 text-spa-rose-deep">
                    <Sparkles className="w-5 h-5" />
                    <span className="text-xs font-semibold">{meta.label}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={meta.badge}>{meta.label}</Badge>
                  <span className="text-xs text-spa-muted min-w-0 truncate">
                    {[article.sourceName, published].filter(Boolean).join(' • ')}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-spa-plum leading-snug break-words">
                  {article.title}
                </h3>
                {article.summary && (
                  <p className="text-xs text-spa-muted line-clamp-2 leading-relaxed">
                    {article.summary}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                  <Button
                    size="sm"
                    variant={isSaved ? 'soft' : 'outline'}
                    aria-pressed={isSaved}
                    leftIcon={<Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />}
                    onClick={() => toggleBookmark(article.id)}
                  >
                    {isSaved ? 'Đã lưu' : 'Lưu bài'}
                  </Button>

                  {article.url && (
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-spa-border text-xs font-semibold text-spa-plum hover:bg-spa-cream whitespace-nowrap"
                    >
                      <span>Đọc bài gốc</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </MobileShell>
  );
}
