import type { APIRoute } from 'astro';
import { createHash, randomBytes } from 'node:crypto';
import { ApiError, spacesApi } from '../../../../lib/api';
import { isSlug, setSpaceGitHubState, choiceHref, siteUrl } from '../../../../lib/session';

/**
 * Sends an administrator of a space to GitHub, which says who they are there. Nothing is linked by it: they
 * then choose, on a page of this site.
 */
export const GET: APIRoute = async ({ params, url, request, cookies, locals, redirect }) => {
  const { slug } = params;
  if (!isSlug(slug)) return redirect('/spaces', 302);
  const page = `/spaces/${slug}/github`;
  if (!locals.token) return redirect(choiceHref(page), 302);
  let authorize: URL;
  try {
    const { authorizeUrl, clientId } = await spacesApi.github(locals.token, slug);
    authorize = new URL(authorizeUrl);
    authorize.searchParams.set('client_id', clientId);
  } catch (e) {
    return redirect(e instanceof ApiError && e.status === 404 ? '/spaces' : page, 302);
  }
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const source = Number(url.searchParams.get('source'));
  setSpaceGitHubState(
    cookies,
    { state, verifier, slug, ...(Number.isSafeInteger(source) && source > 0 ? { source } : {}) },
    request,
  );
  authorize.searchParams.set('redirect_uri', `${siteUrl(request)}/spaces/github`);
  authorize.searchParams.set('state', state);
  authorize.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
  authorize.searchParams.set('code_challenge_method', 'S256');
  if (locals.user?.login) authorize.searchParams.set('login', locals.user.login);
  return redirect(authorize.toString(), 302);
};
