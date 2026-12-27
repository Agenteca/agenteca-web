import type { APIRoute } from 'astro';
import { ApiError, spacesApi } from '../../lib/api';
import { isSlug, signInHref, siteUrl, takeSpaceGitHubState } from '../../lib/session';

/**
 * Where GitHub sends people back: after it has said who they are (`code`), and after they have installed the
 * app on an account (`setup_action`). What the second one says is not believed, as GitHub advises: it only
 * leads back to the page, which asks GitHub again. The addresses of the spaces never look like this one.
 */
export const GET: APIRoute = async ({ url, request, cookies, locals, redirect }) => {
  const query = url.searchParams;
  const setup = query.get('setup_action');
  const asked = query.get('state');
  if (setup && !query.has('code')) {
    if (!isSlug(asked)) return redirect('/spaces', 303);
    return redirect(`/spaces/${asked}/github${setup === 'request' ? '?done=requested' : ''}`, 303);
  }
  const saved = takeSpaceGitHubState(cookies);
  if (!saved) return redirect('/spaces', 303);
  const page = (more: Record<string, string> = {}): string => {
    const search = new URLSearchParams({
      ...(saved.source ? { source: String(saved.source) } : {}),
      ...more,
    }).toString();
    return `/spaces/${saved.slug}/github${search ? `?${search}` : ''}`;
  };
  if (!locals.token) return redirect(signInHref(page()), 303);
  if (query.get('error') === 'access_denied') return redirect(page({ problem: 'denied' }), 303);
  const code = query.get('code');
  if (!code || asked !== saved.state) return redirect(page({ problem: 'GITHUB_REFUSED' }), 303);
  try {
    await spacesApi.signInWithGitHub(locals.token, saved.slug, {
      code,
      verifier: saved.verifier,
      redirectUri: `${siteUrl(request)}/spaces/github`,
    });
    return redirect(page(), 303);
  } catch (e) {
    return redirect(page({ problem: (e instanceof ApiError && e.code) || 'HOST_ERROR' }), 303);
  }
};
