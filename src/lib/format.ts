import {
  type Contents,
  ApiError,
  isNamed,
  type Collection,
  COLLECTION_FAMILIES,
  type CollectionFamily,
  type ContentCounts,
  type Finding,
  type PackageItem,
  type PackageStatus,
  type Rating,
  type Report,
  type Sort,
  type NamedTool,
  type Tool,
} from './api.js';
import { HTML_LANG, type I18n, type Locale } from './i18n.js';

export const TOOL_LABELS: Record<NamedTool, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  copilot: 'GitHub Copilot',
  cursor: 'Cursor',
  opencode: 'OpenCode',
  antigravity: 'Antigravity',
  codebuddy: 'CodeBuddy',
  deepseek: 'DeepSeek Harness',
  gemini: 'Gemini CLI',
  junie: 'Junie (JetBrains)',
  kimi: 'Kimi Code',
  mistral: 'Mistral Vibe',
  qoder: 'Qoder',
  qwen: 'Qwen Code',
  trae: 'TRAE',
  zcode: 'ZCode',
};

export function parseTool(value: string | null): NamedTool | undefined {
  return value && value in TOOL_LABELS ? (value as NamedTool) : undefined;
}

/** The name of an assistant in a list. */
export const toolName = (tool: Tool, { t }: Pick<I18n, 't'>): string =>
  isNamed(tool) ? TOOL_LABELS[tool] : t('Other assistants');

/** Owner of the repository of a package when it is on GitHub: `anthropics` for `github.com/anthropics/skills/…`. */
export function repositoryOwner(repository: string): string | undefined {
  const parts = repository.replace(/^https?:\/\//, '').split('/');
  if (parts[0] === 'github.com') parts.shift();
  else if (parts[0]?.includes('.')) return undefined;
  return parts[0] && parts[1] ? parts[0] : undefined;
}

/**
 * Who the site names for a package: the owner of its repository, who wrote it, and the account
 * that added it to the catalog when that is someone else (an administrator importing a package).
 */
export function authorship(pkg: { repository: string; owner: { login: string | null } | null }): {
  author: string | undefined;
  addedBy: string | undefined;
} {
  const login = pkg.owner?.login ?? undefined;
  const author = repositoryOwner(pkg.repository);
  if (!author) return { author: login, addedBy: undefined };
  return { author, addedBy: login && login.toLowerCase() !== author.toLowerCase() ? login : undefined };
}

/**
 * Readable name of a use (tag) of the catalog, in the language of the page. The tags of the
 * official catalog have names; any other is shown as written, with spaces.
 */
export function usageLabel(tag: string, { t }: I18n): string {
  const known: Record<string, () => string> = {
    'agent-building': () => t('Agent building'),
    audio: () => t('Audio'),
    business: () => t('Business'),
    ci: () => t('Continuous integration'),
    cloud: () => t('Cloud'),
    'code-review': () => t('Code review'),
    data: () => t('Data'),
    deploy: () => t('Deployment'),
    design: () => t('Design'),
    development: () => t('Development'),
    documents: () => t('Documents'),
    finance: () => t('Finance'),
    git: () => t('Git'),
    legal: () => t('Legal'),
    marketing: () => t('Marketing'),
    mcp: () => t('MCP servers'),
    mobile: () => t('Mobile apps'),
    'open-source': () => t('Open source'),
    productivity: () => t('Productivity'),
    refactoring: () => t('Refactoring'),
    security: () => t('Security'),
    testing: () => t('Testing'),
    web: () => t('Web browsing and search'),
  };
  const label = known[tag];
  if (label) return label();
  const words = tag.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

/** "512 bytes", "1.5 kB", "2.3 MB", written the way the visitor's language writes them. */
export function formatSize(bytes: number, locale: Locale): string {
  const unit = (value: number, name: string, display: 'short' | 'long'): string =>
    new Intl.NumberFormat(HTML_LANG[locale], {
      style: 'unit',
      unit: name,
      unitDisplay: display,
      maximumFractionDigits: 1,
    }).format(value);
  if (bytes < 1024) return unit(bytes, 'byte', 'long');
  if (bytes < 1024 * 1024) return unit(bytes / 1024, 'kilobyte', 'short');
  return unit(bytes / 1024 / 1024, 'megabyte', 'short');
}

export function formatDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(HTML_LANG[locale], { dateStyle: 'long', timeZone: 'UTC' }).format(d);
}

export function severityLabel(severity: Finding['severity'], { t }: I18n): string {
  if (severity === 'critical') return t('Serious');
  if (severity === 'warning') return t('Have a look');
  return t('For information');
}

/**
 * A finding in plain words. The catalog keeps its findings in English, in the words of the day they
 * were written: the rule gives the sentence, and the stored message the passage it is about.
 */
export function findingText(finding: Finding, { t }: I18n): { text: string; excerpt?: string } {
  const sentence = (): string | undefined => {
    switch (finding.ruleId) {
      case 'AHUB-U001':
        return t('Text that you cannot see but that the assistant reads.');
      case 'AHUB-U002':
        return t(
          'What you see on the screen is not what the assistant reads: characters change the order of the text.',
        );
      case 'AHUB-U003':
        return t('Invisible characters that can hide something.');
      case 'AHUB-U004':
        return t('Damaged text: nobody can tell what the assistant will read.');
      case 'AHUB-U005':
        return t('Invisible characters in the text.');
      case 'AHUB-U006':
        return t('Unusual spaces in the text. Usually harmless.');
      case 'AHUB-U007':
        return t(
          'A word mixes letters of several alphabets that look the same: it may imitate another word.',
        );
      case 'AHUB-P001':
        return finding.severity === 'critical'
          ? t('Starts a program from the internet without checking it.')
          : t(
              'The instructions show how to install a program from the internet. If your assistant suggests it, accept only if you know this site.',
            );
      case 'AHUB-P002':
        return t('Hides a command in coded text, then runs it.');
      case 'AHUB-P003':
        return t('Asks the assistant to ignore instructions or to hide something from you.');
      case 'AHUB-P004':
        return t(
          'Mentions a place where passwords or access keys are kept. It is normal when the extension connects to a service with your account.',
        );
      case 'AHUB-P005':
        return t('Instructions hidden in a comment that is not displayed.');
      case 'AHUB-P006':
        return t('Sends data to the internet, or contacts an address made only of numbers.');
      case 'AHUB-P007':
        return t(
          'Sends files that hold your passwords or access keys to the internet. No extension needs this.',
        );
      case 'AHUB-P008':
        return t(
          'Asks the assistant to ignore its instructions or to hide something from you, right where it starts a program from the internet or touches your access keys.',
        );
      default:
        return undefined;
    }
  };
  const text = sentence();
  if (!text) return { text: finding.message };
  const excerpt = finding.ruleId.startsWith('AHUB-P')
    ? /"([\s\S]+)"\.?$/.exec(finding.message)?.[1]
    : finding.ruleId === 'AHUB-U007'
      ? /"([^"]+)"/.exec(finding.message)?.[1]
      : undefined;
  return { text, excerpt };
}

