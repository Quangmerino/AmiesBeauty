import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Newspaper,
  Search,
  Sparkles,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import type { NewsArticle } from '../types/models';
import { formatDateVN } from '../utils/format';

type NewsFilter = 'all' | 'dermatology' | 'nail' | 'lash' | 'saved';

const BOOKMARKS_KEY = 'amies_news_bookmarks';

const CATEGORY_META: Record<
  NewsArticle['category'],
  { label: string; badge: 'rose' | 'warning' | 'success' }
> = {
  dermatology: { label: 'Da liễu & Điều trị', badge: 'success' },
  nail: { label: 'Mẫu Móng (Nail)', badge: 'rose' },
  lash: { label: 'Mẫu Mi (Lash)', badge: 'warning' },
};

export function NewsPage() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<NewsFilter>('all');
  const [query, setQuery] = useState('');
  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    const rawNewsUrl =
      'https://raw.githubusercontent.com/Quangmerino/AmiesBeauty/main/public/data/news.json';
    fetch(rawNewsUrl)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .catch(() => fetch('./data/news.json').then((res) => res.json()))
      .then((data) => {
        if (!active) return;
        setArticles(Array.isArray(data?.articles) ? data.articles : []);
        setUpdatedAt(data?.updatedAt || '');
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
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (filter === 'saved' && !bookmarks.includes(a.id)) return false;
      if (
        filter !== 'all' &&
        filter !== 'saved' &&
        a.category !== filter
      ) {
        return false;
      }
      if (q) {
        return (
          a.title.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.sourceName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [articles, filter, query, bookmarks]);

  const tabs: { key: NewsFilter; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'dermatology', label: 'Bệnh lý & Da' },
    { key: 'nail', label: 'Nail Trend' },
    { key: 'lash', label: 'Mi (Lash)' },
    { key: 'saved', label: `Đã lưu (${bookmarks.length})` },
  ];

  return (
    <MobileShell
      title="Tin tức chuyên ngành"
      subtitle={
        updatedAt
          ? `Cập nhật: ${formatDateVN(updatedAt.slice(0, 10))}`
          : 'Da liễu, Nail & Mi Trend'
      }
    >
      <div className="relative">
        <Search className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm kiến thức da liễu, mẫu nail, mi..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
        />
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              filter === t.key
                ? 'bg-spa-rose text-white border-spa-rose-deep'
                : 'bg-white text-spa-muted border-spa-border'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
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
          title="Chưa có bài viết phù hợp"
          description="Thử chọn chuyên mục khác hoặc xóa từ khóa tìm kiếm."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((article) => {
            const meta = CATEGORY_META[article.category];
            const isSaved = bookmarks.includes(article.id);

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

                <div className="flex items-center justify-between gap-2">
                  <Badge variant={meta.badge}>{meta.label}</Badge>
                  <span className="text-[11px] text-spa-muted">
                    {article.sourceName} • {formatDateVN(article.publishedAt.slice(0, 10))}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-spa-plum leading-snug">
                  {article.title}
                </h3>
                <p className="text-xs text-spa-muted line-clamp-2 leading-relaxed">
                  {article.summary}
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-spa-border/70">
                  <button
                    type="button"
                    onClick={() => toggleBookmark(article.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      isSaved
                        ? 'bg-spa-rose-soft text-spa-rose-deep border-spa-rose/40'
                        : 'bg-white text-spa-muted border-spa-border'
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                    />
                    <span>{isSaved ? 'Đã lưu' : 'Lưu bài'}</span>
                  </button>

                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-spa-cream border border-spa-border text-xs font-semibold text-spa-plum hover:bg-spa-rose-soft"
                  >
                    <span>Đọc bài gốc</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </MobileShell>
  );
}
