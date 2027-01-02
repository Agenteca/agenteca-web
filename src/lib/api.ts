/** Client of the Agenteca Server API (contract: openapi.json of the agenteca-server repository). */

import { Answers } from './answers.js';
import type { Locale } from './i18n.js';
import type { Click } from './visits.js';

export type NamedTool =
  | 'claude'
  | 'codex'
  | 'copilot'
  | 'cursor'
  | 'opencode'
  | 'antigravity'
  | 'codebuddy'
  | 'deepseek'
  | 'gemini'
  | 'junie'
  | 'kimi'
  | 'mistral'
  | 'qoder'
  | 'qwen'
  | 'trae'
  | 'zcode';
/** `agent-skills`: every other assistant that reads the shared folder `.agents/skills` (Windsurf, Kiro, Zed…). */
export type Tool = NamedTool | 'agent-skills';
/** One assistant each: what the site counts and names. */
export const TOOLS: NamedTool[] = [
  'claude',
  'codex',
  'copilot',
  'cursor',
  'opencode',
  'antigravity',
  'codebuddy',
  'deepseek',
  'gemini',
  'junie',
  'kimi',
  'mistral',
  'qoder',
  'qwen',
  'trae',
  'zcode',
];
/** What a publisher can tick. */
export const ALL_TOOLS: Tool[] = [...TOOLS, 'agent-skills'];
export const isNamed = (tool: Tool): tool is NamedTool => tool !== 'agent-skills';

export type PackageStatus = 'published' | 'pending' | 'blocked' | 'removed';

export interface ContentCounts {
  skills: number;
  agents: number;
  commands: number;
  instructions: number;
  hooks: number;
  mcpServers: number;
}

export interface Owner {
  login: string | null;
  name: string | null;
  avatarUrl: string | null;
}

export interface Rating {
  /** Mean of the visible ratings (1 to 5), one decimal; null without any rating. */
  average: number | null;
  count: number;
}

export interface PackageItem {
  id: number;
  catalog: string;
  name: string;
  /** What it does in a few words ("Create and edit Word documents"), in the language asked for. */
  title?: string | null;
  source: string;
  repository: string;
  description: string | null;
  /** Language of `description` when it is a translation; null for the published text. */
  descriptionLanguage?: string | null;
  /** The description as published, when `description` is a translation. */
  originalDescription?: string | null;
  license: string | null;
  tools: Tool[];
  tags: string[];
  nativePlugin: boolean;
  latestVersion: string | null;
  status: PackageStatus;
  statusReason: string | null;
  /** Its address on GitHub now leads to another repository than the one added: the extension is hidden. */
  repositoryChanged?: boolean;
  scan: 'clean' | 'warnings' | 'blocked';
  contents: ContentCounts;
  /** The applications where its skills are added by hand, from a file. */
  fileFor?: ChatApp[];
  /** The names of these skills: see `skillFile`. */
  fileSkills?: string[];
  owner: Owner | null;
  featured: boolean;
  /** Stars of the GitHub repository at the last check (null outside GitHub, or not checked yet). */
  stars: number | null;
  rating: Rating;
  /** Installs reported by ahub: an anonymous total. */
  installs: number;
  installCommand: string;
  webUrl?: string;
  createdAt: string;
  updatedAt: string;
  /** In the list of the maintainer's own packages only. */
  quality?: Quality;
  /** Examples of requests it answers, in the language of the page (details of a package; only the first one in the list of a collection). */
  examples?: string[];
  /** Its place in the pack asked for (list of a collection only). */
  choice?: Choice;
}

/** What an extension is for in a pack: something to have done, or a software to connect to. */
export interface Choice {
  kind: 'task' | 'app';
  /** The task, or what the software is for, in the language of the page. */
  label: string | null;
  /** Name of the software. */
  brand: string | null;
  /** Installed with the pack; the others are offered. */
  selected: boolean;
  /** False: installed from the pack without the online services it would connect by itself. */
  connections: boolean;
}

/** Quality checklist of a package, shown to its maintainer (not a ranking). */
export interface Quality {
  passed: number;
  total: number;
  checks: Array<{
    id: 'scan' | 'versions' | 'description' | 'license' | 'readme' | 'tools';
    status: 'ok' | 'partial' | 'missing';
  }>;
}

export interface PackagePage {
  items: PackageItem[];
  total: number;
  page: number;
  pageSize: number;
  /** Nothing does the whole of what was searched for: these are only the closest. */
  partial?: boolean;
  /** What was searched instead of the request, which had a typing mistake. */
  corrected?: string;
}

export interface VersionItem {
  version: string;
  ref: string;
  commit: string | null;
  treeSha256: string | null;
  scanBlocked: boolean;
  findingCount: number;
  indexedAt: string;
}

export interface Finding {
  ruleId: string;
  severity: 'critical' | 'warning' | 'info';
  path: string;
  line: number;
  column: number;
  message: string;
}

