import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  AcceptedPackage,
  CatalogRule,
  PackageItem,
  Space,
  SpaceAudience,
  SpaceExtension,
  SpaceExtensionDetail,
  SpaceGitHub,
  SpaceSource,
} from '../src/lib/api.js';
import { invitationIn } from '../src/lib/spaces.js';

/** Runs the built site (dist/) against a fake API that has a private space, in English. */
const ENTRY = fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const KEY = 'glpat-a-reading-key-never-shown';
const INVITATION = 'invitation-token-0123456789abcdef';

const person = (id: number, login: string, name: string) => ({ id, login, name, avatarUrl: null });
const NADIA = person(1, 'nadia', 'Nadia B.');
const HUGO = person(2, 'hugo', 'Hugo M.');
const USERS: Record<string, ReturnType<typeof person>> = {
  'session-nadia': NADIA,
  'session-hugo': HUGO,
  'session-stranger': person(3, 'stranger', 'A stranger'),
};
const SALES = { id: 11, name: 'Sales' };
const EVERYONE: SpaceAudience = { who: 'everyone', teams: [] };
const ADMINS: SpaceAudience = { who: 'admins', teams: [] };
const SPACE: Omit<Space, 'role' | 'teams' | 'publicCatalog'> = {
  slug: 'acme-1234',
  name: 'Acme',
  extensionCount: 2,
  memberCount: 2,
  createdAt: '2026-12-01T10:00:00.000Z',
};
const extension = (id: number, name: string, more: Partial<SpaceExtension> = {}): SpaceExtension => ({
  id,
  name,
  description: `What ${name} does.`,
  version: null,
  license: null,
  tools: ['claude', 'cursor'],
  nativePlugin: false,
  contents: { skills: 1, agents: 0, commands: 0, instructions: 0, hooks: 0, mcpServers: 0 },
  scan: 'clean',
  audience: EVERYONE,
  repository: { path: 'acme/tools', url: 'https://gitlab.example/acme/tools' },
  folder: `skills/${name}`,
  url: `https://gitlab.example/acme/tools/-/tree/HEAD/skills/${name}`,
  reference: `${name}@acme-1234`,
  foundAt: '2026-12-02T10:00:00.000Z',
  changedAt: '2026-12-02T10:00:00.000Z',
  ...more,
});
const EXTENSIONS = [
  extension(1, 'answer-claims'),
  extension(2, 'export-crm', { audience: ADMINS, scan: 'warnings' }),
  extension(3, 'trap', { audience: ADMINS, scan: 'blocked' }),
  extension(4, 'prospect', { audience: { who: 'teams', teams: [SALES] } }),
];
const source = (more: Partial<SpaceSource> = {}): SpaceSource => ({
  id: 7,
  kind: 'gitlab',
  url: 'https://gitlab.example/acme',
  path: 'acme',
  keyCanWrite: false,
  keyExpiresAt: null,
  githubLogin: null,
  newAudience: ADMINS,
  reading: false,
  problem: null,
  truncated: false,
  readAt: '2026-12-02T10:00:00.000Z',
  repositories: [
    {
      path: 'acme/tools',
      url: 'https://gitlab.example/acme/tools',
      extensionCount: 3,
      problem: null,
      unread: [],
      truncated: false,
      readAt: '2026-12-02T10:00:00.000Z',
    },
  ],
  ...more,
});

/** The public catalog, and what the space takes from it. */
const published = (id: number, name: string): PackageItem => ({
  id,
  catalog: 'default',
  name,
  title: `Title of ${name}`,
  source: `public/${name}`,
  repository: `public/${name}`,
  description: `Public ${name}.`,
  license: 'MIT',
  tools: ['claude', 'cursor'],
  tags: [],
  nativePlugin: false,
  latestVersion: 'main',
  status: 'published',
  statusReason: null,
  scan: 'clean',
  contents: { skills: 1, agents: 0, commands: 0, instructions: 0, hooks: 0, mcpServers: 0 },
  owner: null,
  featured: false,
  stars: null,
  rating: { average: null, count: 0 },
  installs: 0,
  installCommand: `ahub add public/${name}`,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
});
const PUBLIC = [published(40, 'pdf'), published(41, 'docx'), published(42, 'xlsx')];
let rule: CatalogRule = 'everything';
let teamRule: CatalogRule | null = null;
let accepted: number[] = [];

/** What Nadia administers on GitHub. */
const GITHUB: SpaceGitHub = {
  clientId: 'Iv23test',
  authorizeUrl: 'https://github.example/login/oauth/authorize',
  login: 'nadia',
  installUrl: 'https://github.example/apps/agenteca/installations/new',
  accounts: [
    {
      installation: 501,
      login: 'acme',
      linked: false,
      suspended: false,
      truncated: false,
      repositories: [
        { id: 91, path: 'acme/sales', linked: false },
        { id: 92, path: 'acme/tools', linked: true },
      ],
    },
  ],
};
const ON_GITHUB = {
  kind: 'github',
  url: 'https://github.example/acme/tools',
  path: 'acme/tools',
  githubLogin: 'hugo',
} as const;

let sources: SpaceSource[] = [];
/** Undefined when the server has no GitHub App. */
let github: SpaceGitHub | undefined;
let teams: Array<typeof SALES & { memberCount: number; extensionCount: number }> = [];
let reserved = false;
let spacesOn = true;
/** Anyone signed in can create a space. The site asks it once a minute: one site for each answer. */
let spacesOpen = false;
/** Requests received by the fake API that change something. */
const writes: Array<{ method: string; path: string; body: unknown }> = [];
let api: Server;
let web: ChildProcess;
let base = '';

