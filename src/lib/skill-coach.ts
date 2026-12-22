import { TOOLS, type Tool } from './api.js';
import { fenced, homeSkillPath } from './skill-guide.js';
import { SKILL_LICENSES, type SkillFields, type SkillHeadings } from './skill-template.js';

/**
 * Creating a skill by talking with one's assistant: the message to give it, and the way back from
 * what it wrote. Pure functions, used by the server and by the page.
 */

/**
 * The assistants people talk to: the tools of the catalog, two apps that keep skills in the
 * account of their user, and any other one, which can still write the text.
 */
export type Assistant = 'claude-app' | 'chatgpt' | Tool | 'other';
const FIRST: Assistant[] = ['claude-app', 'chatgpt', 'claude', 'codex', 'cursor', 'other'];
export const ASSISTANTS: Assistant[] = [...FIRST, ...TOOLS.filter((tool) => !FIRST.includes(tool))];
/** The others are one click away. */
export const ASSISTANTS_SHOWN = FIRST.length;
export const isAssistant = (value: unknown): value is Assistant => (ASSISTANTS as unknown[]).includes(value);
/** The tool whose folders hold the skill, or undefined when there is no folder. */
export const toolOf = (assistant: Assistant): Tool | undefined =>
  (TOOLS as readonly string[]).includes(assistant) ? (assistant as Tool) : undefined;

/** Where the visitor stands: an idea, a task just done with the assistant, a skill to improve. */
export type Situation = 'new' | 'done' | 'better';
export const SITUATIONS: Situation[] = ['new', 'done', 'better'];

/** The sentences of the message, in the language of the visitor. */
export interface CoachTexts {
  start: Record<Situation, string>;
  /** To improve a skill that is on the page. */
  betterThis: string;
  task: string;
  plain: string;
  ask: Record<Situation, string>;
  agree: string;
  save: { folder: string; account: string; text: string; there: string };
  tryIt: string;
  show: string;
  format: string;
  safe: string;
}

export interface CoachRequest {
  situation: Situation;
  assistant: Assistant;
  task: string;
  headings: SkillHeadings;
  /** The skill of the page, to improve. */
  skill?: { name: string; text: string };
}

const fill = (text: string, ...values: string[]) =>
  text.replace(/\{(\d)\}/g, (_, i) => values[Number(i)] ?? '');
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The message that makes the assistant ask the questions, write the skill and try it. */
export function coachMessage(request: CoachRequest, texts: CoachTexts): string {
  const { situation, assistant, headings } = request;
  const skill = situation === 'better' ? request.skill : undefined;
  const tool = toolOf(assistant);
  const task = situation === 'new' ? oneLine(request.task).slice(0, 300) : '';
  const save =
    situation === 'better' && !skill
      ? texts.save.there
      : tool
        ? fill(texts.save.folder, homeSkillPath(tool, skill?.name ?? 'my-skill'))
        : assistant === 'other'
          ? texts.save.text
          : texts.save.account;
  const steps = [texts.ask[situation], texts.agree, save, texts.tryIt, texts.show];
  return [
    skill ? texts.betterThis : texts.start[situation],
    ...(task ? [fill(texts.task, task)] : []),
    [texts.plain, ...steps.map((s, i) => `${i + 1}. ${s}`)].join('\n'),
    [fill(texts.format, headings.steps, headings.example), texts.safe].join('\n'),
    ...(skill ? [fenced(skill.text)] : []),
  ].join('\n\n');
}

/**
 * A link that opens the assistant with the message ready to be sent, for those that document one:
 * the Claude app cuts it at about 14,000 characters, Claude Code refuses more than 5,000 (read on
 * 22 December 2026).
 */
export function openLink(assistant: Assistant, message: string): string | undefined {
  const text = encodeURIComponent(message);
  if (assistant === 'claude-app' && message.length <= 13_000) return `claude://claude.ai/new?q=${text}`;
  if (assistant === 'claude' && message.length <= 5000) return `claude-cli://open?q=${text}`;
  return undefined;
}

