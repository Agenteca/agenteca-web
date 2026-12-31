import { defineMiddleware } from 'astro:middleware';
import { api, ApiError, cachedProviders, cacheSeconds, whenCatalogChanges } from './lib/api';
import { companyAnswer } from './lib/company';
import { createI18n, parseLocale, pickLocale } from './lib/i18n';
import { pageKey, Pages } from './lib/pages';
import { clearSession, sameOrigin, SESSION_COOKIE } from './lib/session';
import { perMinute, Throttle } from './lib/throttle';

const pages = new Pages(cacheSeconds() * 1000);
whenCatalogChanges(() => pages.clear());
const throttle = new Throttle(perMinute(process.env.AGENTECA_RATE_PER_MINUTE));
/** Address of the visitor, as the reverse proxy saw it: the last one, the others can be forged. */
const visitorAddress = (request: Request): string | undefined =>
  process.env.AGENTECA_TRUST_PROXY === '1'
    ? request.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || undefined
    : undefined;

/**
 * Chooses the language of each visit and remembers an explicit choice (`?lang=`) in a cookie,
 * then finds who is signed in from the session cookie. The pages of the others are kept a short time.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const address = visitorAddress(context.request);
  const wait = address ? throttle.wait(address) : 0;
  if (wait > 0)
    return new Response('Too many requests from this address. Please try again in a moment.', {
      status: 429,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': String(wait) },
    });
  context.locals.spend = (more) => {
    if (address) throttle.spend(address, more);
  };
  if (!['GET', 'HEAD'].includes(context.request.method) && !sameOrigin(context.request))
    return new Response('Cross-site form submissions are refused.', {
      status: 403,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  // Services of Astro that this site does not use.
  if (/^\/_(image|actions|server-islands)(\/|$)/.test(context.url.pathname))
    return new Response('Not found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  const query = context.url.searchParams.get('lang');
  const locale = pickLocale({
    query,
    cookie: context.cookies.get('lang')?.value,
    header: context.request.headers.get('accept-language'),
  });
  if (parseLocale(query)) {
    context.cookies.set('lang', locale, {
      path: '/',
      maxAge: 365 * 24 * 3600,
      sameSite: 'lax',
      httpOnly: true,
    });
  }
  context.locals.i18n = createI18n(locale);
  const theme = context.cookies.get('theme')?.value;
  context.locals.theme = theme === 'dark' || theme === 'light' ? theme : undefined;

  context.locals.user = undefined;
  context.locals.token = undefined;
  const token = context.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      context.locals.user = await api.me(token);
      context.locals.token = token;
    } catch (e) {
      // An expired session is forgotten; an outage of the catalog is not a reason to sign out.
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) clearSession(context.cookies);
    }
  }

  context.locals.company = (await cachedProviders())?.company ?? undefined;
  let write = next;
  if (context.locals.company) {
    const { pathname, search } = context.url;
    const answer = companyAnswer(pathname, context.request.method, context.locals.user !== undefined);
    if (answer === 'home') return context.redirect('/spaces', 303);
    if (answer === 'sign-in')
      return context.redirect(`/auth/company?${new URLSearchParams({ next: pathname + search })}`, 303);
    if (answer === 'door' && pathname !== '/')
      return context.redirect(`/?${new URLSearchParams({ next: pathname, ended: '' })}`, 303);
    if (answer === 'door') write = () => next(`/company${search}`);
    if (answer === 'missing') write = () => next('/404');
  }

  const response = await pages.get(token ? undefined : pageKey(context), write);
  response.headers.set('content-language', locale);
  response.headers.append('vary', 'Accept-Language, Cookie');
  if (context.locals.user) response.headers.set('cache-control', 'private, no-store');
  return response;
});
