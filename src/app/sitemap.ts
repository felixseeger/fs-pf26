import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/site-config';
import { getPortfolioItems, getPosts, getAllServiceItems, getPages, getCourses } from '@/lib/wordpress';
import { routing } from '@/i18n/routing';

const LOCALIZED_STATIC_PATHS: Record<'de' | 'en', Array<{ path: string; changeFrequency: 'weekly' | 'monthly'; priority: number }>> = {
  de: [
    { path: '/de', changeFrequency: 'weekly', priority: 1 },
    { path: '/de/ueber-mich', changeFrequency: 'monthly', priority: 0.9 },
    { path: '/de/kontakt', changeFrequency: 'monthly', priority: 0.9 },
    { path: '/de/portfolio', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/de/dienstleistungen', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/de/blog', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/de/courses', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/de/resume', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/de/shop', changeFrequency: 'weekly', priority: 0.8 },
  ],
  en: [
    { path: '/en', changeFrequency: 'weekly', priority: 1 },
    { path: '/en/about', changeFrequency: 'monthly', priority: 0.9 },
    { path: '/en/contact', changeFrequency: 'monthly', priority: 0.9 },
    { path: '/en/portfolio', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/en/services', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/en/blog', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/en/courses', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/en/resume', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/en/shop', changeFrequency: 'weekly', priority: 0.8 },
  ],
};

const EXCLUDED_PAGE_SLUGS = new Set(['about', 'ueber-mich', 'contact', 'kontakt', 'home', 'homepage', 'not-found']);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = routing.locales.flatMap((locale) =>
    LOCALIZED_STATIC_PATHS[locale].map((entry) => ({
      url: `${base}${entry.path}`,
      lastModified: now,
      changeFrequency: entry.changeFrequency,
      priority: entry.priority,
    }))
  );

  // WordPress REST API enforces per_page <= 100. Fetch all content types concurrently.
  const [portfolioItems, posts, services, courses, pages] = await Promise.all([
    getPortfolioItems(100, 1).catch(() => []),
    getPosts(100, 1).catch(() => []),
    getAllServiceItems().catch(() => []),
    getCourses(100, 1).catch(() => []),
    getPages(100, 1).catch(() => []),
  ]);

  const portfolioUrls: MetadataRoute.Sitemap = routing.locales.flatMap((locale) =>
    portfolioItems.map((item) => ({
      url: `${base}/${locale}/portfolio/${item.slug}`,
      lastModified: item.modified ? new Date(item.modified) : now,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    }))
  );

  const blogUrls: MetadataRoute.Sitemap = routing.locales.flatMap((locale) =>
    posts.map((post) => ({
      url: `${base}/${locale}/blog/${post.slug}`,
      lastModified: post.modified ? new Date(post.modified) : now,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }))
  );

  const serviceUrls: MetadataRoute.Sitemap = routing.locales.flatMap((locale) => {
    const segment = locale === 'de' ? 'dienstleistungen' : 'services';
    return services.map((s) => ({
      url: `${base}/${locale}/${segment}/${s.slug}`,
      lastModified: s.modified ? new Date(s.modified) : now,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  });

  const courseUrls: MetadataRoute.Sitemap = routing.locales.flatMap((locale) =>
    courses.map((c) => ({
      url: `${base}/${locale}/courses/${c.slug}`,
      lastModified: c.modified ? new Date(c.modified) : now,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    }))
  );

  const otherPages: MetadataRoute.Sitemap = routing.locales.flatMap((locale) =>
    pages
      .filter((p) => p.slug && !EXCLUDED_PAGE_SLUGS.has(p.slug))
      .map((p) => ({
        url: `${base}/${locale}/${p.slug}`,
        lastModified: p.modified ? new Date(p.modified) : now,
        changeFrequency: 'monthly' as const,
        priority: 0.5,
      }))
  );

  return [
    ...staticRoutes,
    ...portfolioUrls,
    ...blogUrls,
    ...serviceUrls,
    ...courseUrls,
    ...otherPages,
  ];
}
