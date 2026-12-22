import { describe, expect, it } from 'vitest';
import { coachTexts, tryTexts } from '../src/lib/coach-texts.js';
import { createI18n, LOCALES } from '../src/lib/i18n.js';
import {
  type Assistant,
  ASSISTANTS,
  ASSISTANTS_SHOWN,
  coachMessage,
  giveMessage,
  isAssistant,
  openLink,
  readSkill,
  SITUATIONS,
  toolOf,
} from '../src/lib/skill-coach.js';
import { skillExamples } from '../src/lib/skill-examples.js';
import { draftOf } from '../src/lib/skill-guide.js';

const headings = { steps: 'What to do', example: 'Example' };
const texts = coachTexts(createI18n('en'));
const message = (assistant: Assistant, more: Partial<Parameters<typeof coachMessage>[0]> = {}) =>
  coachMessage({ situation: 'new', assistant, task: '', headings, ...more }, texts);

describe('message to create a skill with an assistant', () => {
  it('lists each assistant once, the best known first', () => {
    expect(new Set(ASSISTANTS).size).toBe(ASSISTANTS.length);
    expect(ASSISTANTS.slice(0, ASSISTANTS_SHOWN)).toEqual([
      'claude-app',
      'chatgpt',
      'claude',
      'codex',
      'cursor',
      'other',
    ]);
    expect(isAssistant('gemini') && !isAssistant('x') && !isAssistant(null)).toBe(true);
    expect([toolOf('codex'), toolOf('chatgpt'), toolOf('other')]).toEqual(['codex', undefined, undefined]);
  });

  it('asks for the skill where each assistant keeps it', () => {
    expect(message('claude')).toContain('3. Write the file ~/.claude/skills/my-skill/SKILL.md');
    for (const account of ['claude-app', 'chatgpt'] as const)
      expect(message(account)).toContain('3. Create the skill with your tool made for that');
    expect(message('other')).toContain('3. Write the whole file as text that I can copy.');
  });

  it('names the task on one line, only when starting from an idea', () => {
    const task = '  Sum up\nmy meetings $& {1} ';
    expect(message('codex', { task })).toContain('hand over to you: Sum up my meetings $& {1}\n');
    expect(message('codex', { task, situation: 'done' })).not.toContain('Sum up my meetings');
    expect(message('codex')).not.toContain('hand over to you');
    expect(message('codex', { task: 'x'.repeat(900) }).match(/x{50,}/)![0]).toHaveLength(300);
  });

  it('adds the skill to improve at the end, and changes the others where they are', () => {
    const skill = { name: 'notes', text: '# Notes\n' };
    const own = message('claude', { situation: 'better', skill });
    expect(own).toMatch(/^Help me improve the skill at the end/);
    expect(own).toContain('~/.claude/skills/notes/SKILL.md');
    expect(own.endsWith('```markdown\n# Notes\n```')).toBe(true);
    expect(message('claude', { situation: 'better' })).toContain('3. Change its file where it is.');
    expect(message('claude', { skill })).not.toContain('# Notes\n');
  });

  it.each(LOCALES)('is complete, and short enough for the links, in %s', (locale) => {
    const local = coachTexts(createI18n(locale));
    for (const situation of SITUATIONS)
      for (const assistant of ASSISTANTS) {
        const text = coachMessage({ situation, assistant, task: 'x'.repeat(300), headings }, local);
        expect(text, `${situation} ${assistant}`).not.toMatch(/\{\d\}|undefined/);
        expect(text).toContain(`## ${headings.steps}`);
        expect(text.length).toBeLessThan(5000);
      }
  });

  it('opens only the assistants that document a link, and within their limits', () => {
    expect(openLink('claude-app', 'a & b')).toBe('claude://claude.ai/new?q=a%20%26%20b');
    expect(openLink('claude', 'é\n')).toBe('claude-cli://open?q=%C3%A9%0A');
    expect(openLink('claude', 'x'.repeat(5001))).toBeUndefined();
    expect(openLink('claude-app', 'x'.repeat(13_001))).toBeUndefined();
    for (const a of ASSISTANTS.filter((x) => !x.startsWith('claude')))
      expect(openLink(a, 'x'), a).toBeUndefined();
  });

  it('gives a skill already written', () => {
    const give = tryTexts(createI18n('en'));
    expect(giveMessage('codex', 'notes', '# Notes\n', give)).toBe(
      'Create the file ~/.agents/skills/notes/SKILL.md with exactly the content below, without changing anything.\n\n```markdown\n# Notes\n```\n',
    );
    expect(giveMessage('chatgpt', 'notes', 'x', give)).toMatch(/^Create a skill with exactly/);
    expect(giveMessage('other', 'notes', 'x', give)).toMatch(/^Follow the instructions below/);
  });
});

