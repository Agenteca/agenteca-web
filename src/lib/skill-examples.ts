import type { I18n } from './i18n.js';
import type { SkillExample } from './skill-guide.js';
import { skillName } from './skill-template.js';

/** Skills to start from, for everyday work, in the language of the visitor. */
export function skillExamples({ t }: Pick<I18n, 't'>): Array<SkillExample & { icon: string }> {
  const numbered = (steps: string[]) => steps.map((s, i) => `${i + 1}. ${s}`).join('\n');
  const list: Array<SkillExample & { icon: string }> = [
    {
      id: 'meeting-notes',
      icon: '📝',
      title: t('Meeting notes'),
      description: t('When it is given the transcript of a meeting, or asked for the minutes.'),
      instructions: numbered([
        t('Read the whole transcript.'),
        t('List the decisions, then the tasks: who does what, and by when.'),
        t('Keep it under one page, in a neutral tone.'),
      ]),
      ask: t('Here is the transcript of this morning. Can you write the minutes?'),
      answer: [
        { title: t('Decisions'), lines: [t('Launch moved to 12 January')] },
        {
          title: t('To do'),
          lines: [t('Léa: tell the customers, by Friday'), t('Karim: review the budget, by Monday')],
        },
      ],
    },
    {
      id: 'customer-reply',
      icon: '💬',
      title: t('Reply to a customer'),
      description: t('When it is asked to answer the message of a customer.'),
      instructions: numbered([
        t('Thank the customer and sum up their request in one sentence.'),
        t('Answer each question, without promising a date that is not certain.'),
        t('Finish with the next step. Polite and simple, five sentences at most.'),
      ]),
      ask: t('Answer this customer: their parcel is three days late.'),
      answer: [
        {
          lines: [
            t(
              'Hello, thank you for your message. Your parcel is three days late, and I am sorry about that.',
            ),
            t('The carrier is looking for it. I will write to you tomorrow before noon with an answer.'),
          ],
        },
      ],
    },
    {
      id: 'contract-review',
      icon: '📄',
      title: t('Contract review'),
      description: t('When it is given a contract or a quote to check before signing.'),
      instructions: numbered([
        t('List the duration, the price, how to end it and the penalties.'),
        t('Point out what is unusual or missing, with the number of the clause.'),
        t('Do not give legal advice: say what to ask a lawyer.'),
      ]),
      ask: t('Read this contract before I sign it on Monday.'),
      answer: [
        {
          title: t('To check'),
          lines: [
            t('Clause 7: renewed by itself for two years'),
            t('Clause 12: a penalty of 15% for leaving early'),
          ],
        },
        { title: t('To ask a lawyer'), lines: [t('Is this penalty allowed?')] },
      ],
    },
    {
      id: 'weekly-report',
      icon: '📊',
      title: t('Weekly report'),
      description: t('When it is asked for the report of the week, or given raw figures.'),
      instructions: numbered([
        t('Start with the three figures that matter, compared with last week.'),
        t('Explain each change in one sentence.'),
        t('Finish with the risks and the decisions to make.'),
      ]),
      ask: t('Write the report of the week from this spreadsheet.'),
      answer: [
        {
          title: t('This week'),
          lines: [t('Sales: €48,200, up 6%'), t('New customers: 31, four fewer than last week')],
        },
        { title: t('Decision to make'), lines: [t('Extend the offer until the end of the month?')] },
      ],
    },
  ];
  // A title in Chinese or Hindi gives no name for the folder: the example brings its own.
  return list.map((e) => (skillName(e.title) ? e : { ...e, name: e.id }));
}