function mockApi(): Promise<Server> {
  const server = createServer(async (req, res) => {
    const { pathname: p, searchParams } = new URL(req.url ?? '/', 'http://x');
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const refuse = (status: number, code: string): void => send(status, { error: { code, message: 'no' } });
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const user = USERS[(req.headers.authorization ?? '').replace(/^Bearer /, '')];
    if (req.method !== 'GET' && !p.endsWith('/look')) writes.push({ method: req.method!, path: p, body });
    if (p === '/api/v1/auth/providers')
      return send(200, {
        github: { clientId: 'x', authorizeUrl: 'https://github.example/authorize' },
        password: true,
        spaces: spacesOn,
        spacesOpen,
      });
    if (p === '/api/v1/me')
      return user
        ? send(200, {
            ...user,
            email: 'x',
            role: 'reader',
            spaces: spacesOn && user !== USERS['session-stranger'],
          })
        : refuse(401, 'UNAUTHENTICATED');
    if (p === '/api/v1/space-invitations/look')
      return body.token === INVITATION
        ? send(200, {
            space: 'Acme',
            invitedBy: 'Nadia B.',
            role: 'member',
            reserved,
            expiresAt: '2027-01-02T10:00:00.000Z',
          })
        : refuse(404, 'INVITATION_INVALID');
    if (p === '/api/v1/packages') {
      const q = searchParams.get('q');
      const items = PUBLIC.filter((x) => !q || x.name.includes(q));
      return send(200, { items, total: items.length, page: 1, pageSize: 100 });
    }
    if (p === '/api/v1/collections')
      return send(200, { items: [{ slug: 'office', title: 'Office', description: '', texts: {} }] });
    const pkg = PUBLIC.find(
      (x) => p.startsWith(`/api/v1/packages/${x.id}`) || p === `/api/v1/catalogs/default/packages/${x.name}`,
    );
    if (pkg) {
      const version = { version: 'main', ref: 'main', commit: 'a'.repeat(40), indexedAt: pkg.updatedAt };
      const rest = p.replace(/^\/api\/v1\/(catalogs\/default\/packages\/[^/]+|packages\/\d+)/, '');
      if (rest === '') return send(200, pkg);
      if (rest === '/versions') return send(200, { items: [{ ...version, scan: 'clean' }] });
      if (rest === '/versions/main')
        return send(200, {
          ...version,
          scan: 'clean',
          contents: {
            skills: [{ name: pkg.name, description: '', files: ['SKILL.md'] }],
            agents: [],
            commands: [],
            instructions: [],
            hooks: [],
            mcpServers: [],
          },
          files: [{ path: 'SKILL.md', size: 10 }],
          findings: [],
          dependencies: [],
        });
    }
    if (!p.startsWith('/api/v1/space')) return refuse(404, 'NOT_FOUND');
    if (!user) return refuse(401, 'UNAUTHENTICATED');
    if (!spacesOn) return refuse(404, 'SPACES_OFF');
    if (p === '/api/v1/space-invitations/accept')
      return reserved
        ? refuse(403, 'INVITATION_FOR_ANOTHER')
        : body.token === INVITATION
          ? send(200, { ...SPACE, role: 'member', teams: [] })
          : refuse(404, 'INVITATION_INVALID');

    const role = user === NADIA ? 'admin' : user === HUGO ? 'member' : undefined;
    const publicCatalog = role === 'admin' ? 'everything' : (teamRule ?? rule);
    if (p === '/api/v1/spaces') {
      if (req.method === 'POST') return send(201, { ...SPACE, role: 'admin', teams: [] });
      return send(200, {
        items: role ? [{ ...SPACE, role, teams: [], publicCatalog }] : [],
        canCreate: role === 'admin',
      });
    }
    const rest = /^\/api\/v1\/spaces\/acme-1234(\/.*)?$/.exec(p);
    if (!rest || !role) return refuse(404, 'NOT_FOUND');
    const at = rest[1] ?? '';
    // The server refuses by itself: the site must not count on hiding a button.
    if (role !== 'admin' && /^\/(sources|invitations|teams|github)/.test(at)) return refuse(403, 'FORBIDDEN');
    if (at === '')
      return send(200, { ...SPACE, role, teams: role === 'member' ? teams.slice(0, 1) : [], publicCatalog });
    const as = searchParams.get('as');
    if (as !== null && role !== 'admin') return refuse(403, 'FORBIDDEN');
    if (as !== null && as !== '2') return refuse(404, 'NOT_FOUND');
    const everything = role === 'admin' && as === null;
    if (at === '/catalog') {
      if (req.method === 'PATCH' && role !== 'admin') return refuse(403, 'FORBIDDEN');
      if (body?.accept?.includes(42)) return refuse(404, 'PACKAGE_NOT_FOUND');
      const list = PUBLIC.filter((x) => accepted.includes(x.id)).map(
        ({ id, name, title, description, source, tools }): AcceptedPackage => ({
          ...{ id, name, title: title ?? null, description, source, tools },
        }),
      );
      const theirs = everything ? 'everything' : (teamRule ?? rule);
      return send(200, {
        rule: theirs,
        space: everything ? rule : null,
        teams: everything
          ? teams.map((x) => ({ id: x.id, name: x.name, rule: x.id === 11 ? teamRule : null }))
          : null,
        accepted: everything || theirs === 'accepted' ? list : [],
      });
    }
    const seen = EXTENSIONS.filter((e) => everything || e.audience!.who !== 'admins').map((e) => ({
      ...e,
      audience: role === 'admin' ? e.audience : null,
    }));
    if (at === '/extensions')
      return req.method === 'PATCH'
        ? send(200, { changed: 1, blocked: body.audience.who !== 'admins' && body.ids.includes(3) ? 1 : 0 })
        : send(200, { items: seen });
    const one = seen.find((e) => at === `/extensions/${e.id}`);
    if (one) {
      const detail: SpaceExtensionDetail = {
        ...one,
        contents: {
          skills: [{ name: one.name, description: '', files: ['SKILL.md'] }],
          agents: [],
          commands: [],
          instructions: [],
          hooks: [],
          mcpServers: [],
        },
        scripts: [],
        files: [{ path: 'SKILL.md', size: 120 }],
        findings: [],
        commit: null,
      };
      return send(200, detail);
    }
    if (at === '/teams')
      return req.method !== 'POST'
        ? send(200, { items: teams })
        : body.name === 'Sales'
          ? refuse(409, 'TEAM_EXISTS')
          : send(201, { id: 12, name: body.name, memberCount: 0, extensionCount: 0 });
    if (at === '/teams/11') return send(200, teams[0]);
    if (at === '/sources') {
      if (req.method !== 'POST') return send(200, { items: sources, github: github !== undefined });
      return body.key.includes('writing')
        ? refuse(422, 'KEY_CAN_WRITE')
        : send(201, source({ reading: true }));
    }
    if (at.startsWith('/sources/7')) return send(200, source());
    if (at.startsWith('/github') && !github) return refuse(404, 'GITHUB_OFF');
    if (at === '/github/sign-in')
      return body.code === 'good' ? send(200, { login: 'nadia' }) : refuse(403, 'GITHUB_OTHER_ACCOUNT');
    if (at === '/github')
      return req.method !== 'POST'
        ? send(200, github)
        : body.repositories?.includes(93)
          ? refuse(422, 'NOT_YOURS')
          : send(201, { items: [source(ON_GITHUB)] });
    if (at === '/members')
      return send(200, {
        items: [
          {
            ...NADIA,
            userId: 1,
            role: 'admin',
            joinedAt: '2026-12-01T10:00:00.000Z',
            teams: role === 'admin' ? [] : null,
          },
          {
            ...HUGO,
            userId: 2,
            role: 'member',
            joinedAt: '2026-12-02T10:00:00.000Z',
            teams: role === 'admin' ? teams.slice(0, 1) : null,
          },
        ],
      });
    if (at.startsWith('/members/')) return send(200, { ok: true });
    if (at === '/invitations') {
      const made = {
        id: 4,
        role: body?.role ?? 'member',
        note: body?.note ?? 'Lea Martin',
        login: body?.login ?? null,
        teams: [],
        invitedBy: 'Nadia B.',
        createdAt: '2026-12-26T10:00:00.000Z',
        expiresAt: '2027-01-02T10:00:00.000Z',
      };
      if (body?.role === 'admin' && !body.login) return refuse(400, 'LOGIN_REQUIRED');
      return req.method === 'POST' ? send(201, { ...made, token: INVITATION }) : send(200, { items: [made] });
    }
    return refuse(404, 'NOT_FOUND');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

interface Page {
  status: number;
  html: string;
  doc: Document;
  dom: JSDOM;
  headers: Headers;
}
async function page(
  path: string,
  who?: string,
  form?: Record<string, string | string[]>,
  cookie = '',
): Promise<Page> {
  const headers: Record<string, string> = { 'accept-language': 'en' };
  headers.cookie = [who ? `agenteca_session=session-${who}` : '', cookie].filter(Boolean).join('; ');
  let body: string | undefined;
  if (form) {
    const fields = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) for (const one of [v].flat()) fields.append(k, one);
    body = fields.toString();
    headers['content-type'] = 'application/x-www-form-urlencoded';
    headers.origin = base;
  }
  const res = await fetch(`${base}${path}`, {
    method: form ? 'POST' : 'GET',
    headers,
    body,
    redirect: 'manual',
  });
  const html = await res.text();
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: `${base}${path}` });
  return { status: res.status, html, doc: dom.window.document, dom, headers: res.headers };
}
const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const tabs = (doc: Document) => [...doc.querySelectorAll('.space-head .tabs a')].map(text);
const buttons = (doc: Document) =>
  [...doc.querySelectorAll('main button[name=action]')].map((b) => b.getAttribute('value'));