export interface Contents {
  skills: Array<{ name: string; description?: string; files: string[] }>;
  agents: string[];
  commands: string[];
  instructions: string[];
  /** `notInstalled`: what ahub leaves out, since it starts a script of the extension by itself. */
  hooks: Array<{ name: string; events: string[]; notInstalled?: 'all' | 'some' }>;
  /** Installed for Claude Code only; absent from the answers of an older server. */
  workflows?: string[];
  mcpServers: Array<{ name: string; transport?: string; command?: string; args?: string[]; url?: string }>;
}

export interface VersionDetail extends VersionItem {
  contents: Contents;
  files: Array<{ path: string; size: number; sha256: string; hasContent: boolean }>;
  findings: Finding[];
  /** Applications that take its skills as ZIP files; absent from a server older than this field. */
  chatApps?: Array<{ app: ChatApp; skills: string[] }>;
  readme: string | null;
}

export type ChatApp = 'claude-app' | 'gemini-app';

export interface FileContent {
  path: string;
  size: number;
  sha256: string;
  content: string | null;
}

export interface User {
  id: number;
  email: string;
  role: 'admin' | 'editor' | 'reader';
  login: string | null;
  name: string | null;
  avatarUrl: string | null;
  /** In a private space, or allowed to create one. */
  spaces?: boolean;
  /** Signed in with the account that a company gives them, and which company, in words. */
  work?: { provider: WorkProvider; company: string } | null;
}
export type WorkProvider = 'google' | 'microsoft';

/** The company that installed this site for itself, and its own legal pages. */
export interface Company {
  name: string;
  legalUrl: string | null;
  privacyUrl: string | null;
}

export interface Providers {
  github: { clientId: string; authorizeUrl: string } | null;
  company?: Company | null;
  password: boolean;
  /** Sign-in with the account that any company gives its people. */
  work?: Record<WorkProvider, boolean> | null;
  /** The server has private spaces for companies. */
  spaces?: boolean;
  /** Anyone signed in can create one: they are then presented to every visitor. */
  spacesOpen?: boolean;
  /** The pages of the site say when they are seen, for the totals of `Visits`. */
  visits?: boolean;
}

export interface PageCount {
  page: string;
  /** Name of the extension, when the page is the one of an extension. */
  name: string | null;
  count: number;
}

/** What people do on the site, in totals per day, for the administrators. */
export interface Visits {
  counting: boolean;
  days: Array<{
    day: string;
    visitors: number;
    pages: number;
    clicks: number;
    installs: number;
    /** Searches that found nothing. */
    missed: number;
    /** Times the home page, and a page of an extension, were seen. */
    home: number;
    extensions: number;
    /** Uses of the buttons that install. */
    installClicks: number;
  }>;
  pages: PageCount[];
  clicks: Array<{ click: Click; count: number }>;
  installClicks: PageCount[];
  from: Array<{ site: string; count: number }>;
  /** Two letters each. */
  languages: Array<{ language: string; count: number }>;
  /** What people asked for after a search that found nothing. */
  requests: Array<{ words: string; count: number; lastDay: string }>;
  /** `tool`: null when the installation failed before it was known. */
  failures: Array<PageCount & { tool: Tool | null; reason: string }>;
  removals: Array<PageCount & { tool: Tool | null }>;
  installs: PageCount[];
  tools: Array<{ tool: Tool; count: number }>;
  accounts: { total: number; recent: number };
  spaces: { total: number; recent: number };
}

export interface Repository {
  fullName: string;
  description: string | null;
  pushedAt: string | null;
  fork: boolean;
  isAdmin: boolean;
  packages: Array<{ id: number; name: string }>;
}

export interface Preview {
  name: string;
  nameAvailable: boolean;
  /** The repository is already in the catalog under this entry: publishing reads it again. */
  listedAs: { id: number; name: string } | null;
  source: string;
  description: string | null;
  license: string | null;
  tools: Tool[];
  nativePlugin: boolean;
  latestVersion: string;
  versions: Array<{ version: string; ref: string; scanBlocked: boolean; findingCount: number }>;
  scanBlocked: boolean;
  findings: Finding[];
  contents: Contents;
  skipped: Array<{ ref: string; reason: string }>;
}