/** The scan summed up in one sentence, for a reader who is not a specialist. */
export function scanSentence(findings: Finding[], blocked: boolean, { t, plural }: I18n): string {
  if (findings.length === 0) return t('Our security check found nothing suspicious.');
  const critical = findings.filter((f) => f.severity === 'critical').length;
  if (blocked) {
    return plural(
      critical,
      'We found {0} serious problem: Agenteca blocks its installation.|We found {0} serious problems: Agenteca blocks its installation.',
    );
  }
  return plural(
    findings.length,
    'Our security check noticed {0} unusual thing: have a look before installing.|Our security check noticed {0} unusual things: have a look before installing.',
  );
}

/** What to tell the visitor when the catalog could not answer. */
export function failureSentence(error: unknown, { t }: I18n): string {
  if (error instanceof ApiError && error.reason === 'unreachable')
    return t('The catalog is temporarily unreachable.');
  if (error instanceof ApiError && error.reason === 'upstream_error')
    return t('The catalog answered with an error ({0}).', [error.upstreamStatus ?? error.status]);
  return t('Something went wrong.');
}

/** WCAG contrast ratio between two hexadecimal colors. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string): number => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!m) throw new Error(`invalid color: ${hex}`);
    const [r, g, bl] = [0, 2, 4].map((i) => {
      const c = parseInt(m[1]!.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Hue of the icon of a package: always the same for the same name. */
