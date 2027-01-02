import type { APIRoute } from 'astro';
import { api, cachedProviders, type PackageItem, TOOLS } from '../lib/api';
import { packagePath, repositoryOwner } from '../lib/format';
import { HTML_LANG, LOCALES } from '../lib/i18n';
import { siteUrl } from '../lib/session';

/**
 * The public pages, every package and every collection, in each language, for search engines: nothing
 * else leads them to the pages in another language than English. Kept 10 minutes.
 */
let cache: { at: number; site: string; body: string } | undefined;
const TTL = 10 * 60 * 1000;
const STATIC = ['/', '/download', '/guide', '/compatibility', '/mcp', '/tech', '/requests', '/skills/claude', '/skills/gemini', '/publish', '/privacy', '/legal', '/terms'];

/** A use with one or two extensions says nothing more than their own pages. */
const MIN_BY_USE = 3;

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function allPackages(): Promise<PackageItem[]> {
  const items: PackageItem[] = [];
  for (let page = 1; page <= 50; page++) {
    const p = await api.search({ page, pageSize: 100, sort: 'name' });
    items.push(...p.items);
    if (p.items.length < 100) break;
  }
  return items;
}

export async function sitemap(site: string): Promise<string> {
  const [providers, packages, collections, uses] = await Promise.all([
    cachedProviders(),
    allPackages(),
    api.collections().catch(() => ({ items: [] })),
    api.tags().catch(() => ({ items: [] })),
  ]);
  const urls: Array<{ loc: string; lastmod?: string }> = [
    ...STATIC.map((p) => ({ loc: `${site}${p}` })),
    ...(providers?.spacesOpen ? [{ loc: `${site}/spaces` }] : []),
    ...(collections.items.length > 0 ? [{ loc: `${site}/collections` }] : []),
    ...collections.items.map((c) => ({ loc: `${site}/collections/${encodeURIComponent(c.slug)}` })),
    ...TOOLS.map((tool) => ({ loc: `${site}/?tool=${tool}` })),
    ...uses.items
      .filter((u) => u.count >= MIN_BY_USE)
      .map((u) => ({ loc: `${site}/?tag=${encodeURIComponent(u.tag)}` })),
    ...packages.map((p) => ({ loc: `${site}${packagePath(p)}`, lastmod: p.updatedAt?.slice(0, 10) })),
    ...[...new Set(packages.map((p) => repositoryOwner(p.repository)).filter((a): a is string => Boolean(a)))]
      .sort()
      .map((a) => ({ loc: `${site}/authors/${encodeURIComponent(a)}` })),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls.flatMap((u) => {
      // English is the page without `lang`, as in the canonical address of each page.
      const inLanguage = LOCALES.map((code) => ({
        code: HTML_LANG[code],
        loc: code === 'en' ? u.loc : `${u.loc}${u.loc.includes('?') ? '&' : '?'}lang=${code}`,
      }));
      const others = [...inLanguage, { code: 'x-default', loc: u.loc }]
        .map((l) => `<xhtml:link rel="alternate" hreflang="${l.code}" href="${xml(l.loc)}"/>`)
        .join('');
      const lastmod = u.lastmod ? `<lastmod>${xml(u.lastmod)}</lastmod>` : '';
      return inLanguage.map((l) => `  <url><loc>${xml(l.loc)}</loc>${lastmod}${others}</url>`);
    }),
    '</urlset>',
    '',
  ].join('\n');
}

export const GET: APIRoute = async ({ request }) => {
  const site = siteUrl(request);
  const now = Date.now();
  if (!cache || cache.site !== site || now - cache.at > TTL) {
    try {
      cache = { at: now, site, body: await sitemap(site) };
    } catch {
      if (!cache) return new Response('Sitemap unavailable', { status: 503 });
    }
  }
  return new Response(cache.body, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' },
  });
};
