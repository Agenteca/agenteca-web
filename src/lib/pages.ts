import type { APIContext } from 'astro';
import { Answers } from './answers';
import { platformOf } from './platform';
import { siteUrl } from './session';

/** Pages of one visitor, and those that lead to an account: never kept. */
const PERSONAL = /^\/(account|auth|mine|moderation)(\/|$)|^\/packages\/[^/]+\/(edit|report)\/?$/;

/** What a page can depend on besides its address, for a visitor who is not signed in. */
export function pageKey(context: APIContext): string | undefined {
  const { request, url, locals } = context;
  if (request.method !== 'GET' || locals.user || PERSONAL.test(url.pathname)) return undefined;
  return JSON.stringify([
    siteUrl(request),
    url.href,
    locals.i18n.locale,
    locals.theme,
    // The download page puts forward the computer it is read on.
    platformOf(request.headers.get('user-agent')),
  ]);
}

const TYPE = 'text/html';
/** A page that succeeded and says nothing in its headers but its type (Astro takes its own off at the end). */
const canKeep = (r: Response): boolean =>
  r.status === 200 &&
  (r.headers.get('content-type') ?? '').startsWith(TYPE) &&
  [...r.headers.keys()].every((h) => h === 'content-type' || h === 'vary' || h.startsWith('x-astro-'));

class NotKept extends Error {
  constructor(readonly response: Response) {
    super('not kept');
  }
}

/**
 * Whole pages of the visitors who are not signed in, kept a short time: a page is written once for
 * all those who open it meanwhile, in the same language and with the same colours.
 */
export class Pages {
  readonly #answers: Answers;

  constructor(freshMs: number) {
    this.#answers = new Answers({ freshMs, maxBytes: 64 * 1024 * 1024 });
  }

  async get(key: string | undefined, write: () => Promise<Response>): Promise<Response> {
    if (key === undefined) return write();
    let mine: Response | undefined;
    try {
      // The `vary` of the page on the first line, then its HTML.
      const kept = await this.#answers.get(
        key,
        async () => {
          mine = await write();
          if (canKeep(mine)) return `${mine.headers.get('vary') ?? ''}\n${await mine.text()}`;
          throw new NotKept(mine);
        },
        () => false,
      );
      const end = kept.indexOf('\n');
      const headers = new Headers({ 'content-type': `${TYPE}; charset=utf-8` });
      if (end > 0) headers.set('vary', kept.slice(0, end));
      return new Response(kept.slice(end + 1), { headers });
    } catch (e) {
      // An error, a redirect: each visitor gets their own.
      if (e instanceof NotKept) return e.response === mine ? mine : write();
      throw e;
    }
  }

  clear(): void {
    this.#answers.clear();
  }
}
