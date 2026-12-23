import { describe, expect, it } from 'vitest';
import { TOOLS } from '../src/lib/api.js';
import { createI18n, LOCALES } from '../src/lib/i18n.js';
import { skillExamples } from '../src/lib/skill-examples.js';
import {
  addStep,
  checksOf,
  conversationOf,
  draftOf,
  fenced,
  githubPlace,
  homeSkillPath,
  nextNumber,
  shareLinks,
  skillPath,
  stepsOf,
  type GuideTexts,
} from '../src/lib/skill-guide.js';

const headings = { steps: 'What to do', example: 'Example' };
const texts: GuideTexts = {
  headings,
  uses: 'Uses “{0}”',
  matching: 'Matches: “{0}”',
  following: 'Your steps:',
  filled: 'filled',
  pasted: 'pasted',
  latin: 'latin',
};
const fields = {
  title: 'Meeting notes',
  description: 'When it is given a transcript.',
  instructions: '1. Read it.\n2. List the decisions.',
  example: '',
  license: 'MIT',
};

describe('page to create a skill', () => {
  it.each(LOCALES)('offers examples that are complete skills, in %s', (locale) => {
    for (const e of skillExamples(createI18n(locale))) {
      const draft = draftOf({ ...e, example: '', license: 'MIT' }, headings);
      expect(draft.problems, e.id).toEqual([]);
      expect(draft.name, e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(checksOf({ ...e, example: '', license: 'MIT' }, draft)).toMatchObject({ steps: true });
    }
  });

  it('says in the description what the skill is, then when to use it', () => {
    expect(draftOf(fields, headings).text).toContain(
      'description: "Meeting notes. When it is given a transcript."',
    );
    expect(draftOf({ ...fields, description: 'Short' }, headings).problems).toEqual(['description']);
  });

  it('takes the name of the folder for a title without Latin letters', () => {
    expect(draftOf({ ...fields, title: '会议纪要' }, headings).problems).toEqual(['title']);
    const draft = draftOf({ ...fields, title: '会议纪要', name: 'Meeting notes' }, headings);
    expect(draft.problems).toEqual([]);
    expect(draft.name).toBe('meeting-notes');
    expect(draft.text).toContain('# 会议纪要');
  });

  it('previews the example as given, then the steps or the result of the visitor', () => {
    const example = { id: 'x', ...fields, ask: 'Notes, please', answer: [{ lines: ['Decided'] }] };
    expect(conversationOf(fields, example, texts)).toEqual({
      ask: 'Notes, please',
      uses: 'Uses “Meeting notes”',
      answer: [{ lines: ['Decided'] }],
    });
    const mine = { ...fields, instructions: '- One\n2) Two\n\nThree' };
    expect(conversationOf(mine, example, texts).answer).toEqual([
      { title: 'Your steps:', lines: ['One', 'Two', 'Three'] },
    ]);
    expect(conversationOf({ ...mine, example: 'Good\nresult' }, undefined, texts)).toMatchObject({
      ask: 'Matches: “When it is given a transcript.”',
      answer: [{ lines: ['Good', 'result'] }],
    });
    const other = { ...fields, description: 'When it is given invoices.' };
    expect(conversationOf(other, example, texts).ask).toBe('Matches: “When it is given invoices.”');
    expect(stepsOf('10. Ten\n* star')).toEqual(['Ten', 'star']);
  });

  it('names the folder each assistant reads', () => {
    expect(skillPath('claude', 'x')).toBe('.claude/skills/x/SKILL.md');
    expect(skillPath('codex', 'x')).toBe('.agents/skills/x/SKILL.md');
    expect(homeSkillPath('junie', 'x')).toBe('~/.junie/skills/x/SKILL.md');
    for (const tool of TOOLS)
      expect(homeSkillPath(tool, 'x')).toMatch(/^~\/\.[a-z-]+\/skills\/x\/SKILL\.md$/);
  });

  it('puts the file in a fence that its own code cannot close', () => {
    expect(fenced('a\n````\nb\n````\n')).toBe('`````markdown\na\n````\nb\n````\n`````');
    expect(fenced('a\n')).toBe('```markdown\na\n```');
  });

  it('adds a step with its number, and gives the next one after a numbered line', () => {
    expect(addStep('', 'Ask me.')).toBe('1. Ask me.');
    expect(addStep('1. Read.\n9) Sort.\n', 'Ask me.')).toBe('1. Read.\n9) Sort.\n10. Ask me.');
    expect(addStep('Read it.', 'Ask me.')).toBe('Read it.\n- Ask me.');
    expect(nextNumber('1. Read.\n2. Sort')).toBe('\n3. ');
    expect(nextNumber('  4) Sort')).toBe('\n  5) ');
    for (const none of ['', 'Read', '3. ', '1. Read\nthen']) expect(nextNumber(none), none).toBeUndefined();
  });

  it('accepts a GitHub name, or the address of a profile', () => {
    expect(githubPlace(' @octo-cat ')).toEqual({ owner: 'octo-cat' });
    expect(githubPlace('github.com/octo/')).toEqual({ owner: 'octo' });
    for (const address of [
      'https://github.com/octo/my.repo',
      'octo/my.repo.git',
      'github.com/octo/my.repo/tree/main?x#y',
    ])
      expect(githubPlace(address), address).toEqual({ owner: 'octo', repo: 'my.repo' });
    expect(githubPlace('octo/..')).toEqual({ owner: 'octo' });
    for (const bad of ['', 'a b', '-x', 'x-', 'a@b.c', '../x', 'x'.repeat(40)])
      expect(githubPlace(bad), bad).toBeUndefined();
  });

  it('fills the pages of GitHub, and leaves out a text too long for its sign-in page', () => {
    const draft = draftOf(fields, headings);
    expect(shareLinks(draft, fields, undefined)).toEqual({
      repository:
        'https://github.com/new?name=meeting-notes&description=When+it+is+given+a+transcript.&visibility=public',
      filled: false,
    });
    const links = shareLinks(draft, fields, { owner: 'octo' });
    expect(new URL(links.file!).searchParams.get('value')).toBe(draft.text);
    expect(links.file).toMatch(/^https:\/\/github\.com\/octo\/meeting-notes\/new\/main\?filename=SKILL\.md&/);
    expect(links.publish).toBe('/publish?url=https%3A%2F%2Fgithub.com%2Focto%2Fmeeting-notes');
    const long = draftOf({ ...fields, instructions: 'Étape. '.repeat(900) }, headings);
    expect(shareLinks(long, fields, { owner: 'octo' })).toMatchObject({
      filled: false,
      file: 'https://github.com/octo/meeting-notes/new/main?filename=SKILL.md',
    });
    // The repository was given another name: its address tells which.
    expect(shareLinks(draft, fields, { owner: 'octo', repo: 'other' }).publish).toBe(
      '/publish?url=https%3A%2F%2Fgithub.com%2Focto%2Fother',
    );
  });
});
