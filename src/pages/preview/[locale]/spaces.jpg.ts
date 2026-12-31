import type { APIRoute } from 'astro';
import { COLLECTION_ICON_PATHS } from '../../../lib/collection-icons';
import { previewAnswer } from '../../../lib/preview-answer';

/** The picture of the page that says what a private space is. */
export const GET: APIRoute = (context) =>
  previewAnswer(context, ({ t }) =>
    Promise.resolve({
      kind: t('Private spaces for companies'),
      // The words at the top of the page, then its description: short enough to be read whole.
      title: t('The skills of your company, for your teams'),
      text: t(
        'A space shows a company the extensions of its own git repositories. Only the people invited to it see them.',
      ),
      note: 'GitHub, GitLab, Bitbucket',
      icon: { hue: 248, path: COLLECTION_ICON_PATHS.building },
    }),
  );
