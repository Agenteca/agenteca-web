import type { APIRoute } from 'astro';
import { siteUrl } from '../lib/session';

/** Search engines: everything public, not the pages of an account; where the sitemap is. */
export const GET: APIRoute = ({ request, locals }) => {
  if (locals.company)
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  const site = siteUrl(request);
  const body = [
    'User-agent: *',
    'Disallow: /auth/',
    'Disallow: /account',
    'Disallow: /join',
    'Disallow: /mine',
    'Disallow: /moderation',
    // The page that presents them stays open.
    'Disallow: /spaces/',
    '',
    `Sitemap: ${site}/sitemap.xml`,
    '',
  ].join('\n');
  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
};
