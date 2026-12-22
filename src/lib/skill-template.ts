/**
 * Builds a SKILL.md (Agent Skills format) from a few fields of the guide, for people who do not
 * write code. Pure function: tested on its own.
 */

export const SKILL_LICENSES = ['MIT', 'Apache-2.0', 'CC-BY-4.0'] as const;
export type SkillLicense = (typeof SKILL_LICENSES)[number];

export interface SkillFields {
  title: string;
  description: string;
  instructions: string;
  example: string;
  license: string;
  /** Name of the folder and of the skill, when the title has no Latin letter to make it from. */
  name?: string;
}

/** Titles written in the file, in the language of its author. */
export interface SkillHeadings {
  steps: string;
  example: string;
}

export interface SkillDraft {
  name: string;
  text: string;
  problems: Array<'title' | 'description' | 'instructions'>;
}

/** "My Review Helper!" → "my-review-helper" (lowercase letters, digits and dashes, 64 at most). */
export function skillName(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** A YAML string in double quotes: quotes and backslashes escaped, on one line. */
const yamlString = (s: string) => `"${oneLine(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
/** Text of the body, where a line starting with "---" would end the header of the file. */
const body = (s: string) => s.replace(/\r\n?/g, '\n').trim().replace(/^---/gm, '- - -');

export function buildSkill(
  f: SkillFields,
  headings: SkillHeadings = { steps: 'What to do', example: 'Example' },
): SkillDraft {
  const title = oneLine(f.title).slice(0, 80);
  const name = skillName(f.name?.trim() || title);
  const description = oneLine(f.description).slice(0, 1000);
  const instructions = body(f.instructions).slice(0, 8000);
  const example = body(f.example).slice(0, 2000);
  const license = (SKILL_LICENSES as readonly string[]).includes(f.license) ? f.license : 'MIT';
  const problems: SkillDraft['problems'] = [];
  if (!name || !title) problems.push('title');
  if (description.length < 10) problems.push('description');
  if (instructions.length < 10) problems.push('instructions');
  const lines = [
    '---',
    `name: ${name || 'my-skill'}`,
    `description: ${yamlString(description)}`,
    `license: ${license}`,
    '---',
    '',
    `# ${title || name || 'My skill'}`,
    '',
    // Instructions with their own headings, written by an assistant for instance, need no other one.
    ...(/^#{1,3} /m.test(instructions.split('\n')[0]!) ? [] : [`## ${headings.steps}`, '']),
    instructions,
  ];
  if (example) lines.push('', `## ${headings.example}`, '', example);
  return { name: name || 'my-skill', text: `${lines.join('\n')}\n`, problems };
}
