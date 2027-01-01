import type { APIRoute } from 'astro';
import { api } from '../../../../lib/api';
import { COLLECTION_ICON_PATHS } from '../../../../lib/collection-icons';
import { collectionText, hue } from '../../../../lib/format';
import { previewAnswer } from '../../../../lib/preview-answer';

/** The picture of the page of a pack. */
export const GET: APIRoute = (context) =>
  previewAnswer(context, async ({ locale, t, plural }) => {
    const slug = context.params.slug ?? '';
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) return undefined;
    const pack = await api.collection(slug);
    const { title, description } = collectionText(pack, locale);
    return {
      kind: pack.family === 'live' ? t('Ready-made pack') : t('Pack for your job'),
      title,
      text: description ?? '',
      note: plural(pack.choiceCount, '{0} extension|{0} extensions'),
      icon: { hue: hue(pack.slug), path: COLLECTION_ICON_PATHS[pack.icon] ?? COLLECTION_ICON_PATHS.sparkles },
    };
  });