export interface Review {
  id: number;
  rating: number;
  body: string;
  version: string | null;
  author: Owner;
  /** Hidden by a moderator: only its author and the moderators see it. */
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewPage {
  summary: Rating & { distribution: number[] };
  items: Review[];
  total: number;
  page: number;
  pageSize: number;
  mine: Review | null;
}

export const COLLECTION_ICONS = [
  'code',
  'pen',
  'chart',
  'megaphone',
  'scale',
  'school',
  'briefcase',
  'palette',
  'shield',
  'support',
  'search',
  'sparkles',
  'cart',
  'bank',
  'video',
  'phone',
  'cloud',
  'database',
  'people',
  'flask',
  'checklist',
  'building',
  'home',
] as const;
export type CollectionIcon = (typeof COLLECTION_ICONS)[number];
/** Everyday life, then the groups of professions, in the order shown. */
export const COLLECTION_FAMILIES = ['live', 'run', 'sell', 'steer', 'create', 'build'] as const;
export type CollectionFamily = (typeof COLLECTION_FAMILIES)[number];
export const COLLECTION_LOCALES = ['fr', 'es', 'zh', 'hi'] as const;

export interface Collection {
  slug: string;
  /** Title and description in English, the source language. */
  title: string;
  description: string;
  translations: Partial<Record<(typeof COLLECTION_LOCALES)[number], { title: string; description: string }>>;
  icon: CollectionIcon;
  position: number;
  /** Extensions installed with the pack; `choiceCount` adds those it only offers. */
  packageCount: number;
  choiceCount: number;
  /** Among `choiceCount`, those that connect to a software. */
  appCount: number;
  family: CollectionFamily | null;
  preview: Array<{ id: number; name: string }>;
}

export interface CollectionDetail extends Collection {
  packages: Array<{ id: number; name: string }>;
}

/** What someone would like their assistant to help with, in their own words. */
export interface Wish {
  id: number;
  words: string;
  language: Locale;
  votes: number;
  day: string;
  /** The packages that answer it: none while it has no answer. */
  packages: Array<{ id: number; name: string; title: string | null }>;
}
/** The same for the catalog team. `waiting`: nobody else sees it yet. */
export type TeamWish = Wish & { waiting: boolean };

export interface CollectionInput {
  title: string;
  description: string;
  translations: Collection['translations'];
  icon: CollectionIcon;
  position: number;
  family: CollectionFamily | null;
  packages: number[];
}

export interface Report {
  id: number;
  package: { id: number; name: string; status: PackageStatus };
  /** The review reported, when the report is about a review. */
  review: Review | null;
  /** `repository`: written by the catalog, whose address for the extension leads to another repository. */
  reason: 'malicious' | 'spam' | 'broken' | 'license' | 'offensive' | 'other' | 'repository';
  details: string;
  status: 'open' | 'dismissed' | 'actioned';
  reporter: string | null;
  createdAt: string;
}

export const REPORT_REASONS: Report['reason'][] = ['malicious', 'spam', 'broken', 'license', 'other'];
export const REVIEW_REPORT_REASONS: Report['reason'][] = ['offensive', 'spam', 'other'];

/**
 * Why a call to the catalog failed. Pages turn `reason` into a sentence in the visitor's language;
 * `code` is the error code of the API (for example `NOT_MAINTAINER`), when it gave one.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: 'not_found' | 'unreachable' | 'upstream_error' | 'refused',
    readonly upstreamStatus?: number,
    readonly code?: string,
    readonly detail?: string,
  ) {
    super(`catalog API: ${reason}${upstreamStatus ? ` (${upstreamStatus})` : ''}${code ? ` ${code}` : ''}`);
  }
}

export function apiBase(env: Record<string, string | undefined> = process.env): string {
  return (env.AGENTECA_API_URL ?? 'http://localhost:8080').replace(/\/+$/, '');
}

interface CallOptions {
  base?: string;
  /** Session token of the visitor. */
  token?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Reading a repository can take a while. */
  timeoutMs?: number;
}

/** Seconds an anonymous answer of the catalog is kept (`AGENTECA_CACHE_SECONDS`, 30 by default, 0 for never). */
export function cacheSeconds(env: Record<string, string | undefined> = process.env): number {
  const value = Number(env.AGENTECA_CACHE_SECONDS || 30);
  return Number.isFinite(value) && value >= 0 ? value : 30;
}
const answers = new Answers({ freshMs: cacheSeconds() * 1000 });
const onChange = new Set<() => void>();
/** Calls `forget` when the site changes something in the catalog. */
export const whenCatalogChanges = (forget: () => void): void => void onChange.add(forget);
const isOutage = (e: unknown): boolean => e instanceof ApiError && e.status === 502;

async function call<T>(path: string, o: CallOptions = {}): Promise<T> {
  // What a signed-in visitor reads can be theirs alone: only anonymous reads are kept.
  if ((o.method ?? 'GET') === 'GET')
    return JSON.parse(
      o.token
        ? await request(path, o)
        : await answers.get(`${o.base ?? apiBase()}${path}`, () => request(path, o), isOutage),
    ) as T;
  try {
    return JSON.parse(await request(path, o)) as T;
  } finally {
    // Signing in or out, or working in a private space, changes nothing in the catalog.
    if (!/^\/api\/v1\/(auth|spaces|space-invitations)(\/|$)/.test(path)) {
      answers.clear();
      for (const forget of onChange) forget();
    }
  }
}