/** What to paste to give an assistant a skill that is already written. */
export interface TryTexts {
  folder: string;
  account: string;
  other: string;
}
export function giveMessage(assistant: Assistant, name: string, text: string, texts: TryTexts): string {
  const tool = toolOf(assistant);
  const first = tool
    ? fill(texts.folder, homeSkillPath(tool, name))
    : assistant === 'other'
      ? texts.other
      : texts.account;
  return `${first}\n\n${fenced(text)}\n`;
}

const unquote = (s: string): string => {
  const value = s.trim();
  if (/^".*"$/s.test(value)) return value.slice(1, -1).replace(/\\(["\\])/g, '$1');
  if (/^'.*'$/s.test(value)) return value.slice(1, -1).replace(/''/g, "'");
  return value;
};
/** A value of the header, on one line, on indented lines, or after ">" or "|". */
function headerValue(header: string, key: string): string {
  const lines = header.split('\n');
  const at = lines.findIndex((line) => line.toLowerCase().startsWith(`${key}:`));
  if (at < 0) return '';
  const first = lines[at]!.slice(key.length + 1).trim();
  const parts = /^[>|][+-]?$/.test(first) ? [] : [first];
  for (const line of lines.slice(at + 1)) {
    if (!/^\s+\S/.test(line)) break;
    parts.push(line.trim());
  }
  return oneLine(unquote(parts.join(' ')));
}

/**
 * The fields of a SKILL.md pasted from a conversation: with or without the words around it, its
 * block of code, or the lines of dashes that a copy often loses. Undefined when the text has
 * neither a header nor a title: it is not a skill.
 */
export function readSkill(pasted: string, headings: SkillHeadings): SkillFields | undefined {
  const text = pasted
    .replace(/\r\n?/g, '\n')
    .replace(/^\uFEFF/, '')
    .trim();
  if (text.length < 20) return undefined;
  let header = '';
  let body = text;
  const framed = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/m.exec(text);
  if (framed && /^(?:name|description):/im.test(framed[1]!)) {
    header = framed[1]!;
    body = text.slice(framed.index + framed[0].length);
    const fence = /(?:^|\n)(`{3,}|~{3,})[^\n`]*\n$/.exec(text.slice(0, framed.index))?.[1];
    if (fence) {
      const lines = body.split('\n');
      const end = lines.findIndex((line) => line.trim() === fence);
      if (end >= 0) body = lines.slice(0, end).join('\n');
    }
  } else {
    // Copied from the display: the header is its first lines, down to the title.
    const title = text.search(/^#{1,2} /m);
    const top = title < 0 ? text.split(/\n\s*\n/)[0]! : text.slice(0, title);
    if (/^(?:name|description):/im.test(top)) {
      header = top.slice(top.search(/^(?:name|description):/im));
      body = text.slice(top.length);
    }
  }

  const name = headerValue(header, 'name');
  const words = name.replace(/[-_]+/g, ' ').trim();
  let title = words && words[0]!.toUpperCase() + words.slice(1);
  body = body.replace(/^# +(.+)$/m, (_, found: string) => {
    title = oneLine(found);
    return '';
  });
  const licence = headerValue(header, 'license');
  let example = '';
  let headed = false;
  const kept: string[] = [];
  // Our own two parts go back to their fields; any other one stays as it is in the instructions.
  for (const part of body.split(/^(?=## )/m)) {
    const heading = /^## +(.+)\n?/.exec(part);
    const label = heading && oneLine(heading[1]!).toLowerCase();
    const content = heading ? part.slice(heading[0].length).trim() : part.trim();
    if (label && label === headings.example.toLowerCase() && !example) example = content;
    else if (label && label === headings.steps.toLowerCase() && !headed) kept.push(content);
    else if (part.trim()) kept.push(part.trim());
    headed ||= Boolean(heading);
  }
  let description = headerValue(header, 'description');
  if (title && description.toLowerCase().startsWith(`${title.toLowerCase()}. `))
    description = description.slice(title.length + 2);
  const instructions = kept.filter(Boolean).join('\n\n');
  if (!title && !description) return undefined;
  return {
    title: title.slice(0, 80),
    description,
    instructions,
    example,
    license: (SKILL_LICENSES as readonly string[]).includes(licence) ? licence : 'MIT',
    name,
  };
}