async function a11y(dom: JSDOM): Promise<string[]> {
  dom.window.eval(axe.source);
  const results = await (dom.window as unknown as { axe: typeof axe }).axe.run(dom.window.document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes[0]?.html.slice(0, 120)})`);
}

async function startSite(): Promise<{ base: string; web: ChildProcess }> {
  const probe = createServer();
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
  const port = (probe.address() as AddressInfo).port;
  await new Promise((r) => probe.close(r));
  const base = `http://127.0.0.1:${port}`;
  const web = spawn(process.execPath, [ENTRY], {
    env: {
      PATH: process.env.PATH,
      HOST: '127.0.0.1',
      PORT: String(port),
      AGENTECA_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
      AGENTECA_SITE_URL: base,
      AGENTECA_CACHE_SECONDS: '0',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${base}/robots.txt`);
      return { base, web };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  web.kill();
  throw new Error('the site does not start');
}

beforeAll(async () => {
  if (!existsSync(ENTRY))
    throw new Error('dist/ missing: run "npm run build" (or "npm test", which does it).');
  api = await mockApi();
  ({ base, web } = await startSite());
});
afterAll(async () => {
  web?.kill();
  await new Promise((r) => api?.close(r));
});
beforeEach(() => {
  writes.length = 0;
  github = undefined;
  sources = [source()];
  teams = [
    { ...SALES, memberCount: 1, extensionCount: 1 },
    { id: 12, name: 'Support', memberCount: 0, extensionCount: 0 },
  ];
  reserved = false;
  spacesOn = true;
  rule = 'everything';
  teamRule = null;
  accepted = [];
});

/** The names of the teams that the visitor is not in. */
const OTHER_TEAMS = /Sales|Support/;
const PAGES = [
  '',
  '/public-catalog',
  '/repositories',
  '/people',
  '/teams',
  '/teams/11',
  '/settings',
  '/extensions/1',
].map((p) => `/spaces/acme-1234${p}`);

describe('who sees a private space', () => {
  it('ask a visitor to sign in, and come back to the page', async () => {
    for (const path of ['/spaces', ...PAGES]) {
      const { status, headers, html } = await page(path);
      expect(status, path).toBe(303);
      expect(headers.get('location'), path).toContain(encodeURIComponent(path));
      expect(html, path).not.toContain('Acme');
    }
  });

  it('answer the same thing to a stranger as for a space that does not exist', async () => {
    const missing = await page('/spaces/nothing-here', 'stranger');
    expect(missing.status).toBe(404);
    for (const path of PAGES) {
      const { status, html, doc } = await page(path, 'stranger');
      expect(status, path).toBe(404);
      expect(html, path).not.toContain('Acme');
      expect(text(doc.querySelector('h1')), path).toBe(text(missing.doc.querySelector('h1')));
    }
  });

  it('show a member the catalog, without what administrators do', async () => {
    const { doc, html } = await page('/spaces/acme-1234', 'hugo');
    expect(tabs(doc)).toEqual(['Catalog', 'People']);
    expect(html).toContain('answer-claims');
    expect(html).not.toContain('export-crm');
    expect(html).not.toContain('trap');
    expect(buttons(doc)).toEqual([]);
    // Nor who else sees an extension, nor the teams they are not in.
    expect(html).toContain('prospect');
    expect(html).not.toContain('Who sees it');
    expect(html).not.toMatch(OTHER_TEAMS);
    for (const p of ['public-catalog', 'repositories', 'teams', 'teams/11', 'settings']) {
      const { status, headers } = await page(`/spaces/acme-1234/${p}`, 'hugo');
      expect([status, headers.get('location')]).toEqual([303, '/spaces/acme-1234']);
    }
    expect((await page('/spaces/acme-1234/extensions/2', 'hugo')).status).toBe(404);
    const people = await page('/spaces/acme-1234/people', 'hugo');
    expect(buttons(people.doc)).toEqual(['leave']);
    expect(people.html).not.toContain('Lea Martin');
    expect(text(people.doc.querySelector('main'))).toContain('Your teams: Sales.');
    expect(people.html).not.toMatch(/Support/);
    // Looking as someone else is for the administrators.
    const as = await page('/spaces/acme-1234?as=1', 'hugo');
    expect(as.html).not.toContain('This is what');
    expect(as.html).not.toContain('export-crm');
  });

  it('keep these pages out of search engines and of shared caches', async () => {
    for (const path of ['/spaces', '/join', ...PAGES]) {
      const { doc, headers } = await page(path, 'nadia');
      expect(headers.get('cache-control'), path).toMatch(/private|no-store/);
      expect(doc.querySelector('meta[name=robots]')?.getAttribute('content'), path).toContain('noindex');
    }
    const robots = await (await fetch(`${base}/robots.txt`)).text();
    expect(robots).toContain('Disallow: /spaces/');
    expect(robots).toContain('Disallow: /join');
  });

  it('do not speak of spaces when the server has none', async () => {
    spacesOn = false;
    expect((await page('/spaces', 'nadia')).status).toBe(404);
    expect((await page('/', 'nadia')).html).not.toContain('href="/spaces"');
  });

  it('are in the menu of those who have one, not of the others', async () => {
    for (const path of ['.views', '.site-footer'])
      expect((await page('/', 'hugo')).doc.querySelector(`${path} a[href="/spaces"]`), path).not.toBeNull();
    for (const who of [undefined, 'stranger'])
      expect((await page('/', who)).html, who).not.toContain('href="/spaces"');
  });
});

describe('when anyone can create a private space', () => {
  let first: string;
  let open: ChildProcess;
  beforeAll(async () => {
    first = base;
    spacesOpen = true;
    ({ base, web: open } = await startSite());
  });
  afterAll(() => {
    open?.kill();
    base = first;
    spacesOpen = false;
  });

  it('a visitor finds the page in the menu, and reads what it is before signing in', async () => {
    const home = await page('/');
    const side = (d: Document) => text(d.querySelector('.views a[aria-current]'));
    expect([...home.doc.querySelectorAll('.views a')].map(text)).toEqual(['Public', 'Tech', 'Company']);
    expect(side(home.doc)).toBe('Public');
    const { status, doc, dom } = await page('/spaces');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('The skills of your company, for your teams');
    // The examples of the professions are on this side, those of everyday life on the other.
    expect(text(doc.querySelector('#jobs-title'))).toBe('Find the skill your team is missing');
    expect([...doc.querySelectorAll('.space-jobs [role="tab"]')].map(text)).toEqual([
      'Legal',
      'Marketing',
      'Data',
      'HR',
      'Development',
    ]);
    expect(doc.querySelector('.space-jobs a.button')!.getAttribute('href')).toBe('/collections');
    // The side of the companies has neither the links nor the search of the public catalog in its bar.
    expect(side(doc)).toBe('Company');
    expect(doc.querySelector('.site-nav, .mini-search')).toBeNull();
    expect(doc.querySelector('.space-hero .button')!.getAttribute('href')).toBe(
      '/auth/sign-in?next=%2Fspaces',
    );
    expect(doc.querySelector('form[method=post]')).toBeNull();
    // Search engines read this page, and none of those behind it.
    expect(doc.querySelector('meta[name=robots]')).toBeNull();
    expect(await (await fetch(`${base}/sitemap.xml`)).text()).toContain(`<loc>${base}/spaces</loc>`);
    expect(await a11y(dom)).toEqual([]);
  });

  it('the link to this page shows a picture of its own, in each language', async () => {
    const picture = (d: Document) => d.querySelector('meta[property="og:image"]')!.getAttribute('content');
    expect(picture((await page('/spaces')).doc)).toBe(`${base}/preview/en/spaces.jpg`);
    // What someone sees once signed in is never on a picture.
    expect(picture((await page('/spaces', 'hugo')).doc)).toBe(`${base}/preview/en/site.jpg`);
    const seen = new Set<string>();
    for (const locale of ['en', 'fr', 'es', 'zh', 'hi']) {
      const res = await fetch(`${base}/preview/${locale}/spaces.jpg`);
      expect([res.status, res.headers.get('content-type')], locale).toEqual([200, 'image/jpeg']);
      seen.add(Buffer.from(await res.arrayBuffer()).toString('base64'));
    }
    expect(seen.size).toBe(5);
  });

  it('the terms of use say who answers for a space and for the data of its people', async () => {
    const { doc, dom } = await page('/terms');
    const section = doc.querySelector('section[aria-labelledby=spaces]')!;
    expect(text(section)).toContain('must have the right to');
    expect(text(section)).toContain('Agenteca acts on its instructions');
    expect(section.querySelector('a[href="/privacy#spaces"]')).not.toBeNull();
    expect(section.querySelector('a[href="https://github.com/Agenteca/agenteca-ee"]')).not.toBeNull();
    expect(await a11y(dom)).toEqual([]);
  });

  it('the pages of a space still ask to sign in, and nothing is created without an account', async () => {
    for (const path of PAGES) expect((await page(path)).status, path).toBe(303);
    const sent = await fetch(`${base}/spaces`, {
      method: 'POST',
      redirect: 'manual',
      headers: { origin: base, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=Acme',
    });
    expect(sent.status).toBe(303);
    expect(sent.headers.get('location')).toContain('/auth/sign-in');
    expect(writes).toEqual([]);
  });

  it('someone signed in sees their spaces, not the presentation', async () => {
    const { doc } = await page('/spaces', 'nadia');
    expect(text(doc.querySelector('h1'))).toBe('Private spaces');
    expect(doc.querySelector('meta[name=robots]')?.getAttribute('content')).toContain('noindex');
  });
});

describe('installing', () => {
  const install = (doc: Document) => doc.querySelector('[data-install-open]');

  it('an extension of the space is offered in every way to those who see it', async () => {
    const { doc, html } = await page('/spaces/acme-1234/extensions/1', 'hugo');
    expect(install(doc)).not.toBeNull();
    expect(text(doc.body)).toContain('ahub add answer-claims@acme-1234');
    const links = [...doc.querySelectorAll('[data-install-dialog] a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('agenteca://open?package=answer-claims%40acme-1234');
    expect(links).toContain('vscode://agenteca.agenteca/open?package=answer-claims%40acme-1234');
    expect(html).toContain('Sign in to your space');
    // Nobody installs what the security check blocks, not even its administrators.
    const trap = await page('/spaces/acme-1234/extensions/3', 'nadia');
    expect(install(trap.doc)).toBeNull();
    expect(text(trap.doc.body)).not.toContain('ahub add');
    expect(text(trap.doc.querySelector('.notice'))).toContain('Nobody can install it');
  });

  it('from the public catalog follows the choice of the space', async () => {
    rule = 'accepted';
    accepted = [40];
    expect(install((await page('/packages/pdf', 'hugo')).doc)).not.toBeNull();
    const refused = await page('/packages/docx', 'hugo');
    expect(install(refused.doc)).toBeNull();
    expect(text(refused.doc.body)).not.toContain('ahub add');
    expect(text(refused.doc.querySelector('.install-none'))).toContain('“Acme” chose the extensions');
    // The others are not concerned: visitors, people of no space, administrators.
    for (const who of [undefined, 'stranger', 'nadia'])
      expect(install((await page('/packages/docx', who)).doc), who).not.toBeNull();
    // Several at once: those that are not accepted have to be taken off first.
    const several = await page('/selection?p=40-41', 'hugo');
    expect(text(several.doc.body)).not.toContain('ahub add');
    expect(text(several.doc.querySelector('.selection-side'))).toContain('does not accept 1 of these');
    expect(several.doc.querySelector('.selection-side a.button')?.getAttribute('href')).toBe(
      '/selection?p=40',
    );
    expect(text((await page('/selection?p=40', 'hugo')).doc.body)).toContain('ahub add public/pdf');
    expect(text((await page('/selection?p=40-41')).doc.body)).toContain('ahub add public/pdf public/docx');
    rule = 'nothing';
    const none = await page('/packages/pdf', 'hugo');
    expect(install(none.doc)).toBeNull();
    expect(text(none.doc.querySelector('.install-none'))).toContain('nothing is installed');
  });

  it('tells a member what is accepted, without what administrators do', async () => {
    const at = '/spaces/acme-1234/public-catalog';
    rule = 'accepted';
    accepted = [40];
    const { doc, html } = await page(at, 'hugo');
    expect(tabs(doc)).toEqual(['Catalog', 'Public catalog', 'People']);
    expect([...doc.querySelectorAll('.space-title')].map(text)).toEqual(['Title of pdf']);
    expect([buttons(doc), doc.querySelectorAll('main form').length]).toEqual([[], 0]);
    expect(html).not.toMatch(OTHER_TEAMS);
    await page(at, 'hugo', { action: 'rule', rule: 'everything' });
    expect(writes).toEqual([]);
    rule = 'nothing';
    const none = await page(at, 'hugo');
    expect(text(none.doc.querySelector('.space-lead'))).toContain('nothing can be installed');
  });
});

describe('the administrator of a space', () => {
  it('create one, then link its repositories', async () => {
    const { status, headers } = await page('/spaces', 'nadia', { name: ' Acme ' });
    expect([status, headers.get('location')]).toEqual([303, '/spaces/acme-1234/repositories?done=created']);
    expect(writes).toEqual([{ method: 'POST', path: '/api/v1/spaces', body: { name: 'Acme' } }]);
  });

  it('see who sees each extension, and choose', async () => {
    const { doc } = await page('/spaces/acme-1234', 'nadia');
    expect(tabs(doc)).toEqual([
      'Catalog',
      'Git repositories',
      'Public catalog',
      'People',
      'Teams',
      'Settings',
    ]);
    expect([...doc.querySelectorAll('td.who')].map(text)).toEqual([
      'Everyone in the space',
      'Only the administrators Points to check',
      'Nobody Blocked by the security check',
      'Sales',
    ]);
    // Nothing is chosen in advance.
    expect(doc.querySelectorAll('input[name=who]')).toHaveLength(3);
    expect(doc.querySelectorAll('.space-who input:checked')).toHaveLength(0);
    const some = await page('/spaces/acme-1234', 'nadia', {
      ids: ['2', '3'],
      action: 'show',
      who: 'teams',
      teams: ['11', '12'],
    });
    expect(writes).toEqual([
      {
        method: 'PATCH',
        path: '/api/v1/spaces/acme-1234/extensions',
        body: { ids: [2, 3], audience: { who: 'teams', teams: [11, 12] } },
      },
    ]);
    // Never told that everyone sees what the security check blocks.
    expect(some.headers.get('location')).toBe('/spaces/acme-1234?done=teams-some');
    const none = await page('/spaces/acme-1234', 'nadia', {
      ids: ['3'],
      action: 'show',
      who: 'everyone',
      teams: ['11'],
    });
    const told = await page(none.headers.get('location')!, 'nadia');
    expect(text(told.doc.querySelector('[role=alert]'))).toContain('nobody sees it');
    // The teams left ticked under another choice do not count.
    expect(writes[1]!.body).toEqual({ ids: [3], audience: { who: 'everyone', teams: [] } });
  });

  it('is told when the choice of who sees is not finished, and nothing changes', async () => {
    const unfinished: Array<Record<string, string>> = [
      {},
      { who: 'teams' },
      { who: 'anything' },
      { teams: '11' },
    ];
    for (const choice of unfinished) {
      const { doc } = await page('/spaces/acme-1234', 'nadia', { ids: ['2'], action: 'show', ...choice });
      expect(text(doc.querySelector('[role=alert]'))).toContain('Choose who sees them');
      // What was ticked still is.
      expect(doc.querySelector<HTMLInputElement>('input[name=ids]:checked')!.value).toBe('2');
      expect(doc.querySelectorAll('input[value=teams]:checked')).toHaveLength(choice.who === 'teams' ? 1 : 0);
      const one = await page('/spaces/acme-1234/extensions/2', 'nadia', { action: 'show', ...choice });
      expect(text(one.doc.querySelector('[role=alert]'))).toContain('Choose who sees it');
      const share = await page('/spaces/acme-1234/repositories', 'nadia', {
        action: 'share',
        id: '7',
        ...choice,
      });
      expect(share.status).toBe(400);
      expect(text(share.doc.querySelector('[role=alert]'))).toContain('Choose who sees them');
    }
    expect(writes).toEqual([]);
  });

  it('see the catalog as someone else sees it, without changing it from there', async () => {
    const people = await page('/spaces/acme-1234/people', 'nadia');
    expect(people.doc.querySelector('a[href="/spaces/acme-1234?as=2"]')).not.toBeNull();
    const { doc, html } = await page('/spaces/acme-1234?as=2', 'nadia');
    expect(text(doc.querySelector('.notice'))).toContain('This is what Hugo M. sees');
    expect([...doc.querySelectorAll('.space-title')].map(text)).toEqual(['answer-claims', 'prospect']);
    expect(html).not.toContain('export-crm');
    expect(buttons(doc)).toEqual([]);
    // Someone who has just left.
    const gone = await page('/spaces/acme-1234?as=9', 'nadia');
    expect([gone.status, gone.headers.get('location')]).toEqual([303, '/spaces/acme-1234/people']);
  });

  it('choose what people can install from the public catalog, and for a team', async () => {
    const at = '/spaces/acme-1234/public-catalog';
    const open = await page(at, 'nadia');
    expect(tabs(open.doc)).toContain('Public catalog');
    expect(open.doc.querySelector('input[name=rule]:checked')?.getAttribute('value')).toBe('everything');
    expect(text(open.doc.querySelector('main'))).toContain('it does not block other ways');
    const saved = await page(at, 'nadia', {
      action: 'rule',
      rule: 'accepted',
      'team-11': 'nothing',
      'team-12': '',
    });
    expect(saved.headers.get('location')).toBe(`${at}?done=rule`);
    expect(writes).toEqual([
      {
        method: 'PATCH',
        path: '/api/v1/spaces/acme-1234/catalog',
        body: {
          rule: 'accepted',
          teams: [
            { id: 11, rule: 'nothing' },
            { id: 12, rule: null },
          ],
        },
      },
    ]);
    // Not finished: nothing is sent.
    writes.length = 0;
    const missing = await page(at, 'nadia', { action: 'rule', 'team-11': 'nothing' });
    expect(text(missing.doc.querySelector('[role=alert]'))).toBe('Choose what people can install.');
    expect(missing.doc.querySelector('#team-11 option[selected]')?.getAttribute('value')).toBe('nothing');
    expect(writes).toEqual([]);
    // A list that lets nobody install anything is worth a warning.
    rule = 'accepted';
    expect(text((await page(at, 'nadia')).doc.querySelector('.notice.warning'))).toContain(
      'The list is empty',
    );
  });

  it('accept extensions one by one or by pack, and take them back', async () => {
    const at = '/spaces/acme-1234/public-catalog';
    accepted = [41];
    const { doc } = await page(`${at}?q=x`, 'nadia');
    const tables = [...doc.querySelectorAll('.space-table')].map((table) => [
      ...[...table.querySelectorAll('.space-title')].map(text),
      ...[...table.querySelectorAll('input[name=ids]')].map((i) => i.getAttribute('value')),
    ]);
    expect(tables).toEqual([
      ['Title of docx', '41'],
      ['Title of docx', 'Title of xlsx', '42'],
    ]);
    const sent = async (form: Record<string, string | string[]>) => {
      writes.length = 0;
      const { headers, doc } = await page(at, 'nadia', form);
      return [headers.get('location') ?? text(doc.querySelector('[role=alert]')), writes[0]?.body];
    };
    expect(await sent({ action: 'accept', ids: ['40', 'x'] })).toEqual([
      `${at}?done=accepted#accepted`,
      { accept: [40] },
    ]);
    expect(await sent({ action: 'remove', ids: '41' })).toEqual([
      `${at}?done=removed#accepted`,
      { remove: [41] },
    ]);
    expect(await sent({ action: 'accept' })).toEqual(['Tick at least one extension.', undefined]);
    // It has just left the catalog.
    expect((await sent({ action: 'accept', ids: '42' }))[0]).toContain('has just left the public catalog');
    expect((await sent({ action: 'accept-pack', pack: 'office' }))[1]).toEqual({ accept: [40, 41, 42] });
  });

  it('check what someone else can install from the public catalog', async () => {
    const said = async () =>
      text((await page('/spaces/acme-1234?as=2', 'nadia')).doc.querySelector('.notice'));
    expect(await said()).toContain('this person can install everything');
    rule = 'accepted';
    accepted = [40, 41];
    expect(await said()).toContain('can only install the 2 accepted extensions');
    teamRule = 'nothing';
    expect(await said()).toContain('this person cannot install anything');
  });

  it('make teams, and change only what they ticked', async () => {
    const made = await page('/spaces/acme-1234/teams', 'nadia', { name: ' Finance ' });
    expect(made.headers.get('location')).toBe('/spaces/acme-1234/teams/12?done=created');
    const twice = await page('/spaces/acme-1234/teams', 'nadia', { name: 'Sales' });
    expect(text(twice.doc.querySelector('[role=alert]'))).toContain('already has a team with this name');

    const { doc } = await page('/spaces/acme-1234/teams/11', 'nadia');
    const ticked = [...doc.querySelectorAll<HTMLInputElement>('input[name=people]:checked')];
    expect(ticked.map((b) => b.value)).toEqual(['2']);
    expect([...doc.querySelectorAll('.space-plain a')].map(text)).toEqual(['prospect']);

    writes.length = 0;
    // Hugo was there and is not ticked any more, Nadia is added; 5, kept, is not mentioned.
    await page('/spaces/acme-1234/teams/11', 'nadia', {
      action: 'people',
      before: ['2', '5'],
      people: ['1', '5'],
    });
    await page('/spaces/acme-1234/teams/11', 'nadia', { action: 'rename', name: 'Field sales' });
    await page('/spaces/acme-1234/teams/11', 'nadia', { action: 'delete' });
    expect(writes.map((w) => [w.method, w.body])).toEqual([
      ['PATCH', { add: [1], remove: [2] }],
      ['PATCH', { name: 'Field sales' }],
    ]);
    await page('/spaces/acme-1234/teams/11', 'nadia', { action: 'delete', confirm: 'yes' });
    expect(writes.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/v1/spaces/acme-1234/teams/11' });
    expect((await page('/spaces/acme-1234/teams/99', 'nadia')).status).toBe(404);
  });

  it('is offered to create a team where there is none yet', async () => {
    teams = [];
    for (const path of ['', '/repositories']) {
      const { doc } = await page(`/spaces/acme-1234${path}`, 'nadia');
      expect(doc.querySelectorAll('.space-who input[value=teams]')).toHaveLength(0);
      expect(doc.querySelector('.space-who a')!.getAttribute('href')).toBe('/spaces/acme-1234/teams');
    }
  });

  it('link repositories, without the key ever coming back', async () => {
    const form = { action: 'link', kind: 'gitlab', address: 'https://gitlab.example/acme', who: 'everyone' };
    const { status, headers } = await page('/spaces/acme-1234/repositories', 'nadia', { ...form, key: KEY });
    expect([status, headers.get('location')]).toEqual([
      303,
      '/spaces/acme-1234/repositories?done=link#content',
    ]);
    expect(writes[0]!.body).toEqual({
      kind: 'gitlab',
      address: form.address,
      key: KEY,
      newAudience: EVERYONE,
    });

    const refused = await page('/spaces/acme-1234/repositories', 'nadia', { ...form, key: `${KEY}-writing` });
    expect(refused.status).toBe(422);
    expect(refused.html).not.toContain(KEY);
    expect(refused.doc.querySelector<HTMLInputElement>('input[name=address]')!.value).toBe(form.address);
    // The reason is next to the form it is about.
    expect(text(refused.doc.querySelector('#link [role=alert], #link + [role=alert]'))).toContain(
      'could change your repositories',
    );
  });

  it('is told what is wrong with a linked address', async () => {
    sources = [source({ problem: 'KEY_REFUSED' })];
    const refused = await page('/spaces/acme-1234/repositories', 'nadia');
    expect(text(refused.doc.querySelector('.space-bad'))).toContain('refuses this key');
    expect(refused.doc.querySelector('#source-7')!.hasAttribute('open')).toBe(true);
    expect(buttons(refused.doc)).not.toContain('read');

    sources = [source({ keyExpiresAt: new Date(Date.now() + 3 * 86_400_000).toISOString() })];
    const soon = await page('/spaces/acme-1234/repositories', 'nadia');
    expect(text(soon.doc.querySelector('.space-bad'))).toContain('stops working on');

    sources = [source({ keyCanWrite: null })];
    expect((await page('/spaces/acme-1234/repositories', 'nadia')).html).toContain(
      'check yourself that it can only read',
    );
  });

  it('go to GitHub with a proof, and only their own browser brings it back', async () => {
    const at = '/spaces/acme-1234/github';
    // Off, the pages do not exist and nothing leads there.
    expect((await page(at, 'nadia')).status).toBe(404);
    expect((await page('/spaces/acme-1234/repositories', 'nadia')).html).not.toContain('value="github"');

    github = { ...GITHUB, login: null, installUrl: null, accounts: [] };
    const list = await page('/spaces/acme-1234/repositories', 'nadia');
    expect(list.doc.querySelector('.by-github a')!.getAttribute('href')).toBe(at);
    const first = await page(at, 'nadia');
    expect(first.doc.querySelector('main .button')!.getAttribute('href')).toBe(`${at}/start`);

    const { status, headers } = await page(`${at}/start`, 'nadia');
    expect(status).toBe(302);
    const to = new URL(headers.get('location')!);
    expect(to.origin + to.pathname).toBe(GITHUB.authorizeUrl);
    const asked = Object.fromEntries(to.searchParams);
    expect(asked).toMatchObject({
      client_id: 'Iv23test',
      redirect_uri: `${base}/spaces/github`,
      code_challenge_method: 'S256',
      login: 'nadia',
    });
    const cookie = headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/spaces/);
    const kept = cookie.split(';')[0]!;
    const { verifier } = JSON.parse(decodeURIComponent(kept.split('=')[1]!)) as { verifier: string };
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(asked.code_challenge);

    const back = async (query: string, with_ = kept, who = 'nadia') =>
      (await page(`/spaces/github?${query}`, who, undefined, with_)).headers.get('location');
    expect(await back(`code=good&state=${asked.state}`)).toBe(at);
    expect(writes).toEqual([
      {
        method: 'POST',
        path: '/api/v1/spaces/acme-1234/github/sign-in',
        body: { code: 'good', verifier, redirectUri: `${base}/spaces/github` },
      },
    ]);
    writes.length = 0;
    // The code of someone else, brought by a link; another state; a refusal.
    expect(await back(`code=good&state=${asked.state}`, '')).toBe('/spaces');
    expect(await back('code=good&state=other')).toBe(`${at}?problem=GITHUB_REFUSED`);
    expect(await back(`error=access_denied&state=${asked.state}`)).toBe(`${at}?problem=denied`);
    expect(writes).toEqual([]);
    expect(await back(`code=other&state=${asked.state}`)).toBe(`${at}?problem=GITHUB_OTHER_ACCOUNT`);
    const told = await page(`${at}?problem=GITHUB_OTHER_ACCOUNT`, 'nadia');
    expect(text(told.doc.querySelector('[role=alert]'))).toContain('another account');

    // Back from an installation: it says nothing by itself, and leads only to a space.
    expect(await back('installation_id=666&setup_action=install&state=acme-1234', '')).toBe(at);
    expect(await back('setup_action=request&state=acme-1234', '')).toBe(`${at}?done=requested`);
    expect(await back('setup_action=install&state=//evil.example', '')).toBe('/spaces');
    expect(writes.map((w) => w.path)).toEqual(['/api/v1/spaces/acme-1234/github/sign-in']);
  });

  it('link the GitHub repositories they choose, and nothing by default', async () => {
    github = GITHUB;
    const at = '/spaces/acme-1234/github';
    const { doc, dom, html } = await page(at, 'nadia');
    expect(await a11y(dom)).toEqual([]);
    expect(html).not.toContain('undefined');
    expect(doc.querySelectorAll('input[name=which]:checked, input[name=repositories]:checked')).toHaveLength(
      0,
    );
    expect(doc.querySelector<HTMLInputElement>('input[value="92"]')!.disabled).toBe(true);
    expect([...doc.querySelectorAll('main a.button')].at(-1)!.getAttribute('href')).toBe(
      `${GITHUB.installUrl}?state=acme-1234`,
    );
    const form = { installation: '501', which: 'some', who: 'admins' };
    const sent = await page(at, 'nadia', { ...form, repositories: ['91'] });
    expect(sent.headers.get('location')).toBe('/spaces/acme-1234/repositories?done=link#content');
    // Ticked first, then changed for all of them: the ticks do not count.
    await page(at, 'nadia', { ...form, which: 'all', repositories: ['91'] });
    expect(writes.map((w) => w.body)).toEqual([
      { installation: 501, repositories: [91], newAudience: ADMINS },
      { installation: 501, newAudience: ADMINS },
    ]);
    writes.length = 0;
    for (const unfinished of [
      form,
      { ...form, which: '' },
      { ...form, repositories: ['91'], who: 'teams' },
    ]) {
      const refused = await page(at, 'nadia', unfinished);
      expect(refused.status).toBe(400);
      expect(refused.doc.querySelector('[role=alert]')).not.toBeNull();
    }
    expect(writes).toEqual([]);
    const refused = await page(at, 'nadia', { ...form, repositories: ['91', '93'] });
    expect(refused.status).toBe(422);
    expect(text(refused.doc.querySelector('[role=alert]'))).toContain('Nothing was linked');
    expect(refused.doc.querySelector<HTMLInputElement>('input[value="91"]')!.checked).toBe(true);

    // Nothing of it for a member, nor for someone else.
    for (const p of [at, `${at}/start`]) {
      expect((await page(p, 'hugo')).headers.get('location')).toMatch(/^\/spaces\/acme-1234/);
      expect((await page(p)).headers.get('location')).toMatch(/^\/auth\/sign-in\?/);
    }
    expect((await page(at, 'stranger')).status).toBe(404);
  });

  it('say what to do when GitHub shows them nothing', async () => {
    const at = '/spaces/acme-1234/github';
    const [acme] = GITHUB.accounts;
    const said = async (accounts: SpaceGitHub['accounts']) => {
      github = { ...GITHUB, accounts };
      return text((await page(at, 'nadia')).doc.querySelector('main'));
    };
    expect(await said([])).toContain('not installed yet');
    expect(await said([{ ...acme!, repositories: [] }])).toContain('invite this person as an administrator');
    expect(await said([{ ...acme!, repositories: [], suspended: true }])).toContain(
      'acme has put Agenteca on hold',
    );
    const linked = acme!.repositories.map((r) => ({ ...r, linked: true }));
    expect(await said([{ ...acme!, linked: true, repositories: linked }])).toContain('are already linked');
    // Linked as a whole by someone else: what this person alone administers can still be, one by one.
    await said([{ ...acme!, linked: true }]);
    const rest = (await page(at, 'nadia')).doc;
    expect([...rest.querySelectorAll('input[name=which]')].map((i) => i.getAttribute('value'))).toEqual([
      'some',
    ]);
    // Several accounts: one is chosen first.
    github = { ...GITHUB, accounts: [acme!, { ...acme!, installation: 502, login: 'acme-labs' }] };
    expect((await page(at, 'nadia')).doc.querySelector('input[name=which]')).toBeNull();
    const chosen = await page(`${at}?account=502`, 'nadia');
    expect(chosen.doc.querySelector<HTMLInputElement>('input[name=installation]')!.value).toBe('502');
  });

  it('take over what was read by the rights of someone who left', async () => {
    github = GITHUB;
    sources = [source({ ...ON_GITHUB, problem: 'PERSON_LOST' })];
    const list = await page('/spaces/acme-1234/repositories', 'nadia');
    expect(text(list.doc.querySelector('.space-bad'))).toContain('hugo no longer administers them');
    expect(list.doc.querySelector('#source-7')!.hasAttribute('open')).toBe(true);
    expect(list.doc.querySelector('#key-7')).toBeNull();
    expect(buttons(list.doc)).not.toContain('read');
    const link = list.doc.querySelector('#source-7 a.button')!.getAttribute('href')!;
    expect(link).toBe('/spaces/acme-1234/github?source=7');
    // To open the page changes nothing: a button does.
    const confirm = await page(link, 'nadia');
    expect(writes).toEqual([]);
    expect(buttons(confirm.doc)).toEqual(['relink']);
    const done = await page(link, 'nadia', { action: 'relink', id: '7' });
    expect(done.headers.get('location')).toBe('/spaces/acme-1234/repositories?done=relink#content');
    expect(writes).toEqual([
      { method: 'PATCH', path: '/api/v1/spaces/acme-1234/sources/7', body: { relink: true } },
    ]);
    // Told at once to the person who has just removed someone.
    const removed = await page('/spaces/acme-1234/people?done=remove', 'nadia');
    expect(text(removed.doc.querySelector('.notice.warning'))).toContain('no longer read');
    sources = [source()];
    expect((await page('/spaces/acme-1234/people?done=remove', 'nadia')).html).not.toContain(
      'Link them again',
    );
  });

  it('is told, before unlinking, that another link can bring the extensions back', async () => {
    const [group, alone] = ['https://github.com/acme', 'https://github.com/acme/sales'].map((url, i) =>
      source({ ...ON_GITHUB, id: 7 + i, url, path: new URL(url).pathname.slice(1) }),
    );
    const said = async (items: unknown[]): Promise<number> => {
      sources = items as typeof sources;
      return (
        (await page('/spaces/acme-1234/repositories', 'nadia')).html.split('it is also part of acme:')
          .length - 1
      );
    };
    expect(await said([group, alone])).toBe(1);
    expect(await said([alone])).toBe(0);
    expect(await said([group])).toBe(0);
    sources = [source()];
  });

  it('invite a person with a link shown once', async () => {
    const made = await page('/spaces/acme-1234/people', 'nadia', {
      action: 'invite',
      note: 'Lea Martin',
      role: 'member',
    });
    expect(text(made.doc.querySelector('#invitation-link'))).toBe(`${base}/join#${INVITATION}`);
    expect(writes[0]!.body).toEqual({ role: 'member', note: 'Lea Martin', teams: [] });
    expect(text(made.doc.querySelector('.space-link'))).toContain('Anyone who has this link can use it');
    const again = await page('/spaces/acme-1234/people', 'nadia');
    expect(again.html).not.toContain(INVITATION);
    // The only administrator cannot leave: the page says so instead of offering it.
    expect(buttons(again.doc)).not.toContain('leave');
    expect(text(again.doc.querySelector('main'))).toContain('You are its only administrator');
  });

  it('reserve an invitation for one GitHub account, however it was copied', async () => {
    for (const login of ['lea-m', ' @lea-m', 'https://github.com/lea-m/']) {
      const made = await page('/spaces/acme-1234/people', 'nadia', {
        action: 'invite',
        role: 'admin',
        login,
        teams: ['11'],
      });
      expect(writes.at(-1)!.body).toEqual({ role: 'admin', login: 'lea-m', teams: [11] });
      expect(text(made.doc.querySelector('.space-link'))).toContain('Only the GitHub account lea-m');
    }
    const refused = await page('/spaces/acme-1234/people', 'nadia', {
      action: 'invite',
      role: 'admin',
      note: 'Lea',
      teams: ['11'],
    });
    expect(refused.status).toBe(400);
    expect(text(refused.doc.querySelector('#invite + [role=alert]'))).toContain('write the account');
    // What was typed is still there.
    expect(refused.doc.querySelector<HTMLInputElement>('#note')!.value).toBe('Lea');
    expect(refused.doc.querySelector<HTMLInputElement>('input[name=role]:checked')!.value).toBe('admin');
    expect(refused.doc.querySelectorAll('input[name=teams]:checked')).toHaveLength(1);
  });

  it('delete the space only after ticking that they understand', async () => {
    await page('/spaces/acme-1234/settings', 'nadia', { action: 'delete' });
    expect(writes).toEqual([]);
  });
});

