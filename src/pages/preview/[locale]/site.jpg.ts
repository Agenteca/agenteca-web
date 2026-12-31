import type { APIRoute } from 'astro';
import { TOOLS } from '../../../lib/api';
import { previewAnswer } from '../../../lib/preview-answer';

/** The picture of the other pages: what Agenteca is. */
export const GET: APIRoute = (context) =>
  previewAnswer(context, ({ t, plural }) =>
    Promise.resolve({
      kind: 'Agenteca',
      // The words of the home page.
      title: t('Find the skill your {0}team is missing{1}', ['', '']),
      text: t(
        'Ready-made skills for your AI assistant: Claude, Codex, GitHub Copilot, Cursor, Gemini and others. Their security is checked, and nothing is installed without your agreement.',
      ),
      note: plural(TOOLS.length, 'Works with {0} tool|Works with {0} tools'),
    }),
  );
