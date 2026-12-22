import type { Tool } from './api.js';
import { buildSkill, type SkillDraft, type SkillFields, type SkillHeadings } from './skill-template.js';

/**
 * What the page "Create a skill" makes of its fields. Pure functions, used by the server for the
 * first display (and without JavaScript) and by the page while the visitor writes.
 */

/** A part of an answer shown in the preview: an optional title and its lines. */
export interface AnswerPart {
  title?: string;
  lines: string[];
}
export interface SkillExample {
  id: string;
  title: string;
  /** When the assistant should use it. */
  description: string;
  instructions: string;
  ask: string;
  answer: AnswerPart[];
  /** Name of the folder, where the title gives none. */
  name?: string;
}

/** The labels the page needs again while it is being filled. */
export interface GuideTexts {
  headings: SkillHeadings;
  uses: string;
  matching: string;
  following: string;
  message: string;
  /** What to do on GitHub with the file: its text is in the address, or has to be pasted. */
  filled: string;
  pasted: string;
  /** The title has no Latin letter, and the folder needs a name. */
  latin: string;
}

const fill = (text: string, value: string) => text.replace('{0}', () => value);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The SKILL.md of the fields: its description says what the skill is, then when to use it. */
export function draftOf(fields: SkillFields, headings: SkillHeadings): SkillDraft {
  const title = oneLine(fields.title);
  const when = oneLine(fields.description);
  const whole = when.length >= 10 && title && !when.toLowerCase().startsWith(title.toLowerCase());
  return buildSkill({ ...fields, description: whole ? `${title}. ${when}` : when }, headings);
}

/** Lines of the instructions, without their numbers or dashes. */
export function stepsOf(instructions: string): string[] {
  return instructions
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+\s*[.)、．]|[-*•])\s*/, '').trim())
    .filter(Boolean);
}

export type Check = 'title' | 'description' | 'steps' | 'example';

/** What is good in the skill already; the last two help without being required. */
export function checksOf(fields: SkillFields, draft: SkillDraft): Record<Check, boolean> {
  const numbered = fields.instructions.match(/^\s*(?:\d+\s*[.)、．]|[-*•])\s*\S/gm) ?? [];
  return {
    title: !draft.problems.includes('title'),
    description: !draft.problems.includes('description'),
    steps: !draft.problems.includes('instructions') && numbered.length >= 2,
    example: fields.example.trim().length >= 10,
  };
}

/** The conversation of the preview: an illustration, never the real answer of an assistant. */
export function conversationOf(
  fields: SkillFields,
  example: SkillExample | undefined,
  texts: GuideTexts,
): { ask: string; uses: string; answer: AnswerPart[] } {
  const lines = (s: string, max: number) =>
    s
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, max);
  const own = lines(fields.example, 8);
  const steps = stepsOf(fields.instructions).slice(0, 5);
  let answer: AnswerPart[] = [];
  if (own.length > 0) answer = [{ lines: own }];
  else if (example && fields.instructions.trim() === example.instructions) answer = example.answer;
  else if (steps.length > 0) answer = [{ title: texts.following, lines: steps }];
  const when = oneLine(fields.description).slice(0, 160);
  return {
    ask:
      example && fields.description.trim() === example.description
        ? example.ask
        : when
          ? fill(texts.matching, when)
          : '…',
    uses: fill(texts.uses, oneLine(fields.title).slice(0, 80) || '…'),
    answer,
  };
}

/** Folder of a project where each assistant reads its skills; the others read `.agents/skills`. */
const FOLDERS: Partial<Record<Tool, string>> = {
  claude: '.claude/skills',
  codebuddy: '.codebuddy/skills',
  qoder: '.qoder/skills',
  trae: '.trae/skills',
};
/** In the home folder, two of them read only their own. */
const HOME_FOLDERS: Partial<Record<Tool, string>> = { junie: '.junie/skills', zcode: '.zcode/skills' };

export const skillPath = (tool: Tool, name: string): string =>
  `${FOLDERS[tool] ?? '.agents/skills'}/${name}/SKILL.md`;
export const homeSkillPath = (tool: Tool, name: string): string =>
  `~/${HOME_FOLDERS[tool] ?? FOLDERS[tool] ?? '.agents/skills'}/${name}/SKILL.md`;

/** The message to paste in the assistant, which puts the file in the right place itself. */
export function tryMessage(text: string, path: string, message: string): string {
  // A fence longer than any in the skill, so that its own examples of code do not close it.
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(longest + 1);
  return `${fill(message, path)}\n\n${fence}markdown\n${text.trimEnd()}\n${fence}\n`;
}

/** A GitHub account name, or undefined for anything else. */
export function githubName(value: string | null | undefined): string | undefined {
  const name = (value ?? '')
    .trim()
    .replace(/^(?:https?:\/\/)?github\.com\//i, '')
    .replace(/^@/, '')
    .replace(/\/.*$/, '');
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name) ? name : undefined;
}

/**
 * A visitor who is not signed in to GitHub goes through its sign-in page, which carries the whole
 * address, encoded once more, and forgets it or fails above about 7,000 characters (measured on
 * 22 December 2026). A longer text is pasted by hand.
 */
const SIGN_IN_MAX = 6500;

export interface ShareLinks {
  repository: string;
  file?: string;
  release?: string;
  publish?: string;
  /** The text of the skill is in the address of the file. */
  filled: boolean;
}

/** The pages of GitHub already filled in, then the publication on Agenteca. */
export function shareLinks(
  draft: SkillDraft,
  fields: Pick<SkillFields, 'description'>,
  owner: string | undefined,
  release: string,
): ShareLinks {
  const query = (values: Record<string, string>) => new URLSearchParams(values).toString();
  const repository = `https://github.com/new?${query({
    name: draft.name,
    description: oneLine(fields.description).slice(0, 200),
    visibility: 'public',
  })}`;
  if (!owner) return { repository, filled: false };
  const home = `https://github.com/${owner}/${draft.name}`;
  const whole = `${home}/new/main?${query({ filename: 'SKILL.md', value: draft.text })}`;
  const filled = encodeURIComponent(whole).length <= SIGN_IN_MAX;
  return {
    repository,
    file: filled ? whole : `${home}/new/main?${query({ filename: 'SKILL.md' })}`,
    release: `${home}/releases/new?${query({ tag: 'v1.0.0', target: 'main', title: release })}`,
    publish: `/publish?${query({ url: home })}`,
    filled,
  };
}
