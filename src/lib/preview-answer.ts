import { ApiError } from './api';
import { createI18n, type I18n, parseLocale } from './i18n';
import { drawPreview, type Preview } from './preview';

/** The pictures already drawn, by what they say; the one asked for the longest ago leaves first. */
const drawn = new Map<string, Promise<Buffer>>();
const MAX = 150;

function picture(preview: Preview): Promise<Buffer> {
  const key = JSON.stringify(preview);
  const known = drawn.get(key);
  drawn.delete(key);
  const asked = known ?? drawPreview(preview);
  drawn.set(key, asked);
  asked.catch(() => drawn.delete(key));
  if (drawn.size > MAX) drawn.delete(drawn.keys().next().value!);
  return asked;
}

/** The picture of a page in the language of its address, or why there is none. */
export async function previewAnswer(
  language: string | undefined,
  of: (i18n: I18n) => Promise<Omit<Preview, 'language'> | undefined>,
): Promise<Response> {
  const locale = parseLocale(language);
  const refusal = (status: number) =>
    new Response(status === 404 ? 'Not found' : 'Unavailable', {
      status,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  if (!locale) return refusal(404);
  try {
    const preview = await of(createI18n(locale));
    if (!preview) return refusal(404);
    return new Response(new Uint8Array(await picture({ ...preview, language: locale })), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600' },
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return refusal(404);
    console.error('preview:', e instanceof Error ? e.message : e);
    return refusal(502);
  }
}
