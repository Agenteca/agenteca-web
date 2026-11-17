import { defineMiddleware } from 'astro:middleware';
import { api, ApiError } from './lib/api';
import { createI18n, parseLocale, pickLocale } from './lib/i18n';
import { clearSession, sameOrigin, SESSION_COOKIE } from './lib/session';

/**
 * Chooses the language of each visit and remembers an explicit choice (`?lang=`) in a cookie,
 * then finds who is signed in from the session cookie.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  if (!['GET', 'HEAD'].includes(context.request.method) && !sameOrigin(context.request))
    return new Response('Cross-site form submissions are refused.', {
      status: 403,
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

  const response = await next();
  response.headers.set('content-language', locale);
  response.headers.append('vary', 'Accept-Language, Cookie');
  if (context.locals.user) response.headers.set('cache-control', 'private, no-store');
  return response;
});
