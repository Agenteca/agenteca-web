import type { APIRoute } from 'astro';
import { createHash, randomBytes } from 'node:crypto';
import { api } from '../../lib/api';
import { safeNext, setCompanyState } from '../../lib/session';

/**
 * Starts a sign-in with the directory of the company: remembers what the answer will be checked with,
 * then sends the visitor to the page where the directory asks who they are.
 */
export const GET: APIRoute = async ({ url, request, cookies, redirect, locals, rewrite }) => {
  if (!locals.company) return rewrite('/404');
  const [state, nonce, verifier] = Array.from({ length: 3 }, () => randomBytes(32).toString('base64url')) as [
    string,
    string,
    string,
  ];
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  try {
    const { url: page } = await api.startWithCompany({
      state,
      nonce,
      challenge,
      // After a refusal: the directory would go on with the same account, and refuse it again.
      ...(url.searchParams.get('another') === '1' ? { another: true } : {}),
    });
    setCompanyState(
      cookies,
      { state, nonce, verifier, next: safeNext(url.searchParams.get('next')) },
      request,
    );
    return redirect(page, 302);
  } catch {
    return redirect('/auth/company/callback?error=unavailable', 302);
  }
};