export function hue(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

/** Gradient of the icon of a package. */
export function iconGradient(name: string): string {
  const h = hue(name);
  return `linear-gradient(135deg, hsl(${h} 70% 48%), hsl(${(h + 40) % 360} 75% 45%))`;
}

/** Two letters for the icon: the initials of the words of the name, without "agenteca". */
export function initials(name: string): string {
  const words = name.split(/[-_.\s]+/).filter((w) => w && w.toLowerCase() !== 'agenteca');
  const letters = words.slice(0, 2).map((w) => w[0]!.toUpperCase());
  return letters.join('') || name.slice(0, 1).toUpperCase() || 'A';
}

/** "3 skills · 2 agents · 1 hook", from the counts of the latest version. */
export function contentsLine(c: ContentCounts, { plural }: I18n): string {
  const parts: string[] = [];
  if (c.skills) parts.push(plural(c.skills, '{0} skill|{0} skills'));
  if (c.agents) parts.push(plural(c.agents, '{0} agent|{0} agents'));
  if (c.commands) parts.push(plural(c.commands, '{0} command|{0} commands'));
  if (c.instructions) parts.push(plural(c.instructions, '{0} instruction|{0} instructions'));
  if (c.hooks) parts.push(plural(c.hooks, '{0} hook|{0} hooks'));
  if (c.mcpServers) parts.push(plural(c.mcpServers, '{0} MCP server|{0} MCP servers'));
  return parts.join(' · ');
}

/** "3 days ago", in the visitor's language. */
export function timeAgo(iso: string, locale: Locale, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const seconds = Math.round((then - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(HTML_LANG[locale], { numeric: 'auto' });
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 365 * 24 * 3600],
    ['month', 30 * 24 * 3600],
    ['week', 7 * 24 * 3600],
    ['day', 24 * 3600],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, size] of steps)
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  return rtf.format(0, 'minute');
}

export function statusLabel(status: PackageStatus, { t }: I18n, repositoryChanged = false): string {
  if (status === 'blocked' && repositoryChanged) return t('Hidden: the repository changed');
  if (status === 'published') return t('Published');
  if (status === 'pending') return t('Awaiting validation');
  if (status === 'blocked') return t('Blocked for security');
  return t('Taken down');
}

export function reportReasonLabel(reason: Report['reason'], { t }: I18n): string {
  if (reason === 'malicious') return t('Dangerous or malicious');
  if (reason === 'offensive') return t('Offensive or abusive');
  if (reason === 'spam') return t('Spam or misleading');
  if (reason === 'broken') return t('Does not work');
  if (reason === 'license') return t('License or copyright problem');
  if (reason === 'repository') return t('The repository changed');
  return t('Something else');
}

/** Why an extension whose repository was replaced by another one is hidden. */
export const changedSentence = ({ t }: I18n): string =>
  t('Its GitHub address now leads to another project: someone may have taken its place.');

/** What to tell the visitor when the catalog refused an action. */
export function refusalSentence(error: unknown, i18n: I18n): string {
  const { t } = i18n;
  if (!(error instanceof ApiError) || error.reason !== 'refused') return failureSentence(error, i18n);
  switch (error.code) {
    case 'NOT_MAINTAINER':
      return t('Your GitHub account cannot write to this repository: only its maintainers can add it.');
    case 'REPOSITORY_PRIVATE':
      return t('This repository is private. The catalog only lists public repositories.');
    case 'REPOSITORY_NOT_FOUND':
      return t('GitHub does not know this repository, or it is private.');
    case 'SOURCE_NOT_GITHUB':
      return t('Only GitHub repositories can be added from the site.');
    case 'SOURCE_INVALID':
      return t('This address is not a git repository.');
    case 'SOURCE_UNREACHABLE':
      return t('The repository could not be read. Check the address and that it is public.');
    case 'PACKAGE_INVALID':
      return t('No extension was found in this repository (no apm.yml, plugin or SKILL.md).');
    case 'REPOSITORY_TOO_LARGE':
      return t('This repository is too large for the catalog. Put the extension in a repository of its own.');
    case 'REPOSITORY_CHANGED':
      return changedSentence(i18n);
    case 'NAME_TAKEN':
      return t('Another extension already uses this name. Choose another name.');
    case 'ALREADY_LISTED':
      return t('This repository is already in the catalog.');
    case 'RATE_LIMITED':
      return t('Too many attempts. Try again later.');
    case 'GITHUB_ACCOUNT_REQUIRED':
      return t('Sign in with GitHub to add the repositories you maintain.');
    case 'OWN_PACKAGE':
      return t('You cannot rate an extension you added.');
    case 'NOT_PUBLISHED':
      return t('Only published extensions can be rated.');
    case 'UNKNOWN_PACKAGE':
      return t('Some extensions of the list do not exist: {0}', [error.detail ?? '']);
    case 'LAST_ADMIN':
      return t(
        'You are the only administrator: make someone else an administrator before deleting your account.',
      );
    case 'SPACE_NEEDS_ADMIN':
      return t(
        'You are the only administrator of a private space with other people: name another administrator, or delete the space, before deleting your account.',
      );
    case 'SESSION_REQUIRED':
      return t('Sign in again, then delete your account from this page.');
    case 'PUBLICATION_REJECTED':
      return t('The publication was refused: {0}', [error.detail ?? '']);
    case 'FORBIDDEN':
    case 'UNAUTHENTICATED':
      return t('You are not allowed to do this.');
    default:
      return t('The catalog refused the request ({0}).', [error.code ?? error.status]);
  }
}