async function request(path: string, o: CallOptions): Promise<string> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  if (o.body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${o.base ?? apiBase()}${path}`, {
      method: o.method ?? 'GET',
      headers,
      ...(o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
      signal: AbortSignal.timeout(o.timeoutMs ?? 10_000),
    });
    text = await res.text();
  } catch {
    throw new ApiError(502, 'unreachable');
  }
  if (res.ok) return text;
  const err = parsed(text) as { error?: { code?: string; message?: string } };
  const code = err.error?.code;
  if (res.status === 404) throw new ApiError(404, 'not_found', 404, code, err.error?.message);
  if (res.status >= 400 && res.status < 500)
    throw new ApiError(res.status, 'refused', res.status, code, err.error?.message);
  throw new ApiError(502, 'upstream_error', res.status, code, err.error?.message);
}

/** The body of an error, when it is an object in JSON. */
function parsed(text: string): object {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
}

export type Sort = 'relevance' | 'updated' | 'name' | 'stars' | 'rating' | 'trending' | 'installs';
export const SORTS: Sort[] = ['relevance', 'trending', 'installs', 'stars', 'rating', 'updated', 'name'];

export function parseSort(value: string | null): Sort {
  return value && (SORTS as string[]).includes(value) ? (value as Sort) : 'relevance';
}

/** Translation of the description of a package in a language of the site. */
export interface DescriptionTranslation {
  language: 'fr' | 'es' | 'zh' | 'hi';
  text: string;
  /** Made from an earlier description: no longer shown until it is updated. */
  stale: boolean;
  updatedAt: string;
}

export interface SearchParams {
  /** Language of the descriptions (the site's): the catalog answers with its translations. */
  lang?: string;
  q?: string;
  tool?: Tool;
  tag?: string;
  collection?: string;
  /** With `collection`: the extensions it only offers too, not just those it installs. */
  choices?: 'all';
  /** Account or organisation that owns the GitHub repositories. */
  author?: string;
  sort?: Sort;
  featured?: boolean;
  /** Only those added to this application from a file. */
  fileFor?: ChatApp;
  page?: number;
  pageSize?: number;
}

/** Query string of the catalog page for these choices (only what differs from the defaults). */
export function searchQuery(params: SearchParams): string {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.tool) qs.set('tool', params.tool);
  if (params.tag) qs.set('tag', params.tag);
  if (params.sort && params.sort !== 'relevance') qs.set('sort', params.sort);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  const s = qs.toString();
  return s ? `?${s}` : '';
}

const ref = (version: string) => encodeURIComponent(version);

export const api = {
  search: (p: SearchParams, base?: string): Promise<PackagePage> => {
    const qs = new URLSearchParams({ pageSize: String(p.pageSize ?? 24) });
    if (p.q) qs.set('q', p.q);
    if (p.tool) qs.set('tool', p.tool);
    if (p.tag) qs.set('tag', p.tag);
    if (p.collection) qs.set('collection', p.collection);
    if (p.choices) qs.set('choices', p.choices);
    if (p.author) qs.set('author', p.author);
    if (p.sort) qs.set('sort', p.sort);
    if (p.featured) qs.set('featured', 'true');
    if (p.fileFor) qs.set('fileFor', p.fileFor);
    if (p.page) qs.set('page', String(p.page));
    if (p.lang && p.lang !== 'en') qs.set('lang', p.lang);
    return call(`/api/v1/packages?${qs}`, base ? { base } : {});
  },
  tags: (): Promise<{ items: Array<{ tag: string; count: number }> }> => call('/api/v1/tags'),
  /** `lang`: language of the description; the entry editor asks for the published text. */
  package: (id: number, token?: string, lang?: string): Promise<PackageItem> =>
    call(`/api/v1/packages/${id}${lang && lang !== 'en' ? `?lang=${lang}` : ''}`, token ? { token } : {}),
  /** An extension of the public catalog, from the name that its address has. */
  packageNamed: (name: string, token?: string, lang?: string): Promise<PackageItem> =>
    call(
      `/api/v1/catalogs/default/packages/${encodeURIComponent(name)}${lang && lang !== 'en' ? `?lang=${lang}` : ''}`,
      token ? { token } : {},
    ),
  quality: (id: number, token?: string): Promise<Quality> =>
    call(`/api/v1/packages/${id}/quality`, token ? { token } : {}),
  versions: (id: number, token?: string): Promise<{ items: VersionItem[] }> =>
    call(`/api/v1/packages/${id}/versions`, token ? { token } : {}),
  version: (id: number, version: string, token?: string): Promise<VersionDetail> =>
    call(`/api/v1/packages/${id}/versions/${ref(version)}`, token ? { token } : {}),
  file: (id: number, version: string, path: string, token?: string): Promise<FileContent> =>
    call(
      `/api/v1/packages/${id}/versions/${ref(version)}/file?path=${encodeURIComponent(path)}`,
      token ? { token } : {},
    ),

  providers: (): Promise<Providers> => call('/api/v1/auth/providers'),
  signInWithGitHub: (code: string, redirectUri: string): Promise<{ token: string; user: User }> =>
    call('/api/v1/auth/github', { method: 'POST', body: { code, redirectUri } }),
  /** Page of the directory of the company where the person signs in. */
  startWithCompany: (body: {
    state: string;
    nonce: string;
    challenge: string;
    another?: boolean;
  }): Promise<{ url: string }> => call('/api/v1/auth/company/start', { method: 'POST', body }),
  signInWithCompany: (body: {
    code: string;
    verifier: string;
    nonce: string;
  }): Promise<{ token: string; user: User }> => call('/api/v1/auth/company', { method: 'POST', body }),
  /** Page of Google or Microsoft where the person signs in with their work account. */
  startWithWork: (
    provider: WorkProvider,
    body: { state: string; nonce: string; challenge: string },
  ): Promise<{ url: string }> => call(`/api/v1/auth/work/${provider}/start`, { method: 'POST', body }),
  signInWithWork: (
    provider: WorkProvider,
    body: { code: string; verifier: string; nonce: string },
  ): Promise<{ token: string; user: User }> =>
    call(`/api/v1/auth/work/${provider}`, { method: 'POST', body }),
  /** Signs in the computer that shows this code. */
  activate: (token: string, code: string): Promise<unknown> =>
    call('/api/v1/auth/device/answer', { method: 'POST', token, body: { code, agree: true } }),
  signOut: (token: string): Promise<unknown> => call('/api/v1/auth/logout', { method: 'POST', token }),
  me: (token: string): Promise<User> => call('/api/v1/me', { token }),
  /** Deletes the account of the session; its packages too when `deletePackages` is true. */
  deleteAccount: (
    token: string,
    deletePackages: boolean,
  ): Promise<{ ok: true; deletedPackages: number; keptPackages: number }> =>
    call(`/api/v1/me${deletePackages ? '?deletePackages=true' : ''}`, { method: 'DELETE', token }),
  myPackages: (token: string, lang?: string): Promise<{ items: PackageItem[] }> =>
    call(`/api/v1/me/packages${lang && lang !== 'en' ? `?lang=${lang}` : ''}`, { token }),
  myRepositories: (token: string): Promise<{ items: Repository[] }> =>
    call('/api/v1/me/github/repositories', { token }),

  preview: (token: string, body: { source: string; name?: string; tools?: Tool[] }): Promise<Preview> =>
    call('/api/v1/packages', { method: 'POST', token, body: { ...body, dryRun: true }, timeoutMs: 120_000 }),
  publish: (
    token: string,
    body: { source: string; name?: string; tools?: Tool[]; tags?: string[] },
  ): Promise<{ package: PackageItem }> =>
    call('/api/v1/packages', { method: 'POST', token, body, timeoutMs: 120_000 }),
  edit: (
    token: string,
    id: number,
    body: { description?: string | null; tags?: string[]; tools?: Tool[] | null; featured?: boolean },
  ): Promise<PackageItem> => call(`/api/v1/packages/${id}`, { method: 'PATCH', token, body }),
  /** `acceptRepository`: the repository now at the address is the right one (catalog team). */
  refresh: (token: string, id: number, acceptRepository = false): Promise<{ package: PackageItem }> =>
    call(`/api/v1/packages/${id}/refresh`, {
      method: 'POST',
      token,
      timeoutMs: 120_000,
      ...(acceptRepository ? { body: { acceptRepository } } : {}),
    }),
  remove: (token: string, id: number): Promise<unknown> =>
    call(`/api/v1/packages/${id}`, { method: 'DELETE', token }),
  /** Clear names, by language of the site. */
  titles: (id: number, token?: string): Promise<Partial<Record<Locale, string>>> =>
    call(`/api/v1/packages/${id}/titles`, token ? { token } : {}),
  /** Replaces the clear names of the languages given; `null` removes one. */
  setTitles: (token: string, id: number, titles: Partial<Record<Locale, string | null>>): Promise<unknown> =>
    call(`/api/v1/packages/${id}/titles`, { method: 'PUT', token, body: titles }),
  descriptions: (
    id: number,
    token?: string,
  ): Promise<{ original: string | null; items: DescriptionTranslation[] }> =>
    call(`/api/v1/packages/${id}/descriptions`, token ? { token } : {}),
  setDescription: (
    token: string,
    id: number,
    language: DescriptionTranslation['language'],
    text: string,
  ): Promise<DescriptionTranslation> =>
    call(`/api/v1/packages/${id}/descriptions/${language}`, { method: 'PUT', token, body: { text } }),
  removeDescription: (
    token: string,
    id: number,
    language: DescriptionTranslation['language'],
  ): Promise<unknown> => call(`/api/v1/packages/${id}/descriptions/${language}`, { method: 'DELETE', token }),
  /** Takes over a package listed by someone else, as a maintainer of its repository. */
  claim: (
    token: string,
    id: number,
    body: { repository?: boolean; dryRun?: boolean },
  ): Promise<{
    dryRun: boolean;
    packages: PackageItem[];
    kept: Array<{ id: number; name: string; owner: PackageItem['owner'] }>;
  }> => call(`/api/v1/packages/${id}/claim`, { method: 'POST', token, body }),

  report: (
    token: string,
    id: number,
    body: { reason: Report['reason']; details: string },
  ): Promise<unknown> => call(`/api/v1/packages/${id}/reports`, { method: 'POST', token, body }),
  reports: (token: string): Promise<{ items: Report[] }> => call('/api/v1/reports', { token }),
  visits: (token: string, days: number): Promise<Visits> => call(`/api/v1/visits?days=${days}`, { token }),
  dismissReport: (token: string, id: number): Promise<unknown> =>
    call(`/api/v1/reports/${id}/dismiss`, { method: 'POST', token }),
  /** With `warn`, `ahub audit` advises the people who installed it to remove it. */
  takeDown: (token: string, id: number, reason: string, warn: boolean): Promise<unknown> =>
    call(`/api/v1/packages/${id}/remove`, { method: 'POST', token, body: { reason, warn } }),
  restore: (token: string, id: number): Promise<unknown> =>
    call(`/api/v1/packages/${id}/restore`, { method: 'POST', token }),

  reviews: (id: number, page = 1, token?: string): Promise<ReviewPage> =>
    call(`/api/v1/packages/${id}/reviews?page=${page}`, token ? { token } : {}),
  saveReview: (token: string, id: number, body: { rating: number; body: string }): Promise<Review> =>
    call(`/api/v1/packages/${id}/reviews/mine`, { method: 'PUT', token, body }),
  deleteReview: (token: string, id: number): Promise<unknown> =>
    call(`/api/v1/packages/${id}/reviews/mine`, { method: 'DELETE', token }),
  reportReview: (
    token: string,
    reviewId: number,
    body: { reason: Report['reason']; details: string },
  ): Promise<unknown> => call(`/api/v1/reviews/${reviewId}/reports`, { method: 'POST', token, body }),
  setReviewHidden: (token: string, reviewId: number, hidden: boolean): Promise<Review> =>
    call(`/api/v1/reviews/${reviewId}`, { method: 'PATCH', token, body: { hidden } }),

  wishes: (lang: string): Promise<{ items: Wish[] }> =>
    call(`/api/v1/wishes${lang === 'en' ? '' : `?lang=${lang}`}`),
  allWishes: (token: string): Promise<{ items: TeamWish[] }> => call('/api/v1/wishes/all', { token }),
  /** Shows it to everybody, with the packages that answer it. */
  showWish: (token: string, id: number, body: { words: string; packages: string[] }): Promise<TeamWish> =>
    call(`/api/v1/wishes/${id}`, { method: 'PUT', token, body }),
  eraseWish: (token: string, id: number): Promise<unknown> =>
    call(`/api/v1/wishes/${id}`, { method: 'DELETE', token }),

  collections: (): Promise<{ items: Collection[] }> => call('/api/v1/collections'),
  collection: (slug: string, token?: string): Promise<CollectionDetail> =>
    call(`/api/v1/collections/${encodeURIComponent(slug)}`, token ? { token } : {}),
  saveCollection: (token: string, slug: string, body: CollectionInput): Promise<CollectionDetail> =>
    call(`/api/v1/collections/${encodeURIComponent(slug)}`, { method: 'PUT', token, body }),
  deleteCollection: (token: string, slug: string): Promise<unknown> =>
    call(`/api/v1/collections/${encodeURIComponent(slug)}`, { method: 'DELETE', token }),
};

/** Where the repositories of a company are: a GitLab, bitbucket.org, or a Bitbucket of their own. */
/** Hosts read with a key that a person makes there. GitHub is read through an app instead. */
export const KEY_HOSTS = ['gitlab', 'bitbucket', 'bitbucket-server'] as const;
export type KeyHost = (typeof KEY_HOSTS)[number];
export type HostKind = 'github' | KeyHost;
export type SpaceRole = 'admin' | 'member';

export interface SpaceTeamRef {
  id: number;
  name: string;
}
export interface SpaceTeam extends SpaceTeamRef {
  memberCount: number;
  /** Shown to this team in particular, besides what everyone sees. */
  extensionCount: number;
  /** The group of the directory of the company that this team is: nobody chooses its people here. */
  group?: string | null;
}
/** The administrators see everything; `teams`: the people of these teams too. */
export interface SpaceAudience {
  who: 'admins' | 'teams' | 'everyone';
  teams: SpaceTeamRef[];
}
export interface SpaceAudienceChoice {
  who: SpaceAudience['who'];
  /** Empty unless `who` is `teams`. */
  teams: number[];
}

/** What the people of a space can install from the public catalog. */
export const CATALOG_RULES = ['everything', 'accepted', 'nothing'] as const;
export type CatalogRule = (typeof CATALOG_RULES)[number];
export interface AcceptedPackage {
  id: number;
  name: string;
  title: string | null;
  description: string | null;
  source: string;
  tools: Tool[];
}
export interface SpacePublicCatalog {
  /** The rule for the person signed in. */
  rule: CatalogRule;
  /** Told to the administrators only, like the teams (null: like the space). */
  space: CatalogRule | null;
  teams: Array<SpaceTeamRef & { rule: CatalogRule | null }> | null;
  accepted: AcceptedPackage[];
}

export interface Space {
  slug: string;
  name: string;
  /** Role of the person signed in. */
  role: SpaceRole;
  /** Teams of the person signed in. */
  teams: SpaceTeamRef[];
  extensionCount: number;
  memberCount: number;
  /** What this person can install from the public catalog. */
  publicCatalog: CatalogRule;
  /** The space of the company that installed this site: its people and their roles come from its directory. */
  company?: boolean;
  /** The company whose people join by themselves. Told to the administrators only. */
  door?: { company: string; yours: boolean } | null;
  createdAt: string;
}

export interface SpaceSource {
  id: number;
  kind: HostKind;
  url: string;
  path: string;
  /** Null when the host does not say what the key allows. */
  keyCanWrite: boolean | null;
  keyExpiresAt: string | null;
  /** On GitHub, the person by whose rights the repositories are read. */
  githubLogin: string | null;
  /** Who sees at once the extensions found from now on. */
  newAudience: SpaceAudience;
  reading: boolean;
  problem: string | null;
  truncated: boolean;
  readAt: string | null;
  repositories: Array<{
    path: string;
    url: string;
    extensionCount: number;
    problem: string | null;
    unread: Array<{ folder: string; reason: 'too-large' | 'unreadable' }>;
    truncated: boolean;
    readAt: string | null;
  }>;
}

/** GitHub, as seen by an administrator of a space. */
export interface SpaceGitHub {
  clientId: string;
  authorizeUrl: string;
  /** Null until GitHub has said who this is. */
  login: string | null;
  installUrl: string | null;
  accounts: Array<{
    installation: number;
    login: string;
    /** Linked as a whole, by the rights of the person who did it: some of these may not be. */
    linked: boolean;
    suspended: boolean;
    truncated: boolean;
    /** Only those that this person administers. */
    repositories: Array<{ id: number; path: string; linked: boolean }>;
  }>;
}

export interface SpaceExtension {
  id: number;
  name: string;
  description: string | null;
  version: string | null;
  license: string | null;
  tools: Tool[];
  nativePlugin: boolean;
  contents: ContentCounts;
  scan: 'clean' | 'warnings' | 'blocked';
  /** Told to the administrators only. */
  audience: SpaceAudience | null;
  repository: { path: string; url: string };
  folder: string;
  url: string;
  /** What `ahub add` takes. */
  reference: string;
  foundAt: string;
  changedAt: string;
}

export interface SpaceExtensionDetail extends Omit<SpaceExtension, 'contents'> {
  contents: Contents;
  scripts: string[];
  files: Array<{ path: string; size: number }>;
  findings: Finding[];
  commit: string | null;
}

export interface SpaceMember extends Owner {
  userId: number;
  role: SpaceRole;
  joinedAt: string;
  /** Told to the administrators only. */
  teams: SpaceTeamRef[] | null;
  /** What the directory of the company says, and when it last did. Told to the administrators only. */
  email?: string | null;
  /** False for an address that the administrator of any company could have written. */
  emailChecked?: boolean;
  /** The company of their work account, in words. */
  work?: string | null;
  seenAt?: string | null;
}

export interface SpaceInvitation {
  id: number;
  role: SpaceRole;
  note: string | null;
  /** The only GitHub account that can use it. */
  login: string | null;
  /** The address of the only work account that can use it. */
  email?: string | null;
  teams: SpaceTeamRef[];
  invitedBy: string | null;
  createdAt: string;
  expiresAt: string;
}

const inSpace = (slug: string, rest = ''): string => `/api/v1/spaces/${encodeURIComponent(slug)}${rest}`;

/** Private spaces of companies: always with the session of the visitor, so never kept by the site. */
export const spacesApi = {
  /** `open`: those that the person can join, because they are open to their company. */
  list: (
    token: string,
  ): Promise<{ items: Space[]; canCreate: boolean; open?: Array<Pick<Space, 'slug' | 'name'>> }> =>
    call('/api/v1/spaces', { token }),
  create: (token: string, name: string): Promise<Space> =>
    call('/api/v1/spaces', { method: 'POST', token, body: { name } }),
  get: (token: string, slug: string): Promise<Space> => call(inSpace(slug), { token }),
  rename: (token: string, slug: string, name: string): Promise<Space> =>
    call(inSpace(slug), { method: 'PATCH', token, body: { name } }),
  remove: (token: string, slug: string): Promise<unknown> => call(inSpace(slug), { method: 'DELETE', token }),
  /** Lets the people of the company of this administrator join by themselves, or no longer. */
  setDoor: (token: string, slug: string, open: boolean): Promise<Space> =>
    call(inSpace(slug, '/door'), { method: 'PUT', token, body: { open } }),
  joinOpen: (token: string, slug: string): Promise<Space> =>
    call(inSpace(slug, '/join'), { method: 'POST', token }),

  /** `as`: what this person sees (for the administrators). */
  extensions: (token: string, slug: string, as?: number): Promise<{ items: SpaceExtension[] }> =>
    call(inSpace(slug, `/extensions${as === undefined ? '' : `?as=${as}`}`), { token }),
  extension: (token: string, slug: string, id: number): Promise<SpaceExtensionDetail> =>
    call(inSpace(slug, `/extensions/${id}`), { token }),
  /** `blocked`: among them, those that stay hidden because the security check blocks them. */
  show: (
    token: string,
    slug: string,
    ids: number[],
    audience: SpaceAudienceChoice,
  ): Promise<{ changed: number; blocked: number }> =>
    call(inSpace(slug, '/extensions'), { method: 'PATCH', token, body: { ids, audience } }),

  /** `as`: what this person can install (for the administrators). */
  publicCatalog: (token: string, slug: string, lang: string, as?: number): Promise<SpacePublicCatalog> =>
    call(inSpace(slug, `/catalog?lang=${lang}${as === undefined ? '' : `&as=${as}`}`), { token }),
  changePublicCatalog: (
    token: string,
    slug: string,
    body: {
      rule?: CatalogRule;
      teams?: Array<{ id: number; rule: CatalogRule | null }>;
      accept?: number[];
      remove?: number[];
    },
  ): Promise<SpacePublicCatalog> => call(inSpace(slug, '/catalog'), { method: 'PATCH', token, body }),

  sources: (token: string, slug: string): Promise<{ items: SpaceSource[]; github: boolean }> =>
    call(inSpace(slug, '/sources'), { token }),
  /** The key is tried on its host before it is kept. */
  link: (
    token: string,
    slug: string,
    body: { kind: KeyHost; address: string; key: string; newAudience: SpaceAudienceChoice },
  ): Promise<SpaceSource> =>
    call(inSpace(slug, '/sources'), { method: 'POST', token, body, timeoutMs: 120_000 }),
  changeSource: (
    token: string,
    slug: string,
    id: number,
    body: { key?: string; relink?: true; newAudience?: SpaceAudienceChoice },
  ): Promise<SpaceSource> =>
    call(inSpace(slug, `/sources/${id}`), { method: 'PATCH', token, body, timeoutMs: 120_000 }),
  readSource: (token: string, slug: string, id: number): Promise<SpaceSource> =>
    call(inSpace(slug, `/sources/${id}/read`), { method: 'POST', token }),
  unlink: (token: string, slug: string, id: number): Promise<unknown> =>
    call(inSpace(slug, `/sources/${id}`), { method: 'DELETE', token }),

  github: (token: string, slug: string): Promise<SpaceGitHub> =>
    call(inSpace(slug, '/github'), { token, timeoutMs: 60_000 }),
  signInWithGitHub: (
    token: string,
    slug: string,
    body: { code: string; verifier: string; redirectUri: string },
  ): Promise<{ login: string }> =>
    call(inSpace(slug, '/github/sign-in'), { method: 'POST', token, body, timeoutMs: 60_000 }),
  linkGitHub: (
    token: string,
    slug: string,
    body: { installation: number; repositories?: number[]; newAudience: SpaceAudienceChoice },
  ): Promise<{ items: SpaceSource[] }> =>
    call(inSpace(slug, '/github'), { method: 'POST', token, body, timeoutMs: 120_000 }),

  members: (token: string, slug: string): Promise<{ items: SpaceMember[] }> =>
    call(inSpace(slug, '/members'), { token }),
  setRole: (token: string, slug: string, userId: number, role: SpaceRole): Promise<unknown> =>
    call(inSpace(slug, `/members/${userId}`), { method: 'PATCH', token, body: { role } }),
  removeMember: (token: string, slug: string, userId: number): Promise<unknown> =>
    call(inSpace(slug, `/members/${userId}`), { method: 'DELETE', token }),

  teams: (token: string, slug: string): Promise<{ items: SpaceTeam[] }> =>
    call(inSpace(slug, '/teams'), { token }),
  createTeam: (token: string, slug: string, name: string, group?: string): Promise<SpaceTeam> =>
    call(inSpace(slug, '/teams'), { method: 'POST', token, body: { name, ...(group ? { group } : {}) } }),
  /** Groups of the directory of the company that the people who signed in are in. */
  groups: (token: string, slug: string): Promise<{ items: Array<{ name: string; memberCount: number }> }> =>
    call(inSpace(slug, '/groups'), { token }),
  changeTeam: (
    token: string,
    slug: string,
    id: number,
    body: { name?: string; group?: string | null; add?: number[]; remove?: number[] },
  ): Promise<SpaceTeam> => call(inSpace(slug, `/teams/${id}`), { method: 'PATCH', token, body }),
  deleteTeam: (token: string, slug: string, id: number): Promise<unknown> =>
    call(inSpace(slug, `/teams/${id}`), { method: 'DELETE', token }),

  invitations: (token: string, slug: string): Promise<{ items: SpaceInvitation[] }> =>
    call(inSpace(slug, '/invitations'), { token }),
  invite: (
    token: string,
    slug: string,
    body: { role: SpaceRole; note?: string; login?: string; email?: string; teams?: number[] },
  ): Promise<SpaceInvitation & { token: string }> =>
    call(inSpace(slug, '/invitations'), { method: 'POST', token, body }),
  withdraw: (token: string, slug: string, id: number): Promise<unknown> =>
    call(inSpace(slug, `/invitations/${id}`), { method: 'DELETE', token }),
  /** What an invitation is for: no need to be signed in to see it. */
  lookAtInvitation: (
    invitation: string,
  ): Promise<
    Pick<SpaceInvitation, 'invitedBy' | 'role' | 'expiresAt'> & {
      space: string;
      reserved: boolean;
      /** The kind of the account it is for. */
      reservedFor?: 'github' | 'work' | null;
    }
  > => call('/api/v1/space-invitations/look', { method: 'POST', body: { token: invitation } }),
  join: (token: string, invitation: string): Promise<Space> =>
    call('/api/v1/space-invitations/accept', { method: 'POST', token, body: { token: invitation } }),
};

let providersCache: { value: Providers; at: number } | undefined;
/** Sign-in methods, asked to the catalog at most once a minute (shown in every page header). */
export async function cachedProviders(now = Date.now()): Promise<Providers | undefined> {
  if (providersCache && now - providersCache.at < 60_000) return providersCache.value;
  try {
    providersCache = { value: await api.providers(), at: now };
    return providersCache.value;
  } catch {
    return providersCache?.value;
  }
}
