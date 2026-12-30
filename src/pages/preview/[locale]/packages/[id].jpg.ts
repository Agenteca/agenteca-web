import type { APIRoute } from 'astro';
import { api } from '../../../../lib/api';
import { authorship, displayName, hue, initials } from '../../../../lib/format';
import { previewAnswer } from '../../../../lib/preview-answer';

/** The picture of the page of an extension: read without the session, so never one that is not public. */
export const GET: APIRoute = ({ params }) =>
  previewAnswer(params.locale, async ({ locale, t, plural }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) return undefined;
    const pkg = await api.package(id, undefined, locale);
    if (pkg.status !== 'published') return undefined;
    const { author } = authorship(pkg);
    const [example] = pkg.examples ?? [];
    return {
      kind: t('Extension for your AI assistant'),
      title: displayName(pkg),
      // A request in everyday words says more than the description, which is often written for the assistant.
      text: example ? t('Ask it: “{0}”', [example]) : (pkg.description ?? '').replace(/[`*]/g, ''),
      note: [
        author && `@${author}`,
        pkg.tools.length > 0 && plural(pkg.tools.length, 'Works with {0} tool|Works with {0} tools'),
      ]
        .filter(Boolean)
        .join(' · '),
      icon: { hue: hue(pkg.name), letters: initials(pkg.name) },
    };
  });
