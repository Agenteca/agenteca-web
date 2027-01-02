import type { APIRoute } from 'astro';
import { TOOLS } from '../../../lib/api';
import { previewAnswer } from '../../../lib/preview-answer';

/** The picture of the other pages: what Agenteca is. */
export const GET: APIRoute = (context) =>
  previewAnswer(context, ({ t, plural }) =>
    Promise.resolve({
      kind: 'Agenteca',
      // The words of the home page.
      title: t('Give your AI {0}new skills{1}', ['', '']),
      text: t(
        'Ready-made skills for Claude, Gemini and other AI assistants: rewrite a resume, plan a trip, answer a letter. Agenteca is free, checks their security, and adds nothing without your agreement.',
      ),
      note: plural(TOOLS.length, 'Works with {0} tool|Works with {0} tools'),
    }),
  );
