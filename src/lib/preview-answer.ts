import type { APIContext } from 'astro';
import { ApiError } from './api';
import { createI18n, type I18n, parseLocale } from './i18n';
import { drawPreview, type Preview } from './preview';

/** The pictures already drawn, by what they say; the one asked for the longest ago leaves first. */
const drawn = new Map<string, Promise<Buffer>>();
const MAX = 150;

/** A picture takes longer than a page: it counts as this many more requests of its address. */
const PICTURE = 5;
const MAX_WAITING = 50;
let waiting = 0;
let last: Promise<unknown> = Promise.resolve();
class Busy extends Error {}

/** One at a time: whoever asks for all the pictures does not hold up the pages of the others. */
function inTurn(draw: () => Promise<Buffer>): Promise<Buffer> {
  if (waiting >= MAX_WAITING) return Promise.reject(new Busy('too many pictures are waiting'));
  waiting++;
  const mine = last.then(draw).finally(() => waiting--);
  last = mine.catch(() => undefined);
  return mine;
}

function picture(preview: Preview, spend: (more: number) => void): Promise<Buffer> {
  const key = JSON.stringify(preview);
  const known = drawn.get(key);
  drawn.delete(key);
  if (!known) spend(PICTURE);
  const asked = known ?? inTurn(() => drawPreview(preview));
  drawn.set(key, asked);
  asked.catch(() => drawn.delete(key));
  if (drawn.size > MAX) drawn.delete(drawn.keys().next().value!);
  return asked;
}

/** The picture of a page in the language of its address, or why there is none. */
export async function previewAnswer(
  { params, locals }: Pick<APIContext, 'params' | 'locals'>,
  of: (i18n: I18n) => Promise<Omit<Preview, 'language'> | undefined>,
): Promise<Response> {
  const locale = parseLocale(params.locale);
  const refusal = (status: number) =>
    new Response(status === 404 ? 'Not found' : 'Unavailable', {
      status,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  if (!locale) return refusal(404);
  try {
    const preview = await of(createI18n(locale));
    if (!preview) return refusal(404);
    return new Response(new Uint8Array(await picture({ ...preview, language: locale }, locals.spend)), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600' },
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return refusal(404);
    if (e instanceof Busy)
      return new Response('Too many pictures are asked for. Please try again in a moment.', {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '5' },
      });
    console.error('preview:', e instanceof Error ? e.message : e);
    return refusal(502);
  }
}
