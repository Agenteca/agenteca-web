import type { AstroCookies } from 'astro';

/** Cookie holding the API session token of the visitor (12 hours, like the session on the server). */
export const SESSION_COOKIE = 'agenteca_session';
const STATE_COOKIE = 'agenteca_oauth';

/**
 * Public address of the site: the GitHub callback address and the check of form origins are
 * built from it. Set `AGENTECA_SITE_URL` in production (behind a TLS proxy the request alone does
 * not tell); without it, the Host header of the request is used, which suits local use.
 */
export function siteUrl(request: Request, env: Record<string, string | undefined> = process.env): string {
  if (env.AGENTECA_SITE_URL) return env.AGENTECA_SITE_URL.replace(/\/+$/, '');
  const url = new URL(request.url);
  return `${url.protocol}//${request.headers.get('host') ?? url.host}`;
}

/**
 * Public address of the API, for the links a visitor copies (the README badge). In production the
 * API is served on the site's own address; AGENTECA_PUBLIC_API_URL is for a separate API (preview).
 */
export function publicApiUrl(
  request: Request,
  env: Record<string, string | undefined> = process.env,
): string {
  return (env.AGENTECA_PUBLIC_API_URL ?? siteUrl(request, env)).replace(/\/+$/, '');
}

const secure = (request: Request) => siteUrl(request).startsWith('https:');

/**
 * A form sent to this site must come from a page of this site (protection against cross-site
 * requests). Browsers always send the Origin header with a POST.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin !== null && origin.toLowerCase() === siteUrl(request).toLowerCase();
}

export function setSession(cookies: AstroCookies, token: string, request: Request): void {
  cookies.set(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(request),
    maxAge: 12 * 60 * 60,
  });
}

export function clearSession(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** A path of this site to go back to after signing in; anything else falls back to the home page. */
export function safeNext(value: string | null | undefined): string {
  return value && /^\/(?![/\\])[^\s]*$/.test(value) ? value : '/';
}

/** Remembers the OAuth state and where to go back, for ten minutes. */
export function setOAuthState(cookies: AstroCookies, state: string, next: string, request: Request): void {
  cookies.set(STATE_COOKIE, JSON.stringify({ state, next: safeNext(next) }), {
    path: '/auth',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(request),
    maxAge: 600,
  });
}

/** Reads and forgets the OAuth state. */
export function takeOAuthState(cookies: AstroCookies): { state: string; next: string } | undefined {
  const raw = cookies.get(STATE_COOKIE)?.value;
  cookies.delete(STATE_COOKIE, { path: '/auth' });
  if (!raw) return undefined;
  try {
    const v = JSON.parse(raw) as { state?: unknown; next?: unknown };
    return typeof v.state === 'string'
      ? { state: v.state, next: safeNext(String(v.next ?? '/')) }
      : undefined;
  } catch {
    return undefined;
  }
}

const COMPANY_STATE_COOKIE = 'agenteca_company';
/** What is remembered while the directory of the company says who the person is. */
export interface CompanyState {
  state: string;
  /** Written by the directory in the identity it gives: it cannot be the one of another sign-in. */
  nonce: string;
  verifier: string;
  next: string;
}
export function setCompanyState(cookies: AstroCookies, value: CompanyState, request: Request): void {
  cookies.set(COMPANY_STATE_COOKIE, JSON.stringify(value), {
    path: '/auth/company',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(request),
    maxAge: 600,
  });
}
/** Reads and forgets it. */
export function takeCompanyState(cookies: AstroCookies): CompanyState | undefined {
  const raw = cookies.get(COMPANY_STATE_COOKIE)?.value;
  if (!raw) return undefined;
  cookies.delete(COMPANY_STATE_COOKIE, { path: '/auth/company' });
  try {
    const { state, nonce, verifier, next } = JSON.parse(raw) as Partial<CompanyState>;
    if (![state, nonce, verifier].every((v) => typeof v === 'string' && v !== '')) return undefined;
    return { state: state!, nonce: nonce!, verifier: verifier!, next: safeNext(next) };
  } catch {
    return undefined;
  }
}

const WORK_STATE_COOKIE = 'agenteca_work';
/** What is remembered while Google or Microsoft says who the person is, and which of the two was asked. */
export interface WorkState extends CompanyState {
  provider: string;
}
export function setWorkState(cookies: AstroCookies, value: WorkState, request: Request): void {
  cookies.set(WORK_STATE_COOKIE, JSON.stringify(value), {
    path: '/auth',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(request),
    maxAge: 600,
  });
}
/** Reads and forgets it. */
export function takeWorkState(cookies: AstroCookies): WorkState | undefined {
  const raw = cookies.get(WORK_STATE_COOKIE)?.value;
  if (!raw) return undefined;
  cookies.delete(WORK_STATE_COOKIE, { path: '/auth' });
  try {
    const { provider, state, nonce, verifier, next } = JSON.parse(raw) as Partial<WorkState>;
    if (![provider, state, nonce, verifier].every((v) => typeof v === 'string' && v !== '')) return undefined;
    return {
      ...{ provider: provider!, state: state!, nonce: nonce!, verifier: verifier! },
      next: safeNext(next),
    };
  } catch {
    return undefined;
  }
}

const SPACE_STATE_COOKIE = 'agenteca_space_github';
/** What is remembered while GitHub says who links repositories to a space. */
export interface SpaceGitHubState {
  state: string;
  /** Secret half of the proof that the code comes back to the browser that asked for it (PKCE). */
  verifier: string;
  slug: string;
  /** The linked repositories to take over, if that is what it is for. */
  source?: number;
}
export function setSpaceGitHubState(cookies: AstroCookies, value: SpaceGitHubState, request: Request): void {
  cookies.set(SPACE_STATE_COOKIE, JSON.stringify(value), {
    path: '/spaces',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(request),
    maxAge: 600,
  });
}
/** Reads and forgets it. */
export function takeSpaceGitHubState(cookies: AstroCookies): SpaceGitHubState | undefined {
  const raw = cookies.get(SPACE_STATE_COOKIE)?.value;
  if (!raw) return undefined;
  cookies.delete(SPACE_STATE_COOKIE, { path: '/spaces' });
  try {
    const { state, verifier, slug, source } = JSON.parse(raw) as Partial<SpaceGitHubState>;
    if (typeof state !== 'string' || typeof verifier !== 'string' || !isSlug(slug)) return undefined;
    return { state, verifier, slug, ...(Number.isSafeInteger(source) ? { source: source! } : {}) };
  } catch {
    return undefined;
  }
}
/** The address of a space, as the server makes them. */
export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,62}$/.test(value);

/** Address that starts a sign-in with GitHub and comes back to `next`. */
export const signInHref = (next: string): string => `/auth/github?${new URLSearchParams({ next })}`;
/** The same with the account that a company gives its people. */
export const workHref = (provider: string, next: string): string =>
  `/auth/${provider}?${new URLSearchParams({ next })}`;
/** Where the visitor chooses how to sign in; straight to GitHub on a site that has nothing else. */
export const choiceHref = (next: string): string => `/auth/sign-in?${new URLSearchParams({ next })}`;