describe('an invitation', () => {
  it('is found in the whole link or in its end only', () => {
    expect(invitationIn(` https://agenteca.example/join#${INVITATION} `)).toBe(INVITATION);
    expect(invitationIn(INVITATION)).toBe(INVITATION);
    expect(invitationIn('https://agenteca.example/join')).toBeUndefined();
    expect(invitationIn('')).toBeUndefined();
  });

  it('waits in a cookie during the sign-in, then lets the person in', async () => {
    const pasted = await page('/join', undefined, { invitation: `${base}/join#${INVITATION}` });
    expect([pasted.status, pasted.headers.get('location')]).toEqual([303, '/join']);
    const cookie = pasted.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/join/i);
    const kept = cookie.split(';')[0]!;

    const visitor = await page('/join', undefined, undefined, kept);
    expect(text(visitor.doc.querySelector('h1'))).toBe('Join the space “Acme”');
    expect(visitor.html).not.toContain(INVITATION);
    expect(visitor.doc.querySelector('main form a')!.getAttribute('href')).toContain(
      encodeURIComponent('/join'),
    );
    expect(buttons(visitor.doc)).toEqual([]);

    const signedIn = await page('/join', 'hugo', undefined, kept);
    expect(buttons(signedIn.doc)).toEqual(['join']);
    expect(writes).toEqual([]);
    const joined = await page('/join', 'hugo', { action: 'join' }, kept);
    expect([joined.status, joined.headers.get('location')]).toEqual([303, '/spaces/acme-1234?done=joined']);
  });

  it('for someone else lets nobody in, and does not say whose it is', async () => {
    reserved = true;
    const cookie = `agenteca_invitation=${INVITATION}`;
    const offer = await page('/join', 'hugo', undefined, cookie);
    expect(text(offer.doc.querySelector('main'))).toContain('reserved for one GitHub account');
    const refused = await page('/join', 'hugo', { action: 'join' }, cookie);
    expect(refused.status).toBe(403);
    expect(text(refused.doc.querySelector('[role=alert]'))).toContain('for another account');
  });

  it('that no longer works is explained and forgotten', async () => {
    const { status, doc, headers } = await page(
      '/join',
      'hugo',
      undefined,
      'agenteca_invitation=an-old-invitation-0123456789',
    );
    expect(status).toBe(404);
    expect(text(doc.querySelector('[role=alert]'))).toContain('Ask for a new one');
    expect(headers.get('set-cookie')).toMatch(/agenteca_invitation=.*(Max-Age=0|1970)/i);
  });
});

it('the pages of a space follow the accessibility rules', async () => {
  for (const path of ['/spaces', '/join', '/spaces/acme-1234?as=2', ...PAGES]) {
    const { dom, status } = await page(path, 'nadia');
    expect(status, path).toBe(200);
    expect(await a11y(dom), path).toEqual([]);
  }
  const { dom } = await page('/spaces/acme-1234', 'hugo');
  expect(await a11y(dom)).toEqual([]);
});
