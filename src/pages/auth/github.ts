import type { APIRoute } from 'astro';
import { randomBytes } from 'node:crypto';
import { api } from '../../lib/api';
import { safeNext, setOAuthState, siteUrl } from '../../lib/session';

/**
 * Starts a sign-in with GitHub: remembers a random state and where to come back, then sends the
 * visitor to GitHub. No scope is asked: Agenteca reads only the public profile.
 */
export const GET: APIRoute = async ({ url, request, cookies, redirect }) => {
  const next = safeNext(url.searchParams.get('next'));
  let authorize: URL;
  try {
    const providers = await api.providers();
    if (providers.company) return redirect(`/auth/company?${new URLSearchParams({ next })}`, 302);
    if (!providers.github) return redirect('/auth/github/callback?error=disabled', 302);
    authorize = new URL(providers.github.authorizeUrl);
    authorize.searchParams.set('client_id', providers.github.clientId);
  } catch {
    return redirect('/auth/github/callback?error=unavailable', 302);
  }
  const state = randomBytes(24).toString('base64url');
  setOAuthState(cookies, state, next, request);
  authorize.searchParams.set('redirect_uri', `${siteUrl(request)}/auth/github/callback`);
  authorize.searchParams.set('state', state);
  return redirect(authorize.toString(), 302);
};