/** What to tell a visitor whose claim of a package was refused. */
export function claimRefusal(error: unknown, i18n: I18n): string {
  const { t } = i18n;
  if (!(error instanceof ApiError) || error.reason !== 'refused') return failureSentence(error, i18n);
  switch (error.code) {
    case 'NOT_MAINTAINER':
      return t(
        'Your GitHub account cannot write to this repository: only its maintainers can claim this extension.',
      );
    case 'OWNER_IS_MAINTAINER':
      return t(
        'This extension is already maintained by someone who can write to the repository. Ask them to hand it over.',
      );
    case 'REPOSITORY_CHANGED':
      return changedSentence(i18n);
    case 'ALREADY_OWNER':
      return t('You already maintain this extension.');
    case 'PACKAGE_REMOVED':
      return t('An extension taken down by the moderators cannot be claimed.');
    case 'GITHUB_ACCOUNT_REQUIRED':
      return t('Sign in with GitHub to claim the extensions of your repositories.');
    default:
      return refusalSentence(error, i18n);
  }
}

/** "1.2K", "15K": short number in the visitor's language. */
export function compactNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(HTML_LANG[locale], { notation: 'compact', maximumFractionDigits: 1 }).format(
    n,
  );
}

/** "4.5": a mean rating in the visitor's language. */
export function ratingNumber(average: number, locale: Locale): string {
  return new Intl.NumberFormat(HTML_LANG[locale], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(average);
}

/** "Rated 4.5 out of 5 (12 ratings)", for screen readers and tooltips. */
export function ratingSentence(rating: Rating, i18n: I18n): string {
  if (rating.average === null || rating.count === 0) return i18n.t('Not rated yet');
  return i18n.plural(rating.count, 'Rated {1} out of 5 ({0} rating)|Rated {1} out of 5 ({0} ratings)', [
    ratingNumber(rating.average, i18n.locale),
  ]);
}

export function sortLabel(sort: Sort, { t }: I18n): string {
  if (sort === 'trending') return t('Trending');
  if (sort === 'installs') return t('Most installed');
  if (sort === 'stars') return t('Most stars on GitHub');
  if (sort === 'rating') return t('Best rated');
  if (sort === 'updated') return t('Recently updated');
  if (sort === 'name') return t('Name');
  return t('Relevance');
}

/** Title and description of a collection in the visitor's language, English otherwise. */
export function collectionText(
  c: Pick<Collection, 'title' | 'description' | 'translations'>,
  locale: Locale,
) {
  const tr = locale === 'en' ? undefined : c.translations[locale];
  return { title: tr?.title || c.title, description: tr?.description || c.description };
}

/** Name of a group of professions. */
export function familyLabel(family: CollectionFamily, { t }: I18n): string {
  const labels: Record<CollectionFamily, () => string> = {
    live: () => t('For yourself'),
    run: () => t('Run a business'),
    sell: () => t('Sell and communicate'),
    steer: () => t('Plan and analyze'),
    create: () => t('Create, research, teach'),
    build: () => t('Build and protect software'),
  };
  return labels[family]();
}

/** The collections by group of professions, those without one last. */
export function collectionFamilies(
  collections: Collection[],
  i18n: I18n,
): Array<{ id: string; title: string; collections: Collection[] }> {
  return [
    ...COLLECTION_FAMILIES.map((f) => ({
      id: f as string,
      title: familyLabel(f, i18n),
      collections: collections.filter((c) => c.family === f),
    })),
    { id: 'other', title: i18n.t('More professions'), collections: collections.filter((c) => !c.family) },
  ].filter((f) => f.collections.length > 0);
}

/** What the visitor reads first: the clear name of an extension, or its technical name when it has none. */
export const displayName = (pkg: { name: string; title?: string | null }): string => pkg.title || pkg.name;

/** What an extension is, in the word that people search for: one skill, a service, or several things. */
function namedKind(name: string, what: string, contents: ContentCounts | undefined, { t }: I18n): string {
  const { skills = 0, mcpServers = 0, agents = 0, commands = 0, hooks = 0 } = contents ?? {};
  if (agents + commands + hooks === 0) {
    if (skills === 1 && mcpServers === 0) return t('{0} skill: {1}', [name, what]);
    if (skills === 0 && mcpServers > 0) return t('{0} MCP server: {1}', [name, what]);
  }
  return t('{0} extension: {1}', [name, what]);
}

/** Cut between two words, for a line of a search result. */
function shorten(text: string, room: number): string {
  if (text.length <= room) return text;
  const cut = text.slice(0, room - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > room / 2 ? cut.slice(0, space) : cut).replace(/[,;:\s]+$/, '')}…`;
}

const plainText = (text: string | null | undefined): string =>
  (text ?? '').replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();

interface Described {
  name: string;
  title?: string | null;
  description?: string | null;
  contents?: ContentCounts;
}

/**
 * Title of the page of an extension, for tabs and search engines: its name, what it is and what it
 * does, since people search for "pdf skill". The clear name when it has one, else the first sentence
 * of its description.
 */
export function pageTitle({ name, title, description, contents }: Described, i18n: I18n, max = 70): string {
  if (title) return namedKind(name, title, contents, i18n);
  const sentence =
    plainText(description)
      .split(/(?<=[.!?。！？])\s*/)[0]
      ?.replace(/[.。]$/, '')
      .trim() ?? '';
  if (!sentence || sentence.toLowerCase() === name.toLowerCase()) return name;
  const room = max - namedKind(name, '', contents, i18n).length;
  return room < 15 ? name : namedKind(name, shorten(sentence, room), contents, i18n);
}

/** Text under the title in a search result: what it does, in the words of its author, and for whom. */
export function pageSummary(
  { description, tools }: { description: string | null; tools: Tool[] },
  { t }: I18n,
  max = 160,
): string | undefined {
  const names = tools.filter(isNamed).map((tool) => TOOL_LABELS[tool]);
  const others = names.length - 3;
  const forWhom =
    names.length === 0
      ? ''
      : others > 1
        ? t('For {0} and {1} others.', [names.slice(0, 3).join(', '), others])
        : t('For {0}.', [names.join(', ')]);
  const words = plainText(description);
  const text =
    !words || /[.!?…。！？।]$/.test(words) ? words : `${words}${/[\u4e00-\u9fff]$/.test(words) ? '。' : '.'}`;
  const said = text && shorten(text, Math.max(60, max - forWhom.length - 1));
  return [said, forWhom].filter(Boolean).join(' ') || undefined;
}

/** Scripts among the files of an extension: the assistant may run them, the installation never does. */
export const scriptCount = (files: Array<{ path: string }>): number =>
  files.filter(
    (f) => /\.(py|sh|bash|zsh|js|mjs|cjs|ts|rb|ps1|bat|cmd|pl)$/i.test(f.path) && !/\.d\.ts$/i.test(f.path),
  ).length;

/** Licenses that make an extension free to use, change and share. */
export const isOpenSource = (license: string | null): boolean =>
  Boolean(
    license &&
    /^(MIT|MIT-0|Apache-2\.0|BSD-[23]-Clause|0BSD|ISC|MPL-2\.0|(A|L)?GPL-[23]\.[01]|Unlicense|Zlib|EPL-2\.0|EUPL-1\.2)(-only|-or-later)?$/i.test(
      license,
    ),
  );

/** The automations that are installed, at least in part: the others start a script of the extension. */
export const installedHooks = (c: Pick<Contents, 'hooks'>): Contents['hooks'] =>
  c.hooks.filter((h) => h.notInstalled !== 'all');

/** What an extension starts on the computer (hooks, local MCP servers) and the online services it connects to. */
export const whatRuns = (
  c: Pick<Contents, 'hooks' | 'mcpServers'>,
): { programs: number; services: number } => {
  const local = c.mcpServers.filter(
    (m) => m.command || !(m.url || (m.transport && m.transport !== 'stdio')),
  ).length;
  return { programs: installedHooks(c).length + local, services: c.mcpServers.length - local };
};

/**
 * The page of an extension: `/packages/pdf`. The number stays for another catalog than the public one, where
 * the same name may exist, and for a name that would not read as one in an address.
 */
export const packagePath = (pkg: Pick<PackageItem, 'id' | 'name' | 'catalog'>): string =>
  `/packages/${pkg.catalog === 'default' && /^(?=.*[a-z])[a-z0-9][a-z0-9._-]{0,99}$/.test(pkg.name) ? pkg.name : pkg.id}`;
