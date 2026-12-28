import type { APIRoute } from 'astro';
import { createHash, randomBytes } from 'node:crypto';
import { api, cachedProviders } from '../../../lib/api';
import { safeNext, setWorkState } from '../../../lib/session';
import { isWorkProvider, workProviders } from '../../../lib/ways';

/**
 * Starts a sign-in with the work account of Google or Microsoft: remembers what the answer will be checked
 * with, then sends the visitor to the page where they say who they are.
 */
export const GET: APIRoute = async ({ params, url, request, cookies, redirect, rewrite }) => {
  const { provider } = params;
  if (!isWorkProvider(provider) || !workProviders(await cachedProviders()).includes(provider))
    return rewrite('/404');
  const [state, nonce, verifier] = Array.from({ length: 3 }, () => randomBytes(32).toString('base64url')) as [
    string,
    string,
    string,
  ];
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const next = safeNext(url.searchParams.get('next'));
  try {
    const { url: page } = await api.startWithWork(provider, { state, nonce, challenge });
    setWorkState(cookies, { provider, state, nonce, verifier, next }, request);
    return redirect(page, 302);
  } catch {
    return redirect(`/auth/${provider}/callback?${new URLSearchParams({ error: 'unavailable', next })}`, 302);
  }
};
