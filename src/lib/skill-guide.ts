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

/** A skill in a block of code whose fence is longer than any in the skill: its own code cannot close it. */
export function fenced(text: string): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}markdown\n${text.trimEnd()}\n${fence}`;
}

/** The instructions with one more step, numbered after the last one. */
export function addStep(instructions: string, step: string): string {
  const text = instructions.trimEnd();
  if (!text) return `1. ${step}`;
  const last = /(?:^|\n)\s*(\d+)\s*[.)][^\n]*$/.exec(text)?.[1];
  return `${text}\n${last ? `${Number(last) + 1}. ` : '- '}${step}`;
}

/** What the Enter key adds at the end of a numbered line: the next number, or nothing to add. */
export function nextNumber(before: string): string | undefined {
  const line = before.slice(before.lastIndexOf('\n') + 1);
  const found = /^(\s*)(\d+)([.)] ?)\s*\S/.exec(line);
  return found ? `\n${found[1]}${Number(found[2]) + 1}${found[3]}` : undefined;
}

/** Where the skill goes on GitHub: the account, and the repository when its address was pasted. */
export interface GithubPlace {
  owner: string;
  repo?: string;
}

/** Reads the name of a GitHub account, or the address of a repository; undefined for anything else. */
export function githubPlace(value: string | null | undefined): GithubPlace | undefined {
  const [owner = '', repo = ''] = (value ?? '')
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/);
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(owner)) return undefined;
  const name = repo.replace(/\.git$/, '');
  return /^[\w.-]{1,100}$/.test(name) && !/^\.+$/.test(name) ? { owner, repo: name } : { owner };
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
  publish?: string;
  /** The text of the skill is in the address of the file. */
  filled: boolean;
}

/**
 * The pages of GitHub already filled in, then the publication on Agenteca. No version to create: the
 * catalog reads the default branch of a repository without any.
 */
export function shareLinks(
  draft: SkillDraft,
  fields: Pick<SkillFields, 'description'>,
  place: GithubPlace | undefined,
): ShareLinks {
  const query = (values: Record<string, string>) => new URLSearchParams(values).toString();
  const repository = `https://github.com/new?${query({
    name: draft.name,
    description: oneLine(fields.description).slice(0, 200),
    visibility: 'public',
  })}`;
  if (!place) return { repository, filled: false };
  const home = `https://github.com/${place.owner}/${place.repo ?? draft.name}`;
  const whole = `${home}/new/main?${query({ filename: 'SKILL.md', value: draft.text })}`;
  const filled = encodeURIComponent(whole).length <= SIGN_IN_MAX;
  return {
    repository,
    file: filled ? whole : `${home}/new/main?${query({ filename: 'SKILL.md' })}`,
    publish: `/publish?${query({ url: home })}`,
    filled,
  };
}
