import type { I18n } from './i18n.js';
import type { CoachTexts, Situation, TryTexts } from './skill-coach.js';

/** What the page says to create a skill with one's assistant, and what it makes the visitor say. */
type T = Pick<I18n, 't'>;

export const coachTexts = ({ t }: T): CoachTexts => ({
  start: {
    new: t(
      'Help me create a skill: a sheet of instructions that you follow on your own at the right moment (a SKILL.md file, in the Agent Skills format).',
    ),
    done: t(
      'Turn what we have just done in this conversation into a skill: a sheet of instructions that you follow on your own at the right moment (a SKILL.md file, in the Agent Skills format). Keep the steps that worked and the corrections I asked for. Leave out what belongs to this case only: names, dates, figures.',
    ),
    better: t(
      'Help me improve one of my skills (a SKILL.md file, in the Agent Skills format). Ask me which one.',
    ),
  },
  betterThis: t(
    'Help me improve the skill at the end of this message (a SKILL.md file, in the Agent Skills format).',
  ),
  task: t('The task I want to hand over to you: {0}'),
  plain: t('I am not technical, so go step by step:'),
  ask: {
    new: t(
      'Ask me your questions one at a time, in plain words, each time with an example of an answer: what the task is, when to use the skill, the steps to follow, what a good result looks like, what never to do.',
    ),
    done: t(
      'Ask me only what is missing, one question at a time, in plain words: when to use the skill, for example, or what never to do.',
    ),
    better: t('Ask me what does not work, one question at a time, in plain words.'),
  },
  agree: t('Sum up what you understood, and wait for my agreement.'),
  save: {
    folder: t('Write the file {0}, with its own folder name: small letters and dashes.'),
    account: t(
      'Create the skill with your tool made for that (skill-creator), and tell me how to add it to my skills.',
    ),
    text: t('Write the whole file as text that I can copy.'),
    there: t('Change its file where it is.'),
  },
  tryIt: t('Try it with me on a real case, and correct it until I am happy with the result.'),
  show: t('At the end, show me the whole text of the file in one block, so that I can copy it.'),
  format: t(
    'The file starts with two lines between dashes (---): “name” (small letters and dashes) and “description” (what the skill does, then when to use it). Then come a title with #, the numbered steps under “## {0}” and an example under “## {1}”.',
  ),
  safe: t('Never put a password or personal data in it.'),
});

export const tryTexts = ({ t }: T): TryTexts => ({
  folder: t('Create the file {0} with exactly the content below, without changing anything.'),
  account: t(
    'Create a skill with exactly the content below, without changing anything, and tell me how to add it to my skills.',
  ),
  other: t('Follow the instructions below each time my request matches their description.'),
});

export const situations = ({ t }: T): Array<{ id: Situation; title: string; detail: string }> => [
  { id: 'new', title: t('I have an idea'), detail: t('You start from nothing, together.') },
  { id: 'done', title: t('We have just done it'), detail: t('To paste in the same conversation.') },
  { id: 'better', title: t('I have a skill'), detail: t('To correct it or make it better.') },
];

export const taskIdeas = ({ t }: T): string[] => [
  t('Sum up my meetings'),
  t('Answer my customers'),
  t('Proofread my texts'),
  t('Sort my invoices'),
  t('Prepare my appointments'),
];

/** An example of what follows the message: the visitor, then the assistant, in turn. */
export const sampleTalk = ({ t }: T): string[] => [
  t('Help me create a skill…'),
  t('Gladly! Which task do you want to hand over to me? For example: summing up your meetings.'),
  t('Yes, my meetings.'),
  t('What does a good summary look like for you? For example: one page, decisions first.'),
  t('That is it. And never make up a figure.'),
  t('Noted. The skill is ready. Shall we try it on your last meeting?'),
];

/** What to say when the skill is not right yet. */
export const corrections = ({ t }: T): Array<{ when: string; say: string }> => [
  {
    when: t('It does not use the skill'),
    say: t(
      'You did not use my skill. Say more clearly in its description when to use it, with the words I have just used.',
    ),
  },
  {
    when: t('The result is not right'),
    say: t(
      'This is not what I wanted. Ask me why, then add a rule to the skill so that it does not happen again.',
    ),
  },
  {
    when: t('It makes things up'),
    say: t('Never make anything up. Add this rule to the skill: when something is missing, ask me.'),
  },
  {
    when: t('It is just right'),
    say: t('Perfect. Keep this result as an example in the skill, without the names and the figures.'),
  },
];

export const sayings = ({ t }: T): Array<{ title: string; vague: string; clear: string }> => [
  {
    title: t('Be precise'),
    vague: t('Write good minutes.'),
    clear: t('One page: the decisions, then who does what. The readers were not there.'),
  },
  {
    title: t('Show a model'),
    vague: t('Do it like last time.'),
    clear: t('Here are minutes I like. Follow their shape and their tone.'),
  },
  {
    title: t('Say what is forbidden'),
    vague: t('Be careful with the figures.'),
    clear: t('Never make up a figure. When one is missing, ask me.'),
  },
];
