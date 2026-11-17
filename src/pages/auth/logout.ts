import type { APIRoute } from 'astro';
import { api } from '../../lib/api';
import { clearSession } from '../../lib/session';

/** Signs out: closes the session on the server, then forgets the cookie. */
export const POST: APIRoute = async ({ locals, cookies, redirect }) => {
  if (locals.token) await api.signOut(locals.token).catch(() => undefined);
  clearSession(cookies);
  return redirect('/', 303);
};