describe('skill pasted from a conversation', () => {
  it.each(LOCALES)('gives back the fields of the page, in %s', (locale) => {
    for (const e of skillExamples(createI18n(locale))) {
      const fields = { ...e, example: 'Good\n\nresult', license: 'Apache-2.0' };
      const { text, name } = draftOf(fields, headings);
      expect(readSkill(text, headings), e.id).toEqual({
        title: e.title,
        description: e.description,
        instructions: e.instructions,
        example: 'Good\n\nresult',
        license: 'Apache-2.0',
        name,
      });
    }
  });

  const skill =
    '---\nname: meeting-notes\ndescription: Sums up a meeting. Use when given a transcript.\n---\n\n# Meeting notes\n\n## What to do\n\n1. Read it.\n2. Sum it up.\n\n## Example\n\nDecided: yes.';
  const read = {
    title: 'Meeting notes',
    description: 'Sums up a meeting. Use when given a transcript.',
    instructions: '1. Read it.\n2. Sum it up.',
    example: 'Decided: yes.',
    license: 'MIT',
    name: 'meeting-notes',
  };

  it('leaves out the words and the fence around it', () => {
    expect(readSkill(skill, headings)).toEqual(read);
    expect(
      readSkill(`Here it is:\n\n\`\`\`markdown\n${skill}\n\`\`\`\n\nShall we try it?`, headings),
    ).toEqual(read);
    expect(readSkill(`\uFEFF${skill.replaceAll('\n', '\r\n')}\r\n`, headings)).toEqual(read);
  });

  it('reads it without its lines of dashes, as a copy of the display gives it', () => {
    expect(readSkill(skill.replaceAll('---\n', ''), headings)).toEqual(read);
  });

  it('reads a description on several lines or between quotes', () => {
    const with_ = (value: string) =>
      readSkill(`---\nname: x\ndescription: ${value}\nmetadata:\n  a: b\n---\n# X\n1. Do it.`, headings)!
        .description;
    expect(with_('>-\n  Sums up.\n  Use it when asked.')).toBe('Sums up. Use it when asked.');
    expect(with_('"Say \\"hi\\": now"')).toBe('Say "hi": now');
    expect(with_("'It''s here'")).toBe("It's here");
  });

  it('keeps the other parts in the instructions', () => {
    const other = skill.replace('## Example', '## Rules\n\n- Never guess.\n\n## Example');
    expect(readSkill(other, headings)).toEqual({
      ...read,
      instructions: '1. Read it.\n2. Sum it up.\n\n## Rules\n\n- Never guess.',
    });
    const own = '---\nname: x\ndescription: Does x when asked.\n---\n# X\n\nIntro.\n\n## Steps\n\n1. Do it.';
    const fields = readSkill(own, headings)!;
    expect(fields.instructions).toBe('Intro.\n\n## Steps\n\n1. Do it.');
    // Nothing is lost, nor doubled, on the way back.
    expect(readSkill(draftOf(fields, headings).text, headings)!.instructions).toBe(fields.instructions);
  });

  it('takes the title from the name, and refuses what is not a skill', () => {
    expect(
      readSkill('name: my-notes\ndescription: Sums up a meeting.\n\n1. Read it.', headings),
    ).toMatchObject({
      title: 'My notes',
      name: 'my-notes',
    });
    for (const bad of ['', 'Hello', '---\n---', 'Of course! Which task do you want to hand over to me?'])
      expect(readSkill(bad, headings), bad).toBeUndefined();
  });
});
