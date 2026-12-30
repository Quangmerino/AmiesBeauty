import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../public/data/news.json');

const RSS_SOURCES = [
  {
    name: 'Sức khỏe & Đời sống',
    url: 'https://suckhoedoisong.vn/rss/dep.rss',
    category: 'dermatology',
  },
  {
    name: 'Allure Skin & Beauty',
    url: 'https://www.allure.com/feed/skin/rss',
    category: 'dermatology',
  },
  {
    name: 'Byrdie Nails & Beauty',
    url: 'https://www.byrdie.com/rss',
    category: 'nail',
    keywords: ['nail', 'manicure', 'pedicure', 'gel', 'polish', 'acrylic'],
  },
  {
    name: 'Allure Makeup & Lash',
    url: 'https://www.allure.com/feed/makeup/rss',
    category: 'lash',
    keywords: ['lash', 'eyelash', 'mascara', 'brow', 'eye'],
  },
];

function decodeHtml(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractImage(block) {
  const mediaMatch = block.match(/<(?:media:content|enclosure)[^>]+url=["']([^"']+)["']/i);
  if (mediaMatch) return mediaMatch[1];
  const imgMatch = block.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch) return imgMatch[1];
  return undefined;
}

function parseRssItems(xml, source) {
  const items = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];

  for (const raw of itemMatches) {
    const title = decodeHtml(extractTag(raw, 'title'));
    let link;
    try {
      const url = new URL(decodeHtml(extractTag(raw, 'link')));
      if (!['http:', 'https:'].includes(url.protocol)) continue;
      url.hash = '';
      link = url.href;
    } catch {
      continue;
    }
    const summary = decodeHtml(extractTag(raw, 'description')).slice(0, 180);
    const pubDateRaw = decodeHtml(extractTag(raw, 'pubDate'));
    const imageUrl = extractImage(raw);

    if (!title || !link) continue;

    if (source.keywords && source.keywords.length > 0) {
      const hay = `${title} ${summary}`.toLowerCase();
      const matched = source.keywords.some((kw) => hay.includes(kw));
      if (!matched) continue;
    }

    const parsedDate = pubDateRaw ? new Date(pubDateRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    items.push({
      id: link,
      title,
      summary: summary || 'Xem chi tiết bài viết từ nguồn chính thống.',
      url: link,
      imageUrl,
      sourceName: source.name,
      category: source.category,
      publishedAt,
    });
  }

  return items;
}

async function fetchSource(source) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AmiesSpaNewsBot/1.0 (+https://github.com)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    return parseRssItems(xml, source);
  } catch (err) {
    console.warn(`[fetch-news] Skip ${source.name}: ${err.message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const results = await Promise.all(RSS_SOURCES.map(fetchSource));
  const merged = results.flat();

  if (merged.length === 0) {
    console.log('[fetch-news] No new articles fetched; keeping existing news.json');
    return;
  }

  const seenUrls = new Set();
  const seenTitles = new Set();
  const unique = [];

  for (const item of merged) {
    const normTitle = item.title.toLowerCase();
    if (seenUrls.has(item.url) || seenTitles.has(normTitle)) continue;
    seenUrls.add(item.url);
    seenTitles.add(normTitle);
    unique.push(item);
  }

  unique.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const capped = unique.slice(0, 60);

  const payload = {
    updatedAt: new Date().toISOString(),
    articles: capped,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[fetch-news] Saved ${capped.length} articles to ${OUTPUT_PATH}`);
}

await main();
