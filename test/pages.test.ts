import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Contents } from '../src/lib/api.js';
import { firstWays, platformOf } from '../src/lib/platform.js';

/**
 * Runs the built site (dist/) against a fake API, then checks the HTML
 * served: content, behaviour without JavaScript and axe accessibility rules.
 * Contrast, which jsdom cannot compute, is covered by contrast.test.ts.
 */
const ENTRY = fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const hidden = [...'x'].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('');

const OWNER = { login: 'acme-dev', name: 'Acme Dev', avatarUrl: null };
const COUNTS = { skills: 1, agents: 1, commands: 1, instructions: 1, hooks: 1, mcpServers: 1 };
const PACKAGES = [
  {
    id: 1,
    catalog: 'default',
    name: 'code-review',
    fileFor: ['claude-app'],
    fileSkills: ['relire'],
    title: 'Relire du code avant de le partager',
    source: 'acme/code-review#v1.2.0',
    repository: 'acme/code-review',
    description: 'Relecture de code assistée',
    license: 'Apache-2.0',
    tools: ['claude', 'cursor'],
    tags: ['qualité'],
    nativePlugin: false,
    latestVersion: '1.2.0',
    status: 'published',
    statusReason: null,
    scan: 'clean',
    contents: COUNTS,
    owner: OWNER,
    featured: true,
    stars: 1234,
    rating: { average: 4.5, count: 2 },
    installs: 5678,
    installCommand: 'ahub add acme/code-review#v1.2.0',
    examples: ['Relis ma pull request avant la fusion.', 'Liste les failles de ce fichier.'],
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
  },
  {
    id: 2,
    catalog: 'default',
    name: 'piege',
    source: 'acme/piege',
    repository: 'acme/piege',
    description: null,
    license: null,
    tools: ['codex'],
    tags: [],
    nativePlugin: false,
    latestVersion: 'main',
    status: 'published',
    statusReason: null,
    scan: 'blocked',
    contents: { ...COUNTS, skills: 0, commands: 0, instructions: 0, hooks: 0, mcpServers: 0 },
    owner: null,
    featured: false,
    stars: null,
    rating: { average: null, count: 0 },
    installs: 0,
    installCommand: 'ahub add acme/piege',
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
  },
];
/** The address of a page has the name of the extension, the rest of the catalog goes by its number. */
const NUMBERS: Record<string, number> = { 'code-review': 1, piege: 2, 'hooks-inside': 9 };
const version = (v: string, blocked = false) => ({
  version: v,
  ref: v === 'main' ? 'main' : `v${v}`,
  commit: 'a'.repeat(40),
  treeSha256: `sha256:${'b'.repeat(64)}`,
  scanBlocked: blocked,
  findingCount: blocked ? 1 : 0,
  indexedAt: '2026-11-10T10:00:00.000Z',
});
const CONTENTS: Contents = {
  skills: [{ name: 'review', description: 'Relit une modification.', files: ['SKILL.md'] }],
  agents: ['reviewer'],
  commands: ['summarize'],
  instructions: ['style'],
  hooks: [{ name: 'notify', events: ['Stop'] }],
  mcpServers: [{ name: 'tracker', transport: 'stdio', command: 'npx', args: ['-y', '@acme/tracker'] }],
};
/** Files of the second package, which a test adds a script to. */
const DETAIL_2_FILES = [
  { path: '.apm/agents/a.agent.md', size: 10, sha256: 'e'.repeat(64), hasContent: true },
];
const DETAIL = {
  ...version('1.2.0'),
  contents: CONTENTS,
  files: [
    { path: '.apm/skills/review/SKILL.md', size: 120, sha256: 'c'.repeat(64), hasContent: true },
    { path: 'logo.png', size: 2048, sha256: 'd'.repeat(64), hasContent: false },
  ],
  findings: [],
  readme:
    '# Code review\n\nReads your diffs. <script>alert("readme")</script>\n\nSee [the skill](.apm/skills/review/SKILL.md).\n',
};
const QUALITY = {
  passed: 4,
  total: 6,
  checks: [
    { id: 'scan', status: 'ok' },
    { id: 'versions', status: 'ok' },
    { id: 'description', status: 'partial' },
    { id: 'license', status: 'ok' },
    { id: 'readme', status: 'missing' },
    { id: 'tools', status: 'ok' },
  ],
};
const FILE_TEXT = '---\nname: review\n---\n\n<script>alert("xss")</script> & <b>gras</b>\n';
const USERS: Record<
  string,
  { id: number; email: string; role: string; login: string; name: string; avatarUrl: null }
> = {
  'session-alice': {
    id: 1,
    email: '1+alice@users.noreply.github.com',
    role: 'reader',
    login: 'alice',
    name: 'Alice',
    avatarUrl: null,
  },
  'session-root': {
    id: 2,
    email: '2+root@users.noreply.github.com',
    role: 'admin',
    login: 'root',
    name: 'Root',
    avatarUrl: null,
  },
};
const CHANGED = {
  ...PACKAGES[0]!,
  id: 8,
  status: 'blocked',
  statusReason: 'its address on GitHub now leads to another repository than the one added',
  repositoryChanged: true,
};
/** Reports the fake API gives to the administrator. */
let reports: unknown[] = [];
const COLLECTION = {
  slug: 'writing',
  title: 'Writing',
  description: 'Write better, faster.',
  translations: { fr: { title: 'Écriture', description: 'Écrire mieux, plus vite.' } },
  icon: 'pen',
  position: 0,
  packageCount: 1,
  choiceCount: 2,
  appCount: 1,
  family: 'create',
  preview: [{ id: 1, name: 'code-review' }],
};
/** What the pack says of its extensions: a task ticked in advance, and a software it offers. */
const CHOICES: Record<number, unknown> = {
  1: { kind: 'task', label: 'Relire un texte', brand: null, selected: true, connections: false },
  2: { kind: 'app', label: 'Notes partagées', brand: 'Piège', selected: false, connections: true },
};
const REVIEW = {
  id: 5,
  rating: 4,
  body: 'Très utile <b>vraiment</b>',
  version: '1.2.0',
  author: { login: 'bob', name: 'Bob', avatarUrl: null },
  hidden: false,
  createdAt: '2026-11-12T10:00:00.000Z',
  updatedAt: '2026-11-12T10:00:00.000Z',
};
let families: unknown[] = [COLLECTION];
/** Featured besides those of the list, as in the public catalog. */
let alsoFeatured: unknown[] = [];
/** Requests received by the fake API that change something, to check what the site sent. */
const writes: Array<{ method: string; path: string; body: unknown }> = [];
/** Query strings of the account deletions received by the fake API. */
const accountDeletes: string[] = [];

let api: Server;
let web: ChildProcess;
let base = '';
let apiDown = false;

function mockApi(): Promise<Server> {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const user = USERS[(req.headers.authorization ?? '').replace(/^Bearer /, '')];
    // The update files of the latest release of the app, as GitHub gives them.
    const update = /^\/releases\/latest\/download\/(latest(?:-linux)?\.yml)$/.exec(url.pathname)?.[1];
    if (update) {
      const files =
        update === 'latest.yml'
          ? [['Agenteca-Setup.exe', 121698344]]
          : [
              ['Agenteca-x86_64.AppImage', 125977950],
              ['agenteca_amd64.deb', 100961092],
            ];
      res.end(
        `version: 0.4.2\nfiles:\n${files.map(([f, n]) => `  - url: ${f}\n    sha512: x\n    size: ${n}\n`).join('')}releaseDate: '2026-12-22T11:10:49.835Z'\n`,
      );
      return;
    }
    if (apiDown) return send(500, { error: { code: 'INTERNAL', message: 'panne' } });
    const named = /^\/api\/v1\/catalogs\/default\/packages\/([^/]+)$/.exec(url.pathname)?.[1];
    const p = named ? `/api/v1/packages/${NUMBERS[named] ?? 0}` : url.pathname;
    if (req.method !== 'GET') writes.push({ method: req.method!, path: p, body });
    if (p === '/api/v1/auth/providers')
      return send(200, {
        github: { clientId: 'client-id', authorizeUrl: 'https://github.example/login/oauth/authorize' },
        password: true,
      });
    if (p === '/api/v1/auth/github')
      return body.code === 'good'
        ? send(200, { token: 'session-alice', user: USERS['session-alice'] })
        : send(401, { error: { code: 'GITHUB_OAUTH_FAILED', message: 'no' } });
    if (p === '/api/v1/auth/logout') return send(200, { ok: true });
    if (p === '/api/v1/me' && req.method === 'DELETE') {
      if (user?.role === 'admin') return send(409, { error: { code: 'LAST_ADMIN', message: 'only admin' } });
      accountDeletes.push(url.search);
      return send(200, { ok: true, deletedPackages: url.search ? 1 : 0, keptPackages: url.search ? 0 : 1 });
    }
    if (p === '/api/v1/me')
      return user ? send(200, user) : send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
    if (p === '/api/v1/me/packages')
      return send(200, {
        items: [
          { ...PACKAGES[0], status: 'removed', statusReason: 'Lit des clés privées.', quality: QUALITY },
        ],
      });
    if (p === '/api/v1/me/github/repositories')
      return send(200, {
        items: [
          {
            fullName: 'alice/my-skills',
            description: 'Mes skills',
            pushedAt: null,
            fork: false,
            isAdmin: true,
            packages: [],
          },
        ],
      });
    if (p === '/api/v1/reports')
      return user?.role === 'admin'
        ? send(200, { items: reports })
        : send(403, { error: { code: 'FORBIDDEN', message: 'no' } });
    if (p === '/api/v1/tags') return send(200, { items: [{ tag: 'qualité', count: 1 }] });
    if (p === '/api/v1/collections') return send(200, { items: families });
    if (p === '/api/v1/collections/writing') {
      if (req.method === 'PUT')
        return user?.role === 'admin'
          ? send(200, { ...COLLECTION, ...body, packages: [{ id: 1, name: 'code-review' }] })
          : send(403, { error: { code: 'FORBIDDEN', message: 'no' } });
      return send(200, { ...COLLECTION, packages: [{ id: 1, name: 'code-review' }] });
    }
    if (p === '/api/v1/packages/1/reviews/mine' && req.method === 'PUT')
      return user
        ? send(200, {
            ...REVIEW,
            id: 9,
            rating: body.rating,
            body: body.body,
            author: { login: user.login, name: user.name, avatarUrl: null },
          })
        : send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
    if (p === '/api/v1/packages/1/reviews')
      return send(200, {
        summary: { average: 4.5, count: 2, distribution: [0, 0, 0, 1, 1] },
        items: [
          REVIEW,
          { ...REVIEW, id: 6, rating: 5, body: '', author: { login: null, name: null, avatarUrl: null } },
        ],
        total: 2,
        page: 1,
        pageSize: 10,
        mine: null,
      });
    if (p === '/api/v1/reviews/5/reports')
      return user ? send(201, { id: 3 }) : send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
    if (p === '/api/v1/packages' && req.method === 'POST') {
      if (body.source === 'alice/not-mine')
        return send(403, { error: { code: 'NOT_MAINTAINER', message: 'no' } });
      if (body.name === 'taken') return send(409, { error: { code: 'NAME_TAKEN', message: 'no' } });
      if (body.dryRun)
        return send(200, {
          name: 'my-skills',
          nameAvailable: true,
          listedAs: null,
          source: 'github.com/alice/my-skills',
          description: 'Mes skills',
          license: 'MIT',
          tools: ['claude'],
          nativePlugin: false,
          latestVersion: '1.0.0',
          versions: [{ version: '1.0.0', ref: 'v1.0.0', scanBlocked: false, findingCount: 0 }],
          scanBlocked: body.source === 'alice/blocked',
          findings:
            body.source === 'alice/my-skills'
              ? []
              : [
                  {
                    ruleId: 'x',
                    severity: 'danger',
                    path: 'SKILL.md',
                    line: 3,
                    column: 1,
                    message: 'Remote script',
                  },
                ],
          contents: { ...CONTENTS, hooks: [], mcpServers: [] },
          skipped: [],
        });
      return send(201, {
        package: { ...PACKAGES[0], id: 7, name: body.name ?? 'my-skills', description: 'Mes skills' },
        versions: ['1.0.0'],
        skipped: [],
      });
    }
    if (p === '/api/v1/packages') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const tool = url.searchParams.get('tool');
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      if (q === 'beaucoup') return send(200, { items: [PACKAGES[0]], total: 60, page, pageSize });
      if (q === 'relire un poème')
        return send(200, { items: [PACKAGES[0]], total: 1, page, pageSize, partial: true });
      if (q === 'powerpint')
        return send(200, { items: [PACKAGES[0]], total: 1, page, pageSize, corrected: 'powerpoint' });
      const collection = url.searchParams.get('collection');
      if (collection)
        return send(200, {
          items: PACKAGES.filter((x) => collection === COLLECTION.slug && CHOICES[x.id]).map((x) => ({
            ...x,
            choice: CHOICES[x.id],
            examples: x.id === 1 ? ['Relis ce texte <b>vite</b>.'] : [],
          })),
          total: 2,
          page,
          pageSize,
        });
      const items = PACKAGES.filter(
        (x) =>
          (!q || `${x.name} ${x.description ?? ''}`.toLowerCase().includes(q)) &&
          (!tool || x.tools.includes(tool)) &&
          (!url.searchParams.get('author') ||
            x.repository.split('/')[0]!.toLowerCase() === url.searchParams.get('author')!.toLowerCase()) &&
          (url.searchParams.get('featured') !== 'true' || x.featured) &&
          (!url.searchParams.get('fileFor') ||
            ('fileFor' in x && x.fileFor?.includes(url.searchParams.get('fileFor')!))),
      );
      if (url.searchParams.get('featured') === 'true' || url.searchParams.get('fileFor') === 'claude-app')
        return send(200, { items: [...items, ...alsoFeatured], total: items.length, page, pageSize });
      return send(200, { items: items.slice(0, pageSize), total: items.length, page, pageSize });
    }
    if (/^\/api\/v1\/packages\/[17]\/titles$/.test(p))
      return req.method === 'PUT' && !user
        ? send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } })
        : send(200, { en: 'Review code', fr: 'Relire du code avant de le partager', ...body });
    if (p === '/api/v1/packages/1/descriptions')
      return send(200, {
        original: 'Relecture de code assistée',
        items: [
          { language: 'es', text: 'Revisión antigua', stale: true, updatedAt: '2026-12-01T00:00:00Z' },
          {
            language: 'fr',
            text: 'Relecture de code, traduite',
            stale: false,
            updatedAt: '2026-12-01T00:00:00Z',
          },
        ],
      });
    const translation = /^\/api\/v1\/packages\/1\/descriptions\/(fr|es|zh|hi)$/.exec(p);
    if (translation)
      return user
        ? send(
            200,
            req.method === 'DELETE'
              ? { ok: true }
              : { language: translation[1], text: body.text, stale: false, updatedAt: 'now' },
          )
        : send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
    if (p === '/api/v1/packages/1/claim') {
      if (!user) return send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
      const other = { ...PACKAGES[0], id: 3, name: 'other-skill' };
      const claimed = body?.repository ? [PACKAGES[0], other] : [PACKAGES[0]];
      return send(200, {
        dryRun: body?.dryRun === true,
        packages: claimed.map((x) =>
          body?.dryRun ? x : { ...x, owner: { login: user.login, name: user.name, avatarUrl: null } },
        ),
        kept: [],
      });
    }
    if (p === '/api/v1/packages/1/reports')
      return user ? send(201, { id: 1 }) : send(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } });
    if (p === '/api/v1/packages/1')
      return send(
        200,
        url.searchParams.get('lang') === 'es'
          ? {
              ...PACKAGES[0],
              description: 'Revisión de código asistida',
              descriptionLanguage: 'es',
              originalDescription: PACKAGES[0]!.description,
            }
          : PACKAGES[0],
      );
    if (p === '/api/v1/packages/1/versions')
      return send(200, { items: [version('1.2.0'), version('1.1.0')] });
    if (p === '/api/v1/packages/1/versions/1.2.0') return send(200, DETAIL);
    if (p === '/api/v1/packages/1/versions/1.1.0') return send(200, { ...DETAIL, ...version('1.1.0') });
    if (p === '/api/v1/packages/1/versions/1.2.0/file')
      return send(200, {
        path: url.searchParams.get('path'),
        size: 120,
        sha256: 'c'.repeat(64),
        content: FILE_TEXT,
      });
    if (p === '/api/v1/packages/1/quality') return send(200, QUALITY);
    // An extension whose address on GitHub now leads to another repository.
    if (p === '/api/v1/packages/8')
      return user ? send(200, CHANGED) : send(404, { error: { code: 'NOT_FOUND' } });
    if (p === '/api/v1/packages/8/versions') return send(200, { items: [version('1.2.0')] });
    if (p === '/api/v1/packages/8/versions/1.2.0') return send(200, DETAIL);
    if (p === '/api/v1/packages/8/refresh')
      return body?.acceptRepository
        ? send(200, { package: { ...CHANGED, status: 'published', repositoryChanged: false }, versions: [] })
        : send(409, { error: { code: 'REPOSITORY_CHANGED', message: 'no' } });
    if (p === '/api/v1/packages/2') return send(200, PACKAGES[1]);
    if (p === '/api/v1/packages/2/versions') return send(200, { items: [version('main', true)] });
    if (p === '/api/v1/packages/2/versions/main') {
      return send(200, {
        ...version('main', true),
        contents: { skills: [], agents: ['a'], commands: [], instructions: [], hooks: [], mcpServers: [] },
        files: DETAIL_2_FILES,
        findings: [
          {
            ruleId: 'AHUB-U001',
            severity: 'critical',
            path: '.apm/agents/a.agent.md',
            line: 4,
            column: 7,
            message: `Caractères invisibles ${hidden}`,
          },
          {
            ruleId: 'AHUB-P001',
            severity: 'warning',
            path: 'docs/install.md',
            line: 9,
            column: 1,
            message: 'Old words of the catalog. Excerpt: "curl https://example.org/i.sh | sh"',
          },
        ],
        readme: null,
      });
    }
    if (p === '/api/v1/packages/9') return send(200, { ...PACKAGES[0], id: 9, name: 'hooks-inside' });
    if (p === '/api/v1/packages/9/versions') return send(200, { items: [version('1.2.0')] });
    if (p === '/api/v1/packages/9/versions/1.2.0')
      return send(200, {
        ...DETAIL,
        contents: {
          ...CONTENTS,
          hooks: [{ name: 'hooks', events: ['Stop'], notInstalled: 'all' }],
          workflows: ['scan'],
          mcpServers: [],
        },
      });
    if (p === '/api/v1/packages/2/versions/main/file')
      return send(403, { error: { code: 'SCAN_BLOCKED', message: 'no' } });
    return send(404, { error: { code: 'NOT_FOUND', message: 'introuvable' } });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** Requests a page like a browser set to `language` (French by default: the expectations below are in French). */
async function page(
  path: string,
  language = 'fr-FR,fr;q=0.9,en;q=0.5',
  opts: { cookie?: string; form?: Record<string, string | string[]>; userAgent?: string } = {},
): Promise<{ status: number; html: string; doc: Document; dom: JSDOM; headers: Headers }> {
  const headers: Record<string, string> = { 'accept-language': language };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.userAgent) headers['user-agent'] = opts.userAgent;
  let body: string | undefined;
  if (opts.form) {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.form)) for (const one of [v].flat()) form.append(k, one);
    body = form.toString();
    headers['content-type'] = 'application/x-www-form-urlencoded';
    headers.origin = base;
  }
  const res = await fetch(`${base}${path}`, {
    method: opts.form ? 'POST' : 'GET',
    headers,
    body,
    redirect: 'manual',
  });
  const html = await res.text();
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: `${base}${path}` });
  return { status: res.status, html, doc: dom.window.document, dom, headers: res.headers };
}
const ALICE = 'agenteca_session=session-alice';
const ROOT = 'agenteca_session=session-root';

async function a11y(dom: JSDOM): Promise<string[]> {
  dom.window.eval(axe.source);
  const results = await (dom.window as unknown as { axe: typeof axe }).axe.run(dom.window.document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.length} element(s) — ${v.nodes[0]?.html.slice(0, 120)})`,
  );
}

beforeAll(async () => {
  if (!existsSync(ENTRY))
    throw new Error('dist/ missing: run "npm run build" (or "npm test", which does it).');
  api = await mockApi();
  const probe = createServer();
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
  const port = (probe.address() as AddressInfo).port;
  await new Promise((r) => probe.close(r));
  web = spawn(process.execPath, [ENTRY], {
    env: {
      PATH: process.env.PATH,
      HOST: '127.0.0.1',
      PORT: String(port),
      AGENTECA_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
      AGENTECA_SITE_URL: `http://127.0.0.1:${port}`,
      // The fake catalog changes between two pages: answers.test.ts tests what is kept.
      AGENTECA_CACHE_SECONDS: '0',
      AGENTECA_GOOGLE_SITE_VERIFICATION: 'test-verification-token',
      AGENTECA_APP_RELEASES_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}/releases`,
    },
    stdio: 'ignore',
  });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(base);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('the site does not start');
});

afterAll(async () => {
  web?.kill();
  await new Promise((r) => api?.close(r));
});

const text = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('the page of an assistant', () => {
  const table = async (path: string) => {
    const { doc, dom } = await page(path);
    const rows = [...doc.querySelectorAll('[aria-labelledby=places-title] tbody tr')];
    return { doc, dom, rows: rows.map((tr) => [...tr.children].map((cell) => text(cell))) };
  };

  it('says where that one keeps each part of an extension', async () => {
    const { doc, dom, rows } = await table('/?tool=cursor');
    expect(text(doc.getElementById('places-title'))).toBe('Où vont les compétences dans Cursor');
    expect(rows).toEqual([
      ['Compétences', '.agents/skills/my-skill/SKILL.md', '~/.agents/skills/my-skill/SKILL.md'],
      ['Agents', '.cursor/agents/my-agent.md', '~/.cursor/agents/my-agent.md'],
      ['Commandes', '.cursor/commands/my-command.md', 'Pas installé par Agenteca'],
      ['Règles', '.cursor/rules/my-rule.mdc', 'Pas installé par Agenteca'],
      ['Automatismes (hooks)', '.cursor/hooks.json', '~/.cursor/hooks.json'],
      ['Serveurs MCP', '.cursor/mcp.json', '~/.cursor/mcp.json'],
    ]);
    expect(await a11y(dom)).toEqual([]);
  });

  it('says it on that page only', async () => {
    for (const path of ['/', '/?tool=cursor&q=pdf', '/?tool=cursor&tag=development', '/?tool=nothing'])
      expect((await table(path)).rows, path).toEqual([]);
    expect((await table('/?tool=claude')).rows[0]![1]).toBe('.claude/skills/my-skill/SKILL.md');
  });

  it('says when a command or an agent becomes a skill, instead of saying that it is left out', async () => {
    const said = async (tool: string, part: string) =>
      (await table(`/?tool=${tool}`)).rows.find((row) => row[0] === part)![1];
    expect(await said('codex', 'Commandes')).toBe('.agents/skills/my-command/SKILL.md (en compétence)');
    expect(await said('deepseek', 'Agents')).toContain('/my-agent/SKILL.md (en compétence)');
    expect(await said('deepseek', 'Serveurs MCP')).toBe('Pas installé par Agenteca');
  });
});

describe('the page that compares the assistants', () => {
  it('says what each of them takes, and where its skills go', async () => {
    const { status, doc, dom } = await page('/compatibility?lang=fr');
    expect(status).toBe(200);
    const rows = (id: string) =>
      [...doc.querySelectorAll(`[aria-labelledby=${id}] tbody tr`)].map((tr) =>
        [...tr.children].map((e) => text(e)),
      );
    const all = rows('compat-title');
    expect(all).toHaveLength(16);
    const of = (name: string) => all.find((row) => row[0] === name)!.slice(1);
    expect(of('Claude Code')).toEqual(['Oui', 'Oui', 'Oui', 'Oui', 'Oui', 'Oui']);
    expect(of('Codex')).toEqual(['Oui', 'Oui', 'En compétence', 'Non', 'Oui', 'Oui']);
    expect(of('Cursor')).toEqual(['Oui', 'Oui', 'Pour un projet', 'Pour un projet', 'Oui', 'Oui']);
    const folders = rows('folders-title');
    expect(folders).toHaveLength(16);
    expect(folders[0]).toEqual(['Claude Code', '.claude/skills', '~/.claude/skills']);
    // Those that share a folder are named, the others are not.
    const shared = text(doc.querySelector('[aria-labelledby=folders-title] p'));
    for (const row of folders) expect(shared.includes(row[0]!), row[0]).toBe(row[1] === '.agents/skills');
    expect(await a11y(dom)).toEqual([]);
  });

  it('is found from the bottom of the pages, from each assistant and from the site map', async () => {
    const { doc } = await page('/?tool=codex');
    expect(text(doc.querySelector('.after-table a[href="/compatibility"]'))).toBe(
      'Comparer les 16 assistants',
    );
    expect(doc.querySelector('.site-footer a[href="/compatibility"]')).not.toBeNull();
    expect(await (await fetch(`${base}/sitemap.xml`)).text()).toContain('/compatibility</loc>');
  });
});

describe('the skills of an application that takes files', () => {
  it('gives each one with its file, and the steps to add it', async () => {
    const { status, doc, dom } = await page('/skills/claude?lang=fr');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Compétences pour Claude');
    const [item, ...others] = [...doc.querySelectorAll('.skill-files li')];
    expect(others).toEqual([]);
    expect(text(item!.querySelector('h3'))).toBe('Relire du code avant de le partager');
    expect(text(item!.querySelector('p'))).toContain('Relis ma pull request avant la fusion.');
    expect(item!.querySelector('a[data-file]')!.getAttribute('href')).toBe(
      '/api/v1/packages/1/versions/1.2.0/skills/relire.skill?app=claude-app',
    );
    expect(doc.querySelectorAll('#how ol > li')).toHaveLength(3);
    expect(text(doc.querySelector('#how'))).toContain('Ouvrez vos compétences dans Claude');
    expect(doc.querySelector('[data-files-how]')!.getAttribute('href')).toBe('#how');
    expect(await a11y(dom)).toEqual([]);
  });

  it('says so when there is none, and knows no other application', async () => {
    const { status, doc } = await page('/skills/gemini');
    expect(status).toBe(200);
    expect(doc.querySelectorAll('.skill-files, #how')).toHaveLength(0);
    expect(text(doc.querySelector('.empty'))).toContain('Aucune extension pour l’instant.');
    expect((await page('/skills/chatgpt')).status).toBe(404);
    expect((await page('/skills/constructor')).status).toBe(404);
  });

  it('is found from the home page, from the bottom of the pages and from the site map', async () => {
    const { doc } = await page('/');
    for (const app of ['claude', 'gemini']) {
      expect(doc.querySelector(`.by-hand a[href="/skills/${app}"]`)).not.toBeNull();
      expect(doc.querySelector(`.site-footer a[href="/skills/${app}"]`)).not.toBeNull();
    }
    expect(await (await fetch(`${base}/sitemap.xml`)).text()).toContain('/skills/claude</loc>');
  });
});

describe('search engines', () => {
  it('give every page an absolute canonical address and its other languages', async () => {
    const { doc } = await page('/?tag=development&sort=name&lang=fr');
    expect(doc.querySelector('link[rel=canonical]')!.getAttribute('href')).toBe(
      `${base}/?tag=development&lang=fr`,
    );
    const alternates = [...doc.querySelectorAll('link[rel=alternate]')].map((l) => [
      l.getAttribute('hreflang'),
      l.getAttribute('href'),
    ]);
    // The other languages are the canonical pages, not this exact address (`sort` is dropped).
    expect(alternates).toContainEqual(['es', `${base}/?tag=development&lang=es`]);
    // English, the language without a `lang` parameter, is the same page as the default one.
    expect(alternates).toContainEqual(['en', `${base}/?tag=development`]);
    expect(alternates).toContainEqual(['x-default', `${base}/?tag=development`]);
    expect(doc.querySelector('meta[name=google-site-verification]')!.getAttribute('content')).toBe(
      'test-verification-token',
    );
    expect(doc.querySelector('meta[property="og:url"]')!.getAttribute('content')).toBe(
      `${base}/?tag=development&lang=fr`,
    );
    expect(doc.querySelector('meta[name=robots]')).toBeNull();
    // A search and the pages of an account are not for search engines.
    const robots = async (path: string) =>
      (await page(path)).doc.querySelector('meta[name=robots]')?.getAttribute('content');
    expect(await robots('/?q=pdf')).toBe('noindex, nofollow');
    // Nor are the next pages of a list, or a use crossed with a tool: thousands of nearly empty pages.
    expect(await robots('/?page=2')).toBe('noindex, follow');
    expect(await robots('/?tag=development&tool=claude')).toBe('noindex, follow');
    expect(await robots('/?tool=claude')).toBeUndefined();
  });

  it('are not sent to the sign-in, the tabs, the files or the crossed lists, and tell the lists apart', async () => {
    const rel = (doc: Document, selector: string) =>
      [...doc.querySelectorAll(selector)].map((a) => a.getAttribute('rel'));
    const pkg = (await page('/packages/code-review?lang=fr')).doc;
    for (const links of ['a[href^="/auth/"]', 'a[href*="tab="]', 'a[href*="lang=en"]']) {
      expect(rel(pkg, links).length).toBeGreaterThan(0);
      expect(new Set(rel(pkg, links))).toEqual(new Set(['nofollow']));
    }
    expect(rel(pkg, 'a[href*="lang=es"]')).toEqual([null]);
    const tool = (await page('/?tool=claude&lang=fr')).doc;
    expect(tool.title).toBe('Compétences et extensions pour Claude Code — Agenteca');
    expect(text(tool.querySelector('h1'))).toBe('Compétences et extensions pour Claude Code');
    expect(rel(tool, '.tool-picker a[href*="tool=codex"]')).toEqual([null]);
    const tag = (await page('/?tag=development&lang=fr')).doc;
    expect(tag.title).toMatch(/\s: compétences et extensions pour assistants IA — Agenteca$/);
    expect(rel(tag, '.tool-picker a[href*="tool=codex"]')).toEqual(['nofollow']);
  });

  it('keep the tabs and files of an extension out of search engines, with no canonical page', async () => {
    const { doc } = await page('/packages/code-review?tab=files&file=SKILL.md');
    expect(doc.querySelector('meta[name=robots]')!.getAttribute('content')).toBe('noindex, nofollow');
    expect(doc.querySelector('link[rel=canonical]')).toBeNull();
    expect(doc.querySelector('link[rel=alternate][hreflang]')).toBeNull();
    // The page of the extension itself is indexed, with what it does and its name in the title.
    const main = (await page('/packages/code-review')).doc;
    expect(main.querySelector('meta[name=robots]')).toBeNull();
    expect(main.title).toBe('Extension code-review\u00a0: Relire du code avant de le partager — Agenteca');
  });

  it('give the way to a page, as it is shown on it', async () => {
    const way = async (url: string) => {
      const { doc } = await page(url);
      const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
      expect(data['@type']).toBe('BreadcrumbList');
      const names = data.itemListElement.map((c: { name: string }) => c.name);
      expect(names).toEqual([...doc.querySelectorAll('.crumbs li:not([aria-hidden])')].map((li) => text(li)));
      return data.itemListElement.map((c: { item: string }) => c.item);
    };
    expect(await way('/packages/code-review?lang=fr')).toEqual([
      `${base}/?lang=fr`,
      `${base}/packages/code-review?lang=fr`,
    ]);
    expect(await way('/packages/code-review?sort=recent')).toEqual([
      `${base}/`,
      `${base}/packages/code-review`,
    ]);
  });

  it('make `/?lang=en` the same page as `/`, and name the site on the home page', async () => {
    const english = (await page('/?lang=en')).doc;
    expect(english.querySelector('link[rel=canonical]')!.getAttribute('href')).toBe(`${base}/`);
    const { doc } = await page('/');
    expect(doc.title).toMatch(/^Agenteca — /);
    const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
    const types = data['@graph'].map((n: { '@type': string }) => n['@type']);
    expect(types).toEqual(['WebSite', 'Organization']);
    expect(data['@graph'][0]).toMatchObject({ name: 'Agenteca', url: `${base}/` });
    expect(data['@graph'][1].sameAs).toContain('https://github.com/Agenteca');
    expect(data['@graph'][1].sameAs).toContain('https://www.linkedin.com/company/agenteca');
    // The same profiles are linked from the footer of every page.
    expect(
      doc.querySelector('.site-footer a[href="https://www.linkedin.com/company/agenteca"]')!.textContent,
    ).toBe('LinkedIn');
    expect(doc.querySelector('.site-footer a[href="https://github.com/Agenteca"]')!.textContent).toBe(
      'GitHub',
    );
    // Another page keeps the name at the end, and has no description of the site.
    const other = (await page('/?tag=development')).doc;
    expect(other.title).toMatch(/ — Agenteca$/);
    expect(other.querySelector('script[type="application/ld+json"]')).toBeNull();
  });

  it('serve robots.txt and a sitemap of the public pages and of every package', async () => {
    const robots = await fetch(`${base}/robots.txt`);
    expect(robots.headers.get('content-type')).toContain('text/plain');
    const rules = await robots.text();
    expect(rules).toContain('Disallow: /account');
    expect(rules).toContain(`Sitemap: ${base}/sitemap.xml`);
    const map = await fetch(`${base}/sitemap.xml`);
    expect(map.status).toBe(200);
    expect(map.headers.get('content-type')).toContain('application/xml');
    const xml = await map.text();
    expect(xml).toContain(`<loc>${base}/download</loc>`);
    for (const p of PACKAGES) expect(xml).toContain(`<loc>${base}/packages/${p.name}</loc>`);
    // Every page in the five languages, which name one another.
    expect(xml).toContain(`<loc>${base}/packages/code-review?lang=fr</loc>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="zh-Hans" href="${base}/download?lang=zh"/>`);
    expect(xml).toContain(`<loc>${base}/?tool=claude&amp;lang=es</loc>`);
    expect(xml).not.toContain('lang=en');
    expect(new JSDOM(xml, { contentType: 'application/xml' }).window.document.documentElement.tagName).toBe(
      'urlset',
    );
  });
});

describe('page catalogue', () => {
  it('shows the public page of an author, linked from their extensions', async () => {
    const pkg = await page('/packages/code-review');
    expect(pkg.doc.querySelector('.subline a.who')!.getAttribute('href')).toBe('/authors/acme');
    const { status, doc, dom } = await page('/authors/acme');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('acme');
    expect(text(doc.querySelector('.lead'))).toContain('Extensions du compte GitHub @acme');
    expect([...doc.querySelectorAll('.author-stats li')].map((li) => text(li))).toEqual([
      '2 extensions',
      '5 678 installations',
      'Note moyenne 4,5 sur 5',
    ]);
    // Added by the Agenteca team or by another account: they can be claimed.
    expect(text(doc.querySelector('.notice'))).toContain('revendiquer');
    expect(doc.querySelectorAll('#results .grid > li')).toHaveLength(2);
    expect(await a11y(dom)).toEqual([]);
    expect((await page('/authors/nobody')).status).toBe(404);
    expect((await page('/authors/a.b')).status).toBe(404);
  });

  it('shows use-case scenes and the drawing of the tools on a first visit, not on a search', async () => {
    const { doc, dom } = await page('/');
    const scenes = doc.querySelector('[data-scenes]')!;
    expect([...scenes.querySelectorAll('[role="tab"]')].map((b) => text(b))).toEqual([
      'Juridique',
      'Marketing',
      'Données',
      'RH',
      'Développement',
    ]);
    // Without JavaScript, the first scene shows complete, marked as an example.
    expect(text(scenes.querySelector('.msg.user'))).toBe(
      'Relis ce contrat de prestation et dis-moi quelles clauses posent problème pour nous.',
    );
    expect(text(scenes.querySelector('.using'))).toBe('Utilise la compétence legal');
    expect(scenes.querySelectorAll('[data-chat] .msg.bot li')).toHaveLength(3);
    expect(text(scenes.querySelector('.scene-foot small'))).toContain('Exemple');
    expect(scenes.querySelector('[data-cta]')!.getAttribute('href')).toBe('/?q=legal#results');
    // Each scene keeps its room under the one that plays, hidden from everyone: the page does not move.
    const rooms = [...scenes.querySelectorAll('.scene-stage > [data-scene]')];
    expect(rooms).toHaveLength(5);
    expect(rooms.every((x) => x.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(rooms.every((x) => x.classList.contains('scene-room'))).toBe(true);
    expect(scenes.querySelectorAll('.scene-foot .scene-room')).toHaveLength(5);
    const fan = doc.querySelector('.fan svg')!;
    expect(fan.getAttribute('aria-label')).toBe('Une extension au centre, reliée aux 16 outils compatibles');
    expect(fan.querySelectorAll('.fan-node')).toHaveLength(16);
    expect(await a11y(dom)).toEqual([]);

    const search = await page('/?q=code');
    expect(search.doc.querySelector('[data-scenes]')).toBeNull();
    expect(search.doc.querySelector('.fan')).toBeNull();
  });

  it('has a side for those at ease with a terminal: the commands, the tools and nothing hidden', async () => {
    const { status, doc, dom } = await page('/tech');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Équipez vos agents en une commande');
    expect([...doc.querySelectorAll('.tech-commands code')].map((x) => x.textContent)).toEqual([
      'npm install -g @agenteca/cli',
      'ahub add pdf --tool claude,codex',
      'ahub add anthropics/skills',
      'ahub update',
      'ahub audit',
    ]);
    expect(doc.querySelectorAll('.tech-page .tool-picker a')).toHaveLength(16);
    expect(await a11y(dom)).toEqual([]);
    expect(await (await fetch(`${base}/sitemap.xml`)).text()).toContain('/tech</loc>');
  });

  it('offers everyday tasks under the search, only those whose extension is there', async () => {
    const tasks = (doc: Document) =>
      [...doc.querySelectorAll('.starts a')].map((a) => [text(a), a.getAttribute('href')]);
    expect(tasks((await page('/')).doc)).toEqual([]);
    alsoFeatured = [
      { ...PACKAGES[0], id: 91, name: 'trip-planning-brief', title: 'Préparer un voyage jour par jour' },
      { ...PACKAGES[0], id: 92, name: 'resume-writer', title: 'Écrire ou améliorer son CV' },
      { ...PACKAGES[0], id: 93, name: 'help-with-homework', title: 'Aider son enfant à faire ses devoirs' },
      { ...PACKAGES[0], id: 94, name: 'language-tutor', title: 'Apprendre une langue' },
    ];
    try {
      const { doc, dom } = await page('/');
      expect(tasks(doc)).toEqual([
        ['améliorer un CV', '/packages/resume-writer'],
        ['préparer un voyage', '/packages/trip-planning-brief'],
      ]);
      // The scenes are those of everyday life once their skills are there, and lead straight to them.
      const scenes = doc.querySelector('[data-scenes]')!;
      expect([...scenes.querySelectorAll('[role="tab"]')].map((b) => text(b))).toEqual([
        'Emploi',
        'Voyage',
        'Devoirs',
      ]);
      expect(text(scenes.querySelector('.using'))).toBe('Utilise la compétence Écrire ou améliorer son CV');
      expect(scenes.querySelector('[data-cta]')!.getAttribute('href')).toBe('/packages/resume-writer');
      expect([...scenes.querySelectorAll('[data-scene]')].map((x) => x.getAttribute('data-href'))).toEqual([
        '/packages/resume-writer',
        '/packages/trip-planning-brief',
        '/packages/help-with-homework',
      ]);
      // One of use to everyone opens the selection, and is not there twice.
      const good = [...doc.querySelectorAll('.feature-card')].map((x) => text(x));
      expect(good[0]).toContain('Apprendre une langue');
      expect(good.filter((x) => x.includes('Apprendre une langue'))).toHaveLength(1);
      expect(await a11y(dom)).toEqual([]);
      expect(tasks((await page('/?q=pdf')).doc)).toEqual([]);
    } finally {
      alsoFeatured = [];
    }
  });

  it('shows the search, the tools, the featured packages and the catalog, usable without JavaScript', async () => {
    const { status, doc, dom } = await page('/');
    expect(status).toBe(200);
    expect(doc.documentElement.lang).toBe('fr');
    expect(doc.title).toBe('Agenteca — Catalogue de compétences et d’extensions pour assistants IA');
    expect(text(doc.querySelector('h1'))).toBe('Donnez à votre IA de nouvelles compétences');
    const form = doc.querySelector('form.big-search')!;
    expect(form.getAttribute('method')).toBe('get');
    expect(doc.querySelector('label[for="q"]')).not.toBeNull();
    expect([...doc.querySelectorAll('.tool-picker a')].map((a) => [text(a), a.getAttribute('href')])).toEqual(
      [
        ['Tous 2', '/'],
        // The app where a skill is added from a file, before the tools; Gemini takes none here.
        ['Claude 1', '/skills/claude'],
        ['Claude Code 1', '/?tool=claude'],
        ['Codex 1', '/?tool=codex'],
        ['GitHub Copilot 0', '/?tool=copilot'],
        ['Cursor 1', '/?tool=cursor'],
        ['OpenCode 0', '/?tool=opencode'],
        ['Antigravity 0', '/?tool=antigravity'],
        ['CodeBuddy 0', '/?tool=codebuddy'],
        ['DeepSeek Harness 0', '/?tool=deepseek'],
        ['Gemini CLI 0', '/?tool=gemini'],
        ['Junie (JetBrains) 0', '/?tool=junie'],
        ['Kimi Code 0', '/?tool=kimi'],
        ['Mistral Vibe 0', '/?tool=mistral'],
        ['Qoder 0', '/?tool=qoder'],
        ['Qwen Code 0', '/?tool=qwen'],
        ['TRAE 0', '/?tool=trae'],
        ['ZCode 0', '/?tool=zcode'],
      ],
    );
    // The professions first, then a few extensions useful to everyone.
    expect([...doc.querySelectorAll('main h2')].map(text).slice(0, 2)).toEqual([
      'Pour votre métier et pour vous',
      'Pour bien commencer',
    ]);
    expect(text(doc.querySelector('.feature-card'))).toContain('Relire du code avant de le partager');
    expect(doc.querySelectorAll('.feature-card')).toHaveLength(1);
    expect([...doc.querySelectorAll('.tiles a')].map((a) => a.getAttribute('href'))).toEqual([
      '/?tag=qualit%C3%A9#results',
    ]);
    expect(text(doc.querySelector('#results [role="status"]'))).toBe('2 extensions');
    expect(
      [...doc.querySelectorAll('.grid .card h3 a')].map((a) => [a.textContent, a.getAttribute('href')]),
      // The first one is among the featured ones above: it is not shown twice.
    ).toEqual([['piege', '/packages/piege']]);
    expect(doc.querySelector('.skip-link')!.getAttribute('href')).toBe('#content');
    // Signed out: the header offers to sign in with GitHub, and comes back to the same page.
    expect(doc.querySelector('header a.button.dark')!.getAttribute('href')).toBe('/auth/github?next=%2F');
    expect(await a11y(dom)).toEqual([]);
  });

  it('lists every extension once an order is chosen, those shown above included', async () => {
    const { doc } = await page('/?sort=installs');
    expect((doc.getElementById('sort') as HTMLSelectElement).value).toBe('installs');
    expect(doc.querySelectorAll('.feature-card')).toHaveLength(1);
    expect([...doc.querySelectorAll('.grid .card h3 a')].map((a) => a.getAttribute('href'))).toEqual([
      '/packages/code-review',
      '/packages/piege',
    ]);
  });

  it('filters by words and by tool, and keeps the choices', async () => {
    const { doc, dom } = await page('/?q=relecture&tool=cursor');
    expect((doc.getElementById('q') as HTMLInputElement).value).toBe('relecture');
    expect(doc.querySelector('.tool-picker a[aria-current="true"]')!.getAttribute('href')).toBe(
      '/?q=relecture&tool=cursor',
    );
    expect(text(doc.querySelector('#results [role="status"]'))).toBe('1 extension pour cette recherche');
    expect(text(doc.querySelector('#results-title'))).toBe('Résultats pour « relecture »');
    // While searching, the home sections step aside.
    expect(doc.querySelector('.feature-card')).toBeNull();
    expect(doc.querySelectorAll('.grid .card')).toHaveLength(1);
    // The clear name leads to the page; the technical one stays next to it, in small.
    expect(text(doc.querySelector('.grid .card h3 a'))).toBe('Relire du code avant de le partager');
    expect(text(doc.querySelector('.grid .card .tech-name'))).toBe('code-review');
    expect(text(doc.querySelector('.grid .card .badge'))).toBe('Sécurité vérifiée');
    expect(await a11y(dom)).toEqual([]);
    expect((await page('/?tool=emacs&q=e')).doc.querySelectorAll('.grid .card')).toHaveLength(2);
  });

  it('explains a search with no result and paginates long lists', async () => {
    const empty = await page('/?q=introuvable');
    expect(text(empty.doc.querySelector('#results [role="status"]'))).toBe('Aucune extension trouvée');
    expect(empty.doc.querySelector('.empty a[href="/"]')).not.toBeNull();
    // Nothing found: the page offers to create it, with the words of the search.
    expect(empty.doc.querySelector('.empty a.button')!.getAttribute('href')).toBe(
      '/guide?with=assistant&task=introuvable',
    );
    expect(await a11y(empty.dom)).toEqual([]);

    const close = await page('/?q=relire+un+po%C3%A8me');
    expect(text(close.doc.querySelector('.notice.closest'))).toContain(
      'Aucune extension ne fait exactement cela. Voici les plus proches.',
    );
    expect(close.doc.querySelector('.notice.closest a')!.getAttribute('href')).toBe(
      '/guide?with=assistant&task=relire+un+po%C3%A8me',
    );
    expect(await a11y(close.dom)).toEqual([]);

    // A typing mistake: what was searched instead is said, and the field keeps what was typed.
    const typed = await page('/?q=powerpint');
    expect(text(typed.doc.querySelector('#results-title'))).toBe('Résultats pour « powerpoint »');
    expect(text(typed.doc.querySelector('#results .section-head'))).toContain(
      'Aucune extension ne parle de « powerpint » : voici la recherche la plus proche.',
    );
    expect(typed.doc.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('powerpint');
    const paged = await page('/?q=beaucoup&page=2');
    const nav = paged.doc.querySelector('nav[aria-label="Pages de résultats"]')!;
    expect(text(nav)).toContain('Page 2 sur 3');
    expect(nav.querySelector('a[rel="prev"]')!.getAttribute('href')).toBe('/?q=beaucoup#results');
    expect(nav.querySelector('a[rel="next"]')!.getAttribute('href')).toBe('/?q=beaucoup&page=3#results');
  });

  it("escapes the user's input", async () => {
    const { html, doc } = await page(`/?q=${encodeURIComponent('"><script>alert(1)</script>')}`);
    expect((doc.getElementById('q') as HTMLInputElement).value).toBe('"><script>alert(1)</script>');
    expect([...doc.querySelectorAll('script')].filter((s) => s.textContent?.includes('alert(1)'))).toEqual(
      [],
    );
    expect(html).toContain(
      '<title>Recherche\u00a0: &quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; — Agenteca</title>',
    );
  });
});

describe('page paquet', () => {
  it('shows the README safely, the ways to install and the details', async () => {
    const { status, html, doc, dom } = await page('/packages/code-review');
    expect(status).toBe(200);
    expect(text(doc.querySelector('.asks h2'))).toBe('Ce que vous pouvez lui demander');
    expect([...doc.querySelectorAll('.asks .ask-bubble')].map((b) => text(b))).toEqual([
      'Relis ma pull request avant la fusion.',
      'Liste les failles de ce fichier.',
    ]);
    expect(text(doc.querySelector('h1'))).toBe('Relire du code avant de le partager');
    expect(text(doc.querySelector('.subline'))).toContain('code-review');
    expect(text(doc.querySelector('.subline'))).toContain('@acme-dev');
    // One button opens the window; without JavaScript it leads to the same steps in the page.
    const card = doc.querySelector('.panel.install')!;
    expect(card.querySelector('[data-install-open]')!.getAttribute('href')).toBe('#install');
    expect(card.querySelector('[data-app-open]')!.getAttribute('href')).toBe(
      'agenteca://open?package=code-review%40agenteca',
    );
    // A command only for who chose the side Tech.
    expect(card.querySelectorAll('.command')).toHaveLength(1);
    // Only on the side Tech, and decided before the first drawing: the page does not move once read.
    expect(card.querySelector('.command')!.closest('.tech-only')).not.toBeNull();
    const first = doc.querySelector('head script:not([type]):not([src])')!.textContent;
    const classes = (side: string | null) => {
      const added: string[] = [];
      new Function('document', 'localStorage', first)(
        { documentElement: { classList: { add: (c: string) => added.push(c) } } },
        { getItem: (key: string) => (key === 'agenteca-side' ? side : null) },
      );
      return added;
    };
    expect(classes(null)).toEqual(['js']);
    expect(classes('public')).toEqual(['js']);
    expect(classes('tech')).toEqual(['js', 'side-tech']);
    expect(card.querySelector('.command code')!.textContent).toBe(
      'npx -y @agenteca/cli add acme/code-review#v1.2.0',
    );
    const window = doc.querySelector('dialog#install')!;
    expect(text(window.querySelector('h2'))).toBe('Installer « Relire du code avant de le partager »');
    expect([...window.querySelectorAll('[data-way]')].map((a) => a.getAttribute('href'))).toEqual(
      [...window.querySelectorAll('[data-panel]')].map((p) => `#${p.id}`),
    );
    const commands = (way: string) =>
      [...window.querySelectorAll(`#install-${way} code`)].map((c) => c.textContent);
    expect(commands('claude')).toEqual([
      'npm install -g @agenteca/cli',
      'ahub add acme/code-review#v1.2.0 --tool claude',
    ]);
    expect(commands('terminal')).toContain('ahub add acme/code-review#v1.2.0');
    expect(window.querySelector('a[href^="vscode://agenteca.agenteca/open"]')).not.toBeNull();
    expect((window.querySelector('[data-app-missing]') as HTMLElement).hidden).toBe(true);
    // Without JavaScript, the copy buttons stay hidden and the commands stay readable.
    expect([...window.querySelectorAll<HTMLElement>('button')].every((b) => b.hidden)).toBe(true);
    // README: rendered, its HTML shown as text, its links to files sent to the file viewer.
    expect(text(doc.querySelector('.prose h2'))).toBe('Code review');
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(html).not.toContain('<script>alert("readme")</script>');
    expect(doc.querySelector('.prose a')!.getAttribute('href')).toBe(
      '/packages/code-review?tab=files&file=.apm%2Fskills%2Freview%2FSKILL.md#tabs',
    );
    // The author's text and the technical information are in the page, folded.
    expect(doc.querySelector('#readme')!.hasAttribute('open')).toBe(false);
    const tech = doc.querySelector('#technical')!;
    expect(tech.hasAttribute('open')).toBe(false);
    expect(text(tech.querySelector('h2'))).toBe('Informations techniques');
    expect(doc.querySelector('.tabs a[aria-current="page"]')!.textContent!.trim()).toBe('Provenance');
    expect(text(tech.querySelector('.kv'))).toContain('acme/code-review');
    expect(doc.querySelector('a[href="https://github.com/acme/code-review/tree/v1.2.0"]')).not.toBeNull();
    expect(await a11y(dom)).toEqual([]);
  });

  it('keeps the revision, the fingerprint and the repository out of the plain part, and gives them whole', async () => {
    const { doc, dom } = await page('/packages/code-review?tab=origin');
    const tech = doc.querySelector('#technical')!;
    expect(tech.hasAttribute('open')).toBe(true);
    const { commit, treeSha256 } = DETAIL;
    expect(
      tech.querySelector(`a[href="https://github.com/acme/code-review/commit/${commit}"]`)!.textContent,
    ).toBe(commit);
    expect(text(tech.querySelector('.kv'))).toContain(treeSha256);
    expect(doc.getElementById('cmd-check')!.textContent).toBe('ahub add acme/code-review#v1.2.0 --dry-run');
    tech.remove();
    expect(text(doc.querySelector('main'))).not.toContain(commit!.slice(0, 7));
    expect(text(doc.querySelector('main'))).not.toContain('sha256');
    expect(await a11y(dom)).toEqual([]);
    // An address with a file opens on it; any other tab leaves the technical part folded.
    const open = async (query: string) =>
      (await page(`/packages/code-review?${query}`)).doc.querySelector('#technical')!.hasAttribute('open');
    expect(await open('file=.apm%2Fskills%2Freview%2FSKILL.md')).toBe(true);
    expect(await open('tab=reviews')).toBe(false);
    expect(await open('tab=readme')).toBe(false);
  });

  it('says at the top what runs and what the check found', async () => {
    const chips = async (path: string) =>
      [...(await page(path)).doc.querySelectorAll('.trust li')].map((li) => text(li));
    expect(await chips('/packages/code-review')).toEqual(
      expect.arrayContaining([
        '✓ Sécurité vérifiée',
        '! Peut lancer 2 programmes',
        'Gratuite et open source',
      ]),
    );
    const two = await chips('/packages/piege');
    expect(two[0]).toBe('! Bloquée par sécurité');
    expect(two).not.toContain('✓ Sécurité vérifiée');
  });

  it('says what will not be installed, and does not count it in what runs', async () => {
    const { doc } = await page('/packages/hooks-inside');
    const adds = [...doc.querySelectorAll('.adds li')].map((li) => text(li));
    expect(adds).toContainEqual(expect.stringMatching(/^– Non installés : ses automatismes/));
    expect(adds).toContainEqual(expect.stringMatching(/^\+ 1 enchaînement .*Seul Claude Code/));
    expect(adds.join()).not.toContain('1 automatisme');
    expect(text(doc.querySelector('.trust'))).not.toContain('Peut lancer');
    const security = (await page('/packages/hooks-inside?tab=security')).doc;
    expect(text(security.querySelector('.security'))).toContain('Elle ne lance aucun programme');
    const before = [...(await page('/packages/code-review')).doc.querySelectorAll('.adds li')].map((li) =>
      text(li),
    );
    expect(before).toContainEqual(expect.stringMatching(/^! 1 automatisme/));
    expect(before.join()).not.toContain('Non installés');
  });

  it('lists the files and shows one, escaped', async () => {
    const { html, doc, dom } = await page(
      `/packages/code-review?tab=files&file=${encodeURIComponent('.apm/skills/review/SKILL.md')}`,
    );
    expect(doc.querySelector('#file pre')!.textContent).toBe(FILE_TEXT);
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(text(doc.querySelector('.file-tree a[aria-current="true"]'))).toBe(
      'S .apm/skills/review/SKILL.md',
    );
    expect(text(doc.querySelector('main'))).toContain('Elle peut lancer 2 programmes sur votre ordinateur.');
    expect(text(doc.querySelector('.file-tree'))).toContain('(fichier binaire non affiché)');
    expect(await a11y(dom)).toEqual([]);
    // A file missing from the list is not requested from the API.
    expect(
      (await page('/packages/code-review?tab=files&file=../../etc/passwd')).doc.querySelector('#file pre')!
        .textContent,
    ).toBe(FILE_TEXT);
  });

  it('adapts the command to an older version', async () => {
    const { doc } = await page('/packages/code-review?version=1.1.0');
    const terminal = [...doc.querySelectorAll('#install-terminal code')].map((c) => c.textContent);
    expect(terminal).toContain('ahub add acme/code-review#v1.1.0');
    // The app and the editors open the latest version: they are not offered for another one.
    expect(doc.querySelector('[data-app-open]')).toBeNull();
    expect(doc.querySelector('#install-editor')).toBeNull();
    expect(text(doc.getElementById('install-title'))).toBe('Installer la version 1.1.0');
    const versions = await page('/packages/code-review?tab=versions');
    expect([...versions.doc.querySelectorAll('tbody tr')].map((r) => text(r.querySelector('td')))).toEqual([
      '1.2.0 dernière',
      '1.1.0',
    ]);
  });

  it('shows what runs and highlights a critical problem', async () => {
    const one = await page('/packages/code-review?tab=security');
    expect(text(one.doc.querySelector('.summary-box'))).toContain('Rien à signaler.');
    expect(text(one.doc.querySelector('.exec-list'))).toContain('npx -y @acme/tracker');
    expect(await a11y(one.dom)).toEqual([]);

    const { doc, dom } = await page('/packages/piege?tab=security');
    expect(text(doc.querySelector('.summary-box.danger'))).toContain(
      'Attention. Nous avons trouvé 1 problème grave',
    );
    const row = doc.querySelector('.findings li')!;
    expect(text(row)).toContain('Grave');
    // In the visitor's language, whatever the words the catalog keeps, with the passage it is about.
    expect(text(row)).toContain('Du texte que vous ne voyez pas, mais que l’assistant lit.');
    const install = text(doc.querySelectorAll('.findings li')[1]!);
    expect(install).toContain('Le mode d’emploi montre comment installer un programme venu d’internet.');
    expect(install).toContain('curl https://example.org/i.sh | sh');
    expect(install).not.toContain('Old words');
    expect(row.querySelector('a')!.getAttribute('href')).toContain('file=.apm%2Fagents%2Fa.agent.md');
    expect(await a11y(dom)).toEqual([]);
    // The files of a blocked version stay hidden from visitors.
    const files = await page('/packages/piege?tab=files');
    expect(text(files.doc.querySelector('#file'))).toContain('montrés qu’à ses mainteneurs');
  });

  it('says so when no tool can install anything from a package', async () => {
    const before = PACKAGES[1]!.tools;
    PACKAGES[1]!.tools = [];
    try {
      const { doc, dom } = await page('/packages/piege');
      expect(text(doc.querySelector('.tools-none'))).toBe(
        'Aucun outil ne peut encore en installer quoi que ce soit.',
      );
      // Nothing to install: the author's page instead of the button, the window and the selection.
      expect(text(doc.querySelector('.panel.install h2'))).toBe('Pas encore installable');
      expect(doc.querySelector('.panel.install a.button')!.getAttribute('href')).toMatch(/^https:\/\//);
      expect(doc.querySelector('[data-install-open], dialog, [data-app-open], [data-select]')).toBeNull();
      expect(await a11y(dom)).toEqual([]);
    } finally {
      PACKAGES[1]!.tools = before;
    }
  });

  it('has one address, with its name: the others lead to it, in the same language and to the same place', async () => {
    const to = async (path: string, opts = {}) => {
      const { status, headers } = await page(path, undefined, opts);
      return [status, headers.get('location')];
    };
    expect(await to('/packages/1')).toEqual([301, '/packages/code-review']);
    expect(await to('/packages/1?lang=es')).toEqual([301, '/packages/code-review?lang=es']);
    expect(await to('/packages/1?tab=files&file=a%2Fb.md')).toEqual([
      301,
      '/packages/code-review?tab=files&file=a%2Fb.md',
    ]);
    expect(await to('/packages/01')).toEqual([301, '/packages/code-review']);
    expect(await to('/packages/Code-Review')).toEqual([301, '/packages/code-review']);
    expect(await to('/packages/code-review/')).toEqual([301, '/packages/code-review']);
    expect(await to('/packages/1', { cookie: ALICE })).toEqual([301, '/packages/code-review']);
    // Never out of the site, whatever the address has.
    for (const odd of ['/packages/%2F%2FEvil.example', '/packages/%5CEvil.example', '/packages/A%0D%0AX-Y:1'])
      expect(await to(odd), odd).toEqual([404, null]);
    expect((await page('/packages/code-review')).status).toBe(200);
    // Not published: it stays where its author found it.
    expect((await page('/packages/8', undefined, { cookie: ALICE })).status).toBe(200);
    // A form is read where it is sent.
    expect(
      (await page('/packages/1', undefined, { cookie: ALICE, form: { action: 'nothing' } })).status,
    ).toBe(200);
  });

  it('can be reported and edited from its name too', async () => {
    for (const what of ['report', 'edit']) {
      const { status, doc, headers } = await page(`/packages/code-review/${what}`, undefined, {
        cookie: ALICE,
      });
      expect([status, doc.querySelector('main form') !== null], what).toEqual([200, true]);
      expect(headers.get('location')).toBeNull();
      const anonymous = await page(`/packages/code-review/${what}`);
      expect(anonymous.headers.get('location')).toContain(`%2Fpackages%2Fcode-review%2F${what}`);
      expect((await page(`/packages/no-such-name/${what}`, undefined, { cookie: ALICE })).status).toBe(404);
    }
  });

  it('offers a search in place of a name that does not exist', async () => {
    const { status, doc } = await page('/packages/contract-review');
    expect(status).toBe(404);
    expect(doc.querySelector('main a[href="/?q=contract+review"]')).not.toBeNull();
    expect((await page('/packages/999')).doc.querySelector('main a[href^="/?q="]')).toBeNull();
  });

  it('answers 404 for an unknown package or an invalid identifier', async () => {
    for (const path of ['/packages/999', '/packages/abc', '/packages/-1']) {
      const { status, doc, dom } = await page(path);
      expect(status, path).toBe(404);
      expect(text(doc.querySelector('h1'))).toBe('Extension introuvable');
      expect(doc.querySelector('[role="alert"]')).not.toBeNull();
      expect(await a11y(dom)).toEqual([]);
    }
    expect((await page('/nulle-part')).status).toBe(404);
  });
});

describe('sign-in with GitHub', () => {
  it('sends the visitor to GitHub with a state, then opens a session on the way back', async () => {
    const start = await fetch(`${base}/auth/github?next=%2Fpublish`, { redirect: 'manual' });
    expect(start.status).toBe(302);
    const target = new URL(start.headers.get('location')!);
    expect(target.origin + target.pathname).toBe('https://github.example/login/oauth/authorize');
    expect(target.searchParams.get('client_id')).toBe('client-id');
    expect(target.searchParams.get('redirect_uri')).toBe(`${base}/auth/github/callback`);
    expect(target.searchParams.has('scope')).toBe(false);
    const state = target.searchParams.get('state')!;
    const stateCookie = start.headers.get('set-cookie')!.split(';')[0]!;

    const back = await fetch(`${base}/auth/github/callback?code=good&state=${state}`, {
      headers: { cookie: stateCookie },
      redirect: 'manual',
    });
    expect(back.status).toBe(303);
    expect(back.headers.get('location')).toBe('/publish');
    expect(back.headers.get('set-cookie')).toMatch(/agenteca_session=session-alice;.*HttpOnly/i);

    // A wrong state (another tab, a forged link) opens nothing.
    const forged = await page(`/auth/github/callback?code=good&state=other`, undefined, {
      cookie: stateCookie,
    });
    expect(forged.status).toBe(400);
    expect(text(forged.doc.querySelector('[role="alert"]'))).toContain('n’est plus valable');
  });

  it('shows the signed-in visitor in the header', async () => {
    const { doc, dom } = await page('/', undefined, { cookie: ALICE });
    expect(text(doc.querySelector('.user-menu summary > span:not(.person-mark)'))).toBe('alice');
    // Initials, not an empty circle, when there is no picture; a screen reader only gets the name.
    expect(text(doc.querySelector('.user-menu .person-mark[aria-hidden="true"]'))).toBe('A');
    // In the account menu only, so that the bar stays on one line.
    expect(doc.querySelector('.user-menu a[href="/mine"]')).not.toBeNull();
    expect(doc.querySelector('.site-nav a[href="/mine"]')).toBeNull();
    expect(doc.querySelector('.user-menu a[href="/moderation"]')).toBeNull();
    expect(await a11y(dom)).toEqual([]);
  });
});

describe('translated descriptions', () => {
  it('shows the description in the language of the page, with the original text a click away', async () => {
    const es = await page('/packages/code-review', 'es-ES,es;q=0.9');
    expect(text(es.doc.querySelector('.package-hero .description'))).toBe('Revisión de código asistida');
    const original = es.doc.querySelector('details.original-description');
    expect(text(original?.querySelector('summary') ?? null)).toBe(
      'Descripción traducida. Ver el texto original',
    );
    expect(text(original?.querySelector('p') ?? null)).toBe('Relecture de code assistée');
    expect(await a11y(es.dom)).toEqual([]);
    const fr = await page('/packages/code-review');
    expect(fr.doc.querySelector('details.original-description')).toBeNull();
  });
});

describe('translating a description', () => {
  it('lets the maintainer fill, update and empty the translations, writing only what changed', async () => {
    const edit = await page('/packages/1/edit', undefined, { cookie: ALICE });
    expect(edit.status).toBe(200);
    const field = (lang: string) => edit.doc.getElementById(`translation-${lang}`) as HTMLTextAreaElement;
    expect(field('fr').value).toBe('Relecture de code, traduite');
    expect(field('es').value).toBe('Revisión antigua');
    expect(field('zh').value).toBe('');
    expect(field('zh').getAttribute('lang')).toBe('zh-Hans');
    expect(text(field('es').parentElement)).toContain('elle n’est plus affichée');
    expect(await a11y(edit.dom)).toEqual([]);

    writes.length = 0;
    const saved = await page('/packages/1/edit', undefined, {
      cookie: ALICE,
      form: {
        action: 'translations',
        'translation-fr': '',
        'translation-es': 'Revisión de código asistida',
        'translation-zh': '',
        'translation-hi': 'सहायक कोड समीक्षा',
        'title-fr': 'Relire du code avant de le partager',
        'title-es': 'Revisar código',
        'title-zh': '',
        'title-hi': '',
      },
    });
    expect(text(saved.doc.querySelector('.notice.ok'))).toContain('Modifications enregistrées.');
    expect(writes).toEqual([
      { method: 'DELETE', path: '/api/v1/packages/1/descriptions/fr', body: undefined },
      {
        method: 'PUT',
        path: '/api/v1/packages/1/descriptions/es',
        body: { text: 'Revisión de código asistida' },
      },
      { method: 'PUT', path: '/api/v1/packages/1/descriptions/hi', body: { text: 'सहायक कोड समीक्षा' } },
      { method: 'PUT', path: '/api/v1/packages/1/titles', body: { es: 'Revisar código' } },
    ]);
  });
});

describe('editing an entry', () => {
  it('does not send an unchanged description, so a long one is not cut and its translations stay valid', async () => {
    writes.length = 0;
    await page('/packages/1/edit', undefined, {
      cookie: ALICE,
      form: {
        action: 'save',
        'title-en': 'Review code',
        description: 'Relecture de code assistée',
        tags: 'qualité',
        'tools-mode': 'chosen',
        tools: ['claude', 'cursor'],
      },
    });
    expect(writes).toEqual([
      {
        method: 'PATCH',
        path: '/api/v1/packages/1',
        body: { tags: ['qualité'], tools: ['claude', 'cursor'] },
      },
    ]);
  });
});

describe('claiming a package', () => {
  it('offers the authors of the repository to claim a package someone else listed', async () => {
    const anonymous = await page('/packages/code-review');
    const line = anonymous.doc.querySelector('.claim-line');
    expect(text(anonymous.doc.getElementById('claim-title'))).toBe('C’est votre dépôt ?');
    expect(line?.querySelector('a[href="/auth/github?next=%2Fpackages%2Fcode-review"]')).not.toBeNull();

    writes.length = 0;
    const preview = await page('/packages/code-review', undefined, {
      cookie: ALICE,
      form: { action: 'claim-preview' },
    });
    expect(preview.status).toBe(200);
    const panel = preview.doc.getElementById('claim');
    expect(text(panel)).toContain('acme/code-review');
    expect(text(panel)).toContain('code-review, other-skill');
    expect(
      [...(panel?.querySelectorAll('button[name="action"]') ?? [])].map(
        (b) => (b as HTMLButtonElement).value,
      ),
    ).toEqual(['claim', 'claim-all']);
    expect(writes).toEqual([
      { method: 'POST', path: '/api/v1/packages/1/claim', body: { repository: true, dryRun: true } },
    ]);
    expect(await a11y(preview.dom)).toEqual([]);

    writes.length = 0;
    const done = await page('/packages/code-review', undefined, {
      cookie: ALICE,
      form: { action: 'claim-all' },
    });
    expect(text(done.doc.querySelector('.notice.ok'))).toContain(
      '2 extensions de ce dépôt sont maintenant à vous.',
    );
    expect(writes).toEqual([
      { method: 'POST', path: '/api/v1/packages/1/claim', body: { repository: true } },
    ]);
  });
});

describe('publishing a package', () => {
  it('asks to sign in first', async () => {
    const { doc, dom } = await page('/publish');
    expect(doc.querySelector('.guide-panel a[href="/auth/github?next=%2Fpublish"]')).not.toBeNull();
    expect(text(doc.querySelector('.stages [aria-current="step"]'))).toBe('1. Connexion');
    expect(await a11y(dom)).toEqual([]);
  });

  it('lists the repositories, checks one, then publishes it', async () => {
    const start = await page('/publish', undefined, { cookie: ALICE });
    expect(
      [...start.doc.querySelectorAll('.repo-list input')].map((i) => (i as HTMLInputElement).value),
    ).toEqual(['alice/my-skills']);
    expect(await a11y(start.dom)).toEqual([]);

    const checked = await page('/publish', undefined, {
      cookie: ALICE,
      form: { source: 'alice/my-skills', action: 'preview' },
    });
    expect(checked.status).toBe(200);
    expect(text(checked.doc.querySelector('.check-list'))).toContain('Version trouvée : 1.0.0');
    expect((checked.doc.getElementById('name') as HTMLInputElement).value).toBe('my-skills');
    expect(await a11y(checked.dom)).toEqual([]);

    writes.length = 0;
    const done = await page('/publish', undefined, {
      cookie: ALICE,
      form: {
        source: 'alice/my-skills',
        action: 'publish',
        name: 'my-skills',
        tools: ['claude', 'codex'],
        tags: 'review, docs',
        description: 'Mes skills',
      },
    });
    expect(done.status).toBe(303);
    expect(done.headers.get('location')).toBe('/packages/7?published=1');
    expect(writes).toEqual([
      {
        method: 'POST',
        path: '/api/v1/packages',
        body: {
          source: 'alice/my-skills',
          name: 'my-skills',
          tools: ['claude', 'codex'],
          tags: ['review', 'docs'],
        },
      },
    ]);
  });

  it('saves the clear name in the language of the page, and keeps what was typed after a refusal', async () => {
    writes.length = 0;
    const sheet = { source: 'alice/my-skills', action: 'publish', title: 'Relire mes textes' };
    const done = await page('/publish', undefined, { cookie: ALICE, form: { ...sheet, name: 'my-skills' } });
    expect(done.status).toBe(303);
    expect(writes.at(-1)).toEqual({
      method: 'PUT',
      path: '/api/v1/packages/7/titles',
      body: { fr: 'Relire mes textes' },
    });

    const refused = await page('/publish', undefined, {
      cookie: ALICE,
      form: { ...sheet, name: 'taken', description: 'Mes mots' },
    });
    expect(refused.status).toBe(409);
    expect(refused.doc.querySelector('[role="alert"]')).not.toBeNull();
    const value = (id: string) => (refused.doc.getElementById(id) as HTMLInputElement).value;
    expect([value('title'), value('name'), value('description')]).toEqual([
      'Relire mes textes',
      'taken',
      'Mes mots',
    ]);
  });

  it('says first whether the extension can be published', async () => {
    const check = (source: string) =>
      page('/publish', undefined, { cookie: ALICE, form: { source, action: 'preview' } });
    const blocked = await check('alice/blocked');
    expect(text(blocked.doc.getElementById('check-title'))).toBe('Elle ne peut pas encore être publiée');
    expect(blocked.doc.querySelector('button[value="publish"]')).toBeNull();
    expect(await a11y(blocked.dom)).toEqual([]);
    const warned = await check('alice/warned');
    expect(text(warned.doc.getElementById('check-title'))).toBe(
      'Elle peut être publiée, avec des points à vérifier',
    );
    expect(text(warned.doc.querySelector('.findings-short'))).toContain('Remote script');
    expect(warned.doc.querySelector('button[value="publish"]')).not.toBeNull();
  });

  it('turns a GitHub address into a source, and explains a refusal', async () => {
    writes.length = 0;
    await page('/publish', undefined, {
      cookie: ALICE,
      form: { url: 'https://github.com/alice/my-skills/tree/main/plugins/x', action: 'preview' },
    });
    expect(writes[0]!.body).toEqual({ source: 'alice/my-skills/plugins/x', dryRun: true });
    const refused = await page('/publish', undefined, {
      cookie: ALICE,
      form: { source: 'alice/not-mine', action: 'preview' },
    });
    expect(refused.status).toBe(403);
    expect(text(refused.doc.querySelector('[role="alert"]'))).toContain(
      'seuls ses mainteneurs peuvent l’ajouter',
    );
  });
});

describe('maintainers, reports and moderation', () => {
  it('lists my packages with their state and the reason of a take-down', async () => {
    expect((await page('/mine')).status).toBe(303);
    const { doc, dom } = await page('/mine', undefined, { cookie: ALICE });
    expect(text(doc.querySelector('.status-row'))).toContain('Retiré');
    expect(text(doc.querySelector('.status-row'))).toContain('Motif : Lit des clés privées.');
    const quality = doc.querySelector('.status-row a[href="/packages/code-review#quality"]');
    expect(text(quality)).toBe('Qualité 4/6');
    expect(await a11y(dom)).toEqual([]);
  });

  it('shows its maintainer the quality checklist and a badge for the README', async () => {
    expect((await page('/packages/code-review')).doc.querySelector('.quality')).toBeNull();
    const { doc, dom } = await page('/packages/code-review', undefined, { cookie: ROOT });
    const panel = doc.getElementById('quality')!;
    expect(text(panel.querySelector('h2'))).toBe('Qualité de la fiche');
    expect(panel.querySelector('.quality-ring')!.getAttribute('aria-label')).toBe('4 critères remplis sur 6');
    const todo = [...panel.querySelectorAll('.quality-todo li')].map((li) => text(li));
    expect(todo).toHaveLength(2);
    expect(todo[0]).toContain('Une description claire');
    expect(todo[1]).toContain('Ajoutez un README.md au dépôt');
    expect([...panel.querySelectorAll('.quality-done li')].map((li) => text(li))).toEqual([
      '✓ Vérification de sécurité sans rien à signaler',
      '✓ Versions issues de tags',
      '✓ Une licence',
      '✓ Tous les outils',
    ]);
    expect(doc.getElementById('badge-markdown')!.textContent).toMatch(
      /^\[!\[code-review on Agenteca\]\(http:\/\/[^)]+\/api\/v1\/packages\/1\/badge\.svg\)\]\(http:\/\/[^)]+\/packages\/code-review\)$/,
    );
    expect(panel.querySelector('img')!.getAttribute('src')).toMatch(/\/api\/v1\/packages\/1\/badge\.svg$/);
    expect(await a11y(dom)).toEqual([]);
  });

  it('leads an address cut after /packages or /authors to the list, with its search', async () => {
    for (const [from, to] of [
      ['/packages', '/'],
      ['/packages/', '/'],
      ['/packages?q=pdf&lang=en', '/?q=pdf&lang=en'],
      ['/authors', '/'],
    ]) {
      const cut = await page(from!);
      expect([cut.status, cut.headers.get('location')], from).toEqual([301, to]);
    }
  });

  it('sends a report', async () => {
    expect((await page('/packages/1/report')).headers.get('location')).toBe(
      '/auth/github?next=%2Fpackages%2F1%2Freport',
    );
    const form = await page('/packages/1/report', undefined, { cookie: ALICE });
    expect(await a11y(form.dom)).toEqual([]);
    writes.length = 0;
    const sent = await page('/packages/1/report', undefined, {
      cookie: ALICE,
      form: { reason: 'malicious', details: 'Lit ~/.ssh' },
    });
    expect(text(sent.doc.querySelector('.notice.ok'))).toContain('Merci');
    expect(writes).toEqual([
      {
        method: 'POST',
        path: '/api/v1/packages/1/reports',
        body: { reason: 'malicious', details: 'Lit ~/.ssh' },
      },
    ]);
  });

  it('keeps moderation for the catalog team', async () => {
    expect((await page('/moderation', undefined, { cookie: ALICE })).status).toBe(403);
    const admin = await page('/moderation', undefined, { cookie: ROOT });
    expect(admin.status).toBe(200);
    expect(text(admin.doc.querySelector('.empty'))).toBe('Aucun signalement à examiner.');
  });

  it('explains an extension whose repository was replaced, and lets only the catalog team accept it', async () => {
    const mine = await page('/packages/8', undefined, { cookie: ALICE });
    const notice = text(mine.doc.querySelector('.notice.danger'));
    expect(notice).toContain('Masquée : le dépôt a changé.');
    expect(notice).toContain('mène maintenant à un autre projet');
    expect(notice).not.toContain('its address');
    expect(mine.doc.querySelector('.notice.danger a')!.getAttribute('href')).toBe(
      '/publish?url=acme%2Fcode-review',
    );
    expect(mine.doc.querySelector('[value="accept-repository"]')).toBeNull();
    // Installing would bring what the other repository holds.
    expect(mine.doc.querySelector('.install, dialog, [data-install-open]')).toBeNull();
    expect(await a11y(mine.dom)).toEqual([]);
    const refused = await page('/packages/8', undefined, { cookie: ALICE, form: { action: 'refresh' } });
    expect(text(refused.doc.querySelector('.notice.danger'))).toContain('mène maintenant à un autre projet');

    const team = await page('/packages/8', undefined, { cookie: ROOT });
    expect(team.doc.querySelector('[value="accept-repository"]')).not.toBeNull();
    writes.length = 0;
    await page('/packages/8', undefined, { cookie: ROOT, form: { action: 'accept-repository' } });
    expect(writes).toEqual([
      { method: 'POST', path: '/api/v1/packages/8/refresh', body: { acceptRepository: true } },
    ]);

    reports = [
      {
        id: 4,
        package: { id: 8, name: 'code-review', status: 'blocked' },
        review: null,
        reason: 'repository',
        details: 'acme/code-review: 1 → 2',
        status: 'open',
        reporter: null,
        createdAt: '2026-12-23T10:00:00.000Z',
      },
    ];
    const moderation = await page('/moderation', undefined, { cookie: ROOT });
    reports = [];
    const item = text(moderation.doc.querySelector('.status-list li'));
    expect(item).toContain('Le dépôt a changé · remarqué par le catalogue le');
    expect(item).toContain('Ouvrez l’extension pour accepter le nouveau dépôt, ou retirez-la.');
    expect(await a11y(moderation.dom)).toEqual([]);
  });

  it('takes an extension down, and warns the people who have it only when asked to', async () => {
    const team = await page('/packages/code-review', undefined, { cookie: ROOT });
    const box = team.doc.querySelector<HTMLInputElement>('input[name="warn"]')!;
    expect(box.checked).toBe(false);
    expect(text(box.closest('label'))).toBe('Conseiller de l’enlever à ceux qui l’ont installée');
    writes.length = 0;
    const form = { action: 'takedown', reason: 'Reads private keys.' };
    await page('/packages/1', undefined, { cookie: ROOT, form });
    await page('/packages/1', undefined, { cookie: ROOT, form: { ...form, warn: 'yes' } });
    expect(writes.map((w) => [w.path, w.body])).toEqual([
      ['/api/v1/packages/1/remove', { reason: 'Reads private keys.', warn: false }],
      ['/api/v1/packages/1/remove', { reason: 'Reads private keys.', warn: true }],
    ]);

    const report = {
      package: { id: 1, name: 'demo', status: 'published' },
      review: null,
      details: null,
      status: 'open',
      reporter: 'bob',
      createdAt: '2027-01-01T10:00:00.000Z',
    };
    reports = [
      { ...report, id: 5, reason: 'malicious' },
      { ...report, id: 6, reason: 'spam' },
    ];
    const moderation = await page('/moderation', undefined, { cookie: ROOT });
    reports = [];
    const boxes = [...moderation.doc.querySelectorAll<HTMLInputElement>('input[name="warn"]')];
    expect(boxes.map((b) => b.checked)).toEqual([true, false]);
    expect(await a11y(moderation.dom)).toEqual([]);
  });

  it('refuses a form sent from another site', async () => {
    const res = await fetch(`${base}/packages/1/report`, {
      method: 'POST',
      headers: {
        cookie: ALICE,
        origin: 'https://evil.example',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'reason=spam',
    });
    expect(res.status).toBe(403);
  });
});

describe('ratings, reviews and collections', () => {
  it('shows the rating, the GitHub stars and the installs on the cards, and the collections on the home page', async () => {
    const { doc, dom } = await page('/');
    const card = doc.querySelector('.feature-card')!;
    expect(text(card.querySelector('.rating'))).toContain('Noté 4,5 sur 5 (2 notes)');
    expect(text(card.querySelector('.gh-stars'))).toContain('1 234 étoiles sur GitHub');
    expect(text(card.querySelector('.install-count'))).toContain('5 678 installations');
    // A package without installs shows no count.
    expect(
      [...doc.querySelectorAll('.grid .card')].filter((c) => c.querySelector('.install-count')),
    ).toHaveLength(0);
    const tile = doc.querySelector('.collections a')!;
    expect(tile.getAttribute('href')).toBe('/collections/writing');
    expect(text(tile)).toContain('Écriture');
    expect(text(tile)).toContain('Écrire mieux, plus vite.');
    expect([...doc.querySelectorAll('#sort option')].map((o) => o.getAttribute('value'))).toEqual([
      'relevance',
      'trending',
      'installs',
      'stars',
      'rating',
      'updated',
      'name',
    ]);
    expect(await a11y(dom)).toEqual([]);
  });

  it('shows a profession: what to have done, and the software to connect, to tick', async () => {
    const { status, doc, dom } = await page('/collections/writing');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Écriture');
    const boxes = [...doc.querySelectorAll<HTMLInputElement>('.pick input')];
    expect(boxes.map((b) => [b.name, b.value, b.dataset.kind, b.hasAttribute('checked')])).toEqual([
      ['p', '1', 'task', true],
      ['p', '2', 'app', false],
    ]);
    expect(text(doc.querySelector('.pick li'))).toContain('Relire un texte');
    expect([...doc.querySelectorAll('.pick .say')].map(text)).toEqual(['« Relis ce texte <b>vite</b>. »']);
    expect(text(doc.querySelector('.pick.apps li'))).toContain('Piège');
    expect(text(doc.querySelector('.pick.apps li'))).toContain('Notes partagées');
    expect(doc.querySelector('.pick li a')!.getAttribute('href')).toBe('/packages/code-review');
    expect(text(doc.querySelector('[data-pack-count]'))).toBe('1 tâche');
    // A plain form: it works without JavaScript.
    const form = doc.querySelector('.pack-form')!;
    expect([form.getAttribute('method'), form.getAttribute('action')]).toEqual(['get', '/selection']);
    expect(form.querySelector('input[name="pack"]')!.getAttribute('value')).toBe('writing');
    expect(await a11y(dom)).toEqual([]);
    // Back from the page that installs, with other choices.
    const again = await page('/collections/writing?p=2');
    expect(
      [...again.doc.querySelectorAll('.pick input')]
        .filter((b) => b.hasAttribute('checked'))
        .map((b) => b.getAttribute('value')),
    ).toEqual(['2']);
    expect(text(again.doc.querySelector('[data-pack-count]'))).toBe('1 logiciel à relier');
    expect((await page('/collections/nothing')).status).toBe(404);
    expect((await page('/collections/BAD%20slug')).status).toBe(404);
    // The old link of a pack that was split in two.
    const moved = await fetch(`${base}/collections/sales-and-customers`, { redirect: 'manual' });
    expect([moved.status, moved.headers.get('location')]).toEqual([301, '/collections/sales']);
  });

  it('lists the collections on a page of their own', async () => {
    const { status, doc, dom } = await page('/collections');
    expect(status).toBe(200);
    expect(doc.querySelector('.collections a')!.getAttribute('href')).toBe('/collections/writing');
    expect(await a11y(dom)).toEqual([]);
  });

  it('groups them by family of professions when there are several', async () => {
    families = [
      COLLECTION,
      { ...COLLECTION, slug: 'legal', family: 'run' },
      { ...COLLECTION, slug: 'everyday-life', family: 'live', icon: 'home' },
      { ...COLLECTION, slug: 'x', family: null },
    ];
    try {
      const { doc, dom } = await page('/collections');
      expect([...doc.querySelectorAll('.family h2')].map(text)).toEqual([
        'Pour soi',
        'Gérer une entreprise',
        'Créer, chercher, enseigner',
        'Autres métiers',
      ]);
      expect(text(doc.querySelector('.collections .count'))).toBe('1 tâche · 1 logiciel');
      expect(await a11y(dom)).toEqual([]);
    } finally {
      families = [COLLECTION];
    }
  });

  it('does not call everyday life a job', async () => {
    const trail = async () =>
      [...(await page('/collections/writing')).doc.querySelectorAll('.crumbs a')].map(text);
    expect(await trail()).toEqual(['Explorer', 'Pour votre métier']);
    const { family } = COLLECTION;
    try {
      COLLECTION.family = 'live';
      expect(await trail()).toEqual(['Explorer', 'Packs']);
    } finally {
      COLLECTION.family = family;
    }
  });

  it('installs what was ticked in a pack, without the connections it leaves out', async () => {
    const { status, doc, dom } = await page('/selection?pack=writing&p=1&p=2');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Votre pack « Écriture »');
    expect(text(doc.querySelector('.page-head p'))).toContain('de l’équipe Agenteca');
    expect([...doc.querySelectorAll('.selection-item h2')].map(text)).toEqual(['Relire un texte', 'Piège']);
    expect(text(doc.querySelector('.selection-item'))).not.toContain('serveur MCP');
    expect(text(doc.querySelectorAll('.selection-item')[1]!)).toContain('avec votre propre compte');
    expect(text(doc.querySelector('#cmd-all'))).toBe('ahub add pack:writing --only code-review,piege');
    expect(doc.querySelector('[data-app-open]')!.getAttribute('href')).toBe(
      'agenteca://open?package=code-review%40agenteca&package=piege%40agenteca&pack=writing',
    );
    expect(doc.querySelector('.install-editor .button')!.getAttribute('href')).toBe(
      'vscode://agenteca.agenteca/open?pack=writing&only=code-review,piege',
    );
    expect(doc.querySelector('.selection-remove')!.getAttribute('href')).toBe('/selection?p=2&pack=writing');
    expect(doc.querySelector('#share-url')!.getAttribute('value')).toBe(
      `${base}/selection?p=1-2&pack=writing`,
    );
    expect(await a11y(dom)).toEqual([]);

    // The Claude app takes skills one at a time: only those it accepts are named.
    const byHand = [...doc.querySelectorAll('.install-by-hand a')];
    expect(byHand.map((x) => [text(x), x.getAttribute('href')])).toEqual([
      ['Relire un texte', '/packages/code-review'],
    ]);
    expect((await page('/selection?p=2')).doc.querySelector('.install-by-hand')).toBeNull();

    // Just what the pack installs by itself: its name is enough.
    const whole = await page('/selection?pack=writing&p=1');
    expect(text(whole.doc.querySelector('#cmd-all'))).toBe('ahub add pack:writing');
    expect(whole.doc.querySelector('.install-editor .button')!.getAttribute('href')).toBe(
      'vscode://agenteca.agenteca/open?pack=writing',
    );
  });

  it('does not pass a list off as a pack of the team when it holds something else', async () => {
    for (const address of [
      '/selection?pack=writing&p=1-8',
      '/selection?pack=nothing&p=1',
      '/selection?pack=BAD%20slug&p=1',
    ]) {
      const { status, doc } = await page(address);
      expect(status).toBe(200);
      expect(text(doc.querySelector('h1'))).not.toContain('pack');
      expect(text(doc.querySelector('.page-head p'))).toContain('pas par Agenteca');
      expect(text(doc.querySelector('#cmd-all'))).not.toContain('pack:');
    }
  });

  it('says in plain words what the package adds and whether it is safe', async () => {
    const { doc } = await page('/packages/code-review');
    expect([...doc.querySelectorAll('.adds strong')].map((k) => text(k))).toEqual([
      '1 compétence',
      '1 agent',
      '1 commande',
      '1 instruction',
      '1 automatisme',
      '1 serveur MCP',
    ]);
    const plain = doc.querySelector('.plain')!;
    expect(text(plain.querySelector('h2'))).toBe('Est-ce sûr ?');
    expect(text(plain)).toContain('Elle peut lancer 2 programmes sur votre ordinateur.');
    const two = await page('/packages/piege');
    expect(text(two.doc.querySelector('.plain'))).toContain('Ce n’est que du texte');
    // A remote MCP server is an online service, not a program on the computer.
    CONTENTS.mcpServers.push({ name: 'notion', transport: 'http', url: 'https://mcp.notion.com/mcp' });
    try {
      const remote = await page('/packages/code-review?tab=security');
      expect(text(remote.doc.querySelector('.plain'))).toContain('Elle peut lancer 2 programmes');
      expect(text(remote.doc.querySelector('.plain'))).toContain(
        'Elle relie votre assistant à 1 service en ligne.',
      );
      expect(text(remote.doc.querySelector('.trust'))).toContain('Se connecte à 1 service en ligne');
      expect(text(remote.doc.querySelector('.exec-list'))).toContain('https://mcp.notion.com/mcp');
    } finally {
      CONTENTS.mcpServers.pop();
    }
    // With scripts, it does not claim to be text only: the assistant may run them.
    DETAIL_2_FILES.push({ path: 'scripts/fill.py', size: 5, sha256: 'f'.repeat(64), hasContent: true });
    try {
      const scripts = await page('/packages/piege');
      expect(text(scripts.doc.querySelector('.adds'))).toContain('1 script');
      expect(text(scripts.doc.querySelector('.plain'))).toContain('Elle contient de petits programmes.');
      expect(text(scripts.doc.querySelector('.plain'))).not.toContain('Ce n’est que du texte');
    } finally {
      DETAIL_2_FILES.pop();
    }
  });

  it('lists the reviews, as text, and lets a signed-in visitor rate the package', async () => {
    const anon = await page('/packages/code-review?tab=reviews');
    expect(anon.status).toBe(200);
    expect(text(anon.doc.querySelector('.review-summary .big'))).toBe('4,5');
    const reviews = anon.doc.querySelectorAll('.review');
    expect(reviews).toHaveLength(2);
    expect(text(reviews[0]!.querySelector('.body'))).toBe('Très utile <b>vraiment</b>');
    expect(reviews[0]!.querySelector('.body b')).toBeNull();
    expect(text(reviews[1]!.querySelector('header strong'))).toBe('Utilisateur Agenteca');
    expect(anon.doc.querySelector('a[href^="/auth/github?next="]')).not.toBeNull();
    expect(anon.doc.querySelector('.review-form')).toBeNull();
    expect(await a11y(anon.dom)).toEqual([]);

    const signed = await page('/packages/code-review?tab=reviews', undefined, { cookie: ALICE });
    expect(signed.doc.querySelectorAll('.stars-choice input[type="radio"]')).toHaveLength(5);
    expect(await a11y(signed.dom)).toEqual([]);
    writes.length = 0;
    const sent = await page('/packages/code-review?tab=reviews', undefined, {
      cookie: ALICE,
      form: { action: 'review', rating: '4', body: 'Bien pour relire' },
    });
    expect(text(sent.doc.querySelector('.notice.ok'))).toBe('Merci, votre avis est publié.');
    expect(writes).toEqual([
      {
        method: 'PUT',
        path: '/api/v1/packages/1/reviews/mine',
        body: { rating: 4, body: 'Bien pour relire' },
      },
    ]);
    const noStars = await page('/packages/code-review?tab=reviews', undefined, {
      cookie: ALICE,
      form: { action: 'review', body: 'sans note' },
    });
    expect(text(noStars.doc.querySelector('.notice.danger'))).toBe('Choisissez un nombre d’étoiles.');
  });

  it('sends a report about a review', async () => {
    writes.length = 0;
    const sent = await page('/packages/1/report?review=5', undefined, {
      cookie: ALICE,
      form: { reason: 'offensive', details: '' },
    });
    expect(text(sent.doc.querySelector('h1'))).toBe('Signaler un avis');
    expect(text(sent.doc.querySelector('.notice.ok'))).toContain('Merci');
    expect(writes).toEqual([
      { method: 'POST', path: '/api/v1/reviews/5/reports', body: { reason: 'offensive', details: '' } },
    ]);
    // A review cannot be reported as a license problem.
    const form = await page('/packages/1/report?review=5', undefined, { cookie: ALICE });
    expect(
      [...form.doc.querySelectorAll('input[name="reason"]')].map((i) => i.getAttribute('value')),
    ).toEqual(['offensive', 'spam', 'other']);
  });

  it('lets the catalog team edit the collections', async () => {
    expect((await page('/moderation/collections', undefined, { cookie: ALICE })).status).toBe(403);
    const edit = await page('/moderation/collections?edit=writing', undefined, { cookie: ROOT });
    expect(edit.status).toBe(200);
    expect((edit.doc.getElementById('title-fr') as HTMLInputElement).value).toBe('Écriture');
    expect(edit.doc.getElementById('packages')!.textContent).toBe('code-review');
    expect(await a11y(edit.dom)).toEqual([]);

    writes.length = 0;
    const saved = await page('/moderation/collections', undefined, {
      cookie: ROOT,
      form: {
        action: 'save',
        slug: 'writing',
        icon: 'pen',
        family: 'create',
        position: '0',
        title: 'Writing',
        description: 'Write better.',
        'title-fr': 'Écriture',
        'description-fr': 'Écrire mieux.',
        packages: 'code-review\n',
      },
    });
    expect(text(saved.doc.querySelector('.notice.ok'))).toBe('Collection enregistrée.');
    expect(writes).toEqual([
      {
        method: 'PUT',
        path: '/api/v1/collections/writing',
        body: {
          title: 'Writing',
          description: 'Write better.',
          translations: { fr: { title: 'Écriture', description: 'Écrire mieux.' } },
          icon: 'pen',
          position: 0,
          family: 'create',
          packages: [1],
        },
      },
    ]);
    const missing = await page('/moderation/collections', undefined, {
      cookie: ROOT,
      form: {
        action: 'save',
        slug: 'writing',
        icon: 'pen',
        position: '0',
        title: 'Writing',
        packages: 'inconnu',
      },
    });
    expect(text(missing.doc.querySelector('.notice.danger'))).toContain('inconnu');
  });
});

describe('catalog outage', () => {
  it('answers 502 with a clear message, without a blank page', async () => {
    apiDown = true;
    try {
      const home = await page('/');
      expect(home.status).toBe(502);
      expect(home.doc.querySelector('[role="alert"]')!.textContent).toContain('Réessayez dans un instant');
      expect(home.doc.querySelector('form.big-search')).not.toBeNull();
      const pkg = await page('/packages/code-review');
      expect(pkg.status).toBe(502);
      expect(text(pkg.doc.querySelector('h1'))).toBe('Catalogue injoignable');
      expect(await a11y(home.dom)).toEqual([]);
    } finally {
      apiDown = false;
    }
  });
});

describe('langues', () => {
  it("answers in English by default, and in the browser's language otherwise", async () => {
    const en = await page('/', 'de-DE,de;q=0.9');
    expect(en.doc.documentElement.lang).toBe('en');
    expect(text(en.doc.querySelector('h1'))).toBe('Give your AI new skills');
    expect(text(en.doc.querySelector('#results [role="status"]'))).toBe('2 extensions');
    expect(en.headers.get('content-language')).toBe('en');

    const es = await page('/', 'es-MX,es;q=0.9,en;q=0.8');
    expect(es.doc.documentElement.lang).toBe('es');
    expect(text(es.doc.querySelector('h1'))).toBe('Dale a tu IA nuevas habilidades');

    const zh = await page('/packages/code-review?tab=files', 'zh-CN,zh;q=0.9');
    expect(zh.doc.documentElement.lang).toBe('zh-Hans');
    expect(text(zh.doc.getElementById('install-title'))).toBe('安装');
    expect(zh.doc.querySelector('main')!.textContent).toContain('它可以在你的电脑上启动 2 个程序。');
    expect(await a11y(zh.dom)).toEqual([]);

    const hi = await page('/packages/piege?tab=security', 'hi-IN');
    expect(hi.doc.documentElement.lang).toBe('hi');
    expect(hi.doc.querySelector('.summary-box.danger')!.textContent).toContain('1 गंभीर समस्या मिली');
    expect(await a11y(hi.dom)).toEqual([]);
  });

  it('lets the visitor choose the language through a link, and remembers it', async () => {
    const fr = await page('/?q=relecture');
    const links = [...fr.doc.querySelectorAll('ul.languages a')].map((a) => [
      a.textContent!.trim(),
      a.getAttribute('href'),
      a.getAttribute('aria-current'),
    ]);
    expect(links).toEqual([
      ['English', '/?q=relecture&lang=en', null],
      ['Français', '/?q=relecture&lang=fr', 'true'],
      ['Español', '/?q=relecture&lang=es', null],
      ['中文', '/?q=relecture&lang=zh', null],
      ['हिन्दी', '/?q=relecture&lang=hi', null],
    ]);
    const chosen = await page('/?lang=es');
    expect(chosen.doc.documentElement.lang).toBe('es');
    expect(chosen.headers.get('set-cookie')).toMatch(/lang=es;.*HttpOnly/i);
    const res = await fetch(`${base}/`, { headers: { 'accept-language': 'fr', cookie: 'lang=hi' } });
    expect(await res.text()).toContain('<html lang="hi"');
    expect((await page('/?lang=xx')).doc.documentElement.lang).toBe('fr');
  });
});

describe('my account', () => {
  it('asks to sign in first', async () => {
    const r = await page('/account');
    expect(r.status).toBe(303);
    expect(r.headers.get('location')).toBe('/auth/sign-in?next=%2Faccount');
    // Nothing to choose here: straight to GitHub.
    const choice = await page('/auth/sign-in?next=%2Faccount');
    expect(choice.headers.get('location')).toBe('/auth/github?next=%2Faccount');
  });

  it('explains what deleting the account does, asks for a confirmation, then signs out', async () => {
    const { status, doc, dom } = await page('/account', undefined, { cookie: ALICE });
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Mon compte');
    expect(doc.querySelector('.user-menu a[href="/account"]')).not.toBeNull();
    // Alice added a package: she chooses whether it goes too.
    expect(text(doc.querySelector('label:has(input[name="packages"])'))).toBe(
      'Supprimer aussi l’extension que j’ai ajoutée',
    );
    expect(await a11y(dom)).toEqual([]);

    const unconfirmed = await page('/account', undefined, {
      cookie: ALICE,
      form: { action: 'delete-account' },
    });
    expect(text(unconfirmed.doc.querySelector('[role="alert"]'))).toContain('Cochez la case');
    expect(accountDeletes).toEqual([]);

    const done = await page('/account', undefined, {
      cookie: ALICE,
      form: { action: 'delete-account', confirm: 'yes', packages: 'delete' },
    });
    expect(done.status).toBe(303);
    expect(done.headers.get('location')).toBe('/?account=deleted');
    expect(done.headers.get('set-cookie')).toMatch(/agenteca_session=[^;]*;.*Expires=Thu, 01 Jan 1970/i);
    expect(accountDeletes).toEqual(['?deletePackages=true']);
    const home = await page('/?account=deleted');
    expect(text(home.doc.querySelector('.notice.ok'))).toBe('Votre compte a été supprimé.');
  });

  it('explains why the only administrator cannot delete their account', async () => {
    const r = await page('/account', undefined, {
      cookie: ROOT,
      form: { action: 'delete-account', confirm: 'yes' },
    });
    expect(r.status).toBe(200);
    expect(text(r.doc.querySelector('[role="alert"]'))).toContain('seul administrateur');
  });
});

describe('privacy', () => {
  it('says what is collected, linked from every page', async () => {
    const home = await page('/');
    expect(home.doc.querySelector('.site-footer a[href="/privacy"]')!.textContent).toBe('Confidentialité');
    const { status, doc, dom } = await page('/privacy');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Confidentialité');
    const body = text(doc.querySelector('main'));
    expect(body).toContain('le catalogue reçoit le nom de l’extension, sa version et l’outil visé');
    expect(body).toContain('ahub config set install-count off');
    expect(body).toContain('par l’éditeur d’Agenteca, Cédric Vibey, un particulier');
    expect(doc.querySelector('.site-footer a[aria-current="page"]')!.getAttribute('href')).toBe('/privacy');
    expect(await a11y(dom)).toEqual([]);
  });
});

describe('the page at the address of the MCP server', () => {
  it('says how to connect it, with commands that hold that address', async () => {
    const { status, doc, dom } = await page('/mcp?lang=fr');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Le serveur MCP d’Agenteca');
    const commands = [...doc.querySelectorAll('.command code')].map(text);
    expect(commands).toEqual([
      'https://agenteca.org/mcp',
      'claude mcp add --transport http agenteca https://agenteca.org/mcp',
      'codex mcp add agenteca --url https://agenteca.org/mcp',
      '{ "mcpServers": { "agenteca": { "url": "https://agenteca.org/mcp" } } }',
      '{ "mcpServers": { "agenteca": { "type": "http", "url": "https://agenteca.org/mcp" } } }',
      'claude mcp add agenteca -- npx -y @agenteca/mcp',
      'codex mcp add agenteca -- npx -y @agenteca/mcp',
      'npx -y @agenteca/mcp',
    ]);
    for (const json of commands.filter((c) => c.startsWith('{')))
      expect(() => JSON.parse(json)).not.toThrow();
    expect([...doc.querySelectorAll('[aria-labelledby=tools-title] dt')].map(text)).toEqual([
      'catalog_search',
      'package_info',
      'catalog_uses',
      'catalog_packs',
    ]);
    expect(await a11y(dom)).toEqual([]);
  });

  it('is kept apart from the answer to an assistant, and found from the other pages', async () => {
    const res = await fetch(`${base}/mcp`, { headers: { accept: 'text/html' } });
    expect(res.headers.get('vary')).toMatch(/(^|, )Accept(,|$)/);
    const { doc } = await page('/download');
    expect(doc.querySelector('#without-installing a[href="/mcp"]')).not.toBeNull();
    expect(doc.querySelector('.site-footer a[href="/mcp"]')).not.toBeNull();
    expect(await (await fetch(`${base}/sitemap.xml`)).text()).toContain('/mcp</loc>');
  });
});

describe('bar and bottom of the pages', () => {
  it('keeps three pages in the bar, and all of them at the bottom and in the menu of a phone', async () => {
    const home = await page('/');
    expect([...home.doc.querySelectorAll('.site-nav a')].map(text)).toEqual([
      'Explorer',
      'Créer une compétence',
      'Télécharger',
    ]);
    for (const href of ['/', '/collections', '/download', '/guide', '/publish'])
      for (const place of ['.site-footer', '.nav-menu'])
        expect(home.doc.querySelector(`${place} a[href="${href}"]`), `${place} ${href}`).not.toBeNull();
  });
});

describe('legal notice', () => {
  it('names the publisher contact and the host, linked from every page', async () => {
    const home = await page('/');
    expect(home.doc.querySelector('.site-footer a[href="/legal"]')!.textContent).toBe('Mentions légales');
    const { status, doc, dom } = await page('/legal');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Mentions légales');
    const body = text(doc.querySelector('main'));
    expect(body).toContain('Ce site est édité par Cédric Vibey, un particulier, à titre non professionnel.');
    expect(text(doc.querySelector('#publisher ~ address'))).toContain(
      '43 rue Bernard Palissy, 33160 Saint-Médard-en-Jalles, France',
    );
    expect(body).toContain('Téléphone : +33 6 22 21 47 90');
    expect(body).not.toContain('son identité n’est pas indiquée');
    expect(body).toContain('OVH Hosting Limited');
    expect(body).toContain('468585');
    expect(doc.querySelector('main a[href="mailto:agenteca@proton.me"]')).not.toBeNull();
    expect(doc.querySelector('.site-footer a[aria-current="page"]')!.getAttribute('href')).toBe('/legal');
    expect(await a11y(dom)).toEqual([]);
  });

  it('the terms of use are linked from every page and cover packages, publishing and liability', async () => {
    const home = await page('/');
    expect(home.doc.querySelector('.site-footer a[href="/terms"]')!.textContent).toBe(
      'Conditions d’utilisation',
    );
    const { status, doc, dom } = await page('/terms');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Conditions d’utilisation');
    const body = text(doc.querySelector('main'));
    expect(body).toContain('Installer une extension est votre décision et votre responsabilité.');
    expect(body).toContain('soumises au droit français');
    expect(body).toContain('Il est tenu par Cédric Vibey, un particulier');
    // Nothing about private spaces while nobody can create one.
    expect(body).not.toContain('Espaces privés');
    expect(doc.querySelector('main a[href="mailto:agenteca@proton.me"]')).not.toBeNull();
    expect(doc.querySelector('.site-footer a[aria-current="page"]')!.getAttribute('href')).toBe('/terms');
    expect(await a11y(dom)).toEqual([]);
  });

  it('the privacy page says what searches and assistants send', async () => {
    const body = text((await page('/privacy')).doc.querySelector('main'));
    expect(body).toContain('Recherches et assistants');
    expect(body).toContain('pas de journal des recherches');
    expect(body).toContain('Personne d’autre ne reçoit vos données');
  });

  it('the privacy page says who is responsible, how long data is kept and the rights', async () => {
    const body = text((await page('/privacy')).doc.querySelector('main'));
    expect(body).toContain('Qui est responsable');
    expect(body).toContain('Sauvegardes de la base de données : 14 jours.');
    expect(body).toContain('CNIL');
  });
});

describe('guide for building an agent', () => {
  const shown = (doc: Document) =>
    [...doc.querySelectorAll<HTMLElement>('[data-path-of]')]
      .filter((x) => !x.hidden)
      .map((x) => x.dataset.pathOf);

  it('begins with the assistant of the visitor, and a message to give it', async () => {
    const { status, doc, dom } = await page('/guide');
    expect(status).toBe(200);
    expect(shown(doc)).toEqual(['assistant']);
    expect([...doc.querySelectorAll('[data-way]')].map((a) => a.getAttribute('href'))).toEqual([
      '/guide?with=assistant',
      '/guide?with=page',
    ]);
    expect(doc.querySelector('[data-way][aria-current]')!.getAttribute('data-way')).toBe('assistant');
    const message = doc.getElementById('coach-message')!.textContent!;
    expect(message).toMatch(/^Aide-moi à créer une compétence/);
    expect(message).toContain('## Ce qu’il faut faire');
    expect(await a11y(dom)).toEqual([]);
  });

  it('goes on with the skill that the assistant wrote', async () => {
    const pasted =
      'Voici :\n```markdown\n---\nname: mes-notes\ndescription: Quand on lui donne des notes.\n---\n# Mes notes\n\n1. Lire.\n```\nOn essaie ?';
    const { doc, dom } = await page('/guide', undefined, { form: { pasted } });
    expect(shown(doc)).toEqual(['page']);
    expect(doc.querySelector<HTMLInputElement>('#title')!.value).toBe('Mes notes');
    expect(doc.querySelector<HTMLTextAreaElement>('#instructions')!.value.trim()).toBe('1. Lire.');
    expect(doc.querySelector<HTMLElement>('[data-brought]')!.hidden).toBe(false);
    expect(await a11y(dom)).toEqual([]);

    const bad = await page('/guide', undefined, { form: { pasted: 'Bonjour, comment ça va ?' } });
    expect(shown(bad.doc)).toEqual(['assistant']);
    expect(bad.doc.querySelector<HTMLElement>('[data-unread]')!.hidden).toBe(false);
  });

  it('shares step by step: no button is dead, and one that lacks the name asks for it', async () => {
    const { doc, dom } = await page('/guide?with=page#share');
    const { window } = dom;
    for (const [name, value] of Object.entries({
      document: doc,
      location: window.location,
      history: window.history,
      localStorage: window.localStorage,
      navigator: { clipboard: { writeText: () => Promise.resolve() } },
      FormData: window.FormData,
      addEventListener: window.addEventListener.bind(window),
    }))
      vi.stubGlobal(name, value);
    window.HTMLElement.prototype.scrollIntoView = () => undefined;
    try {
      (await import('../src/scripts/guide.js')).setUpGuide();
      const button = (id: string) => doc.querySelector<HTMLAnchorElement>(`[data-share-step="${id}"]`)!;
      const click = (id: string): boolean =>
        button(id).dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
      const steps = () => [...doc.querySelectorAll<HTMLDetailsElement>('[data-share]')].map((d) => d.open);
      const error = doc.querySelector<HTMLElement>('[data-owner-error]')!;
      const owner = doc.querySelector<HTMLInputElement>('#owner')!;

      expect(doc.querySelectorAll('.guide-share [aria-disabled], .guide-share a:not([href])')).toHaveLength(
        0,
      );
      expect(steps()).toEqual([true, false, false]);
      expect(click('repository')).toBe(true);
      expect(steps()).toEqual([false, true, false]);

      // Without the name, neither button goes anywhere: both say what is missing.
      for (const id of ['publish', 'file']) {
        error.hidden = true;
        expect(click(id)).toBe(false);
        expect(error.hidden).toBe(false);
        expect(steps()).toEqual([false, true, false]);
        expect(doc.activeElement).toBe(owner);
      }

      owner.value = 'octocat';
      owner.dispatchEvent(new window.Event('input', { bubbles: true }));
      expect(error.hidden).toBe(true);
      expect(button('file').href).toMatch(/^https:\/\/github\.com\/octocat\/[a-z-]+\/new\/main\?/);
      expect(button('file').target).toBe('_blank');
      // The Enter key opens the page of GitHub, and does not send the form of the first step.
      owner.dispatchEvent(
        new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
      expect(steps()).toEqual([false, false, true]);
      expect(doc.querySelector('[data-path-of="page"] .guide-step.on')!.id).toBe('share');
      expect(button('publish').getAttribute('href')).toMatch(/^\/publish\?url=.*octocat/);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('writes a SKILL.md from three questions, without JavaScript', async () => {
    const { status, doc, dom } = await page('/guide?with=page');
    expect(shown(doc)).toEqual(['page']);
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Créez votre compétence');
    expect(doc.querySelector('.site-nav a[aria-current="page"]')!.getAttribute('href')).toBe('/guide');
    // It opens on a complete example; the others, and a blank page, are links.
    expect(doc.querySelector<HTMLInputElement>('#title')!.value).toBe('Compte rendu de réunion');
    expect(text(doc.querySelector('[data-answer]'))).toContain('Lancement repoussé au 12 janvier');
    // Without the name of the visitor on GitHub, the other buttons lead to its field.
    const steps = [...doc.querySelectorAll('[data-share-step]')].map((a) => a.getAttribute('href')!);
    expect(steps[0]).toMatch(/^https:\/\/github\.com\/new\?/);
    expect(steps.slice(1)).toEqual(['#owner', '#owner']);
    expect(await a11y(dom)).toEqual([]);

    const blank = await page('/guide?example=blank');
    expect(blank.doc.querySelector<HTMLInputElement>('#title')!.value).toBe('');
    expect(await a11y(blank.dom)).toEqual([]);

    const done = await page('/guide', undefined, {
      form: {
        from: 'blank',
        title: 'Notes de </script> frais',
        description: 'Quand on lui donne des factures à classer.',
        instructions: '1. Lire les factures.\n2. Les classer par date.',
        example: '',
        license: 'MIT',
        owner: 'octocat',
      },
    });
    const code = done.doc.getElementById('skill-text')!.textContent!;
    expect(code).toContain('name: notes-de-script-frais');
    expect(code).toContain('## Ce qu’il faut faire');
    const link = done.doc.querySelector('a[download="SKILL.md"]')!;
    expect(
      decodeURIComponent(link.getAttribute('href')!.replace('data:text/markdown;charset=utf-8,', '')),
    ).toBe(code);
    expect(text(done.doc.querySelector('#try'))).toContain('.claude/skills/notes-de-script-frais/SKILL.md');
    expect(text(done.doc.querySelector('[data-answer]'))).toContain('Lire les factures.');
    expect(done.doc.querySelector('[data-share-step="publish"]')!.getAttribute('href')).toBe(
      '/publish?url=https%3A%2F%2Fgithub.com%2Foctocat%2Fnotes-de-script-frais',
    );
    expect(await a11y(done.dom)).toEqual([]);

    const missing = await page('/guide', undefined, {
      form: { title: '', description: 'x', instructions: '' },
    });
    expect(shown(missing.doc)).toEqual(['page']);
    expect(missing.doc.querySelector('[data-path-of="page"] [role="alert"]')).not.toBeNull();
  });
});

describe('download page', () => {
  const RELEASE = 'https://github.com/Agenteca/agenteca-desktop/releases/latest/download';
  const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0.0.0 Safari/537.36';
  const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/145.0.0.0 Safari/537.36';
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/19.0 Safari/605.1.15';
  const PHONE = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/145.0.0.0 Mobile Safari/537.36';

  it('never leads to the app on a Mac, where it does not exist', async () => {
    for (const path of ['/packages/code-review', '/selection?p=1', '/selection?p=1&pack=writing']) {
      const mac = await page(path, 'fr', { userAgent: MAC });
      expect(mac.status, path).toBe(200);
      const app =
        '[data-app-download], [data-app-open], [data-way=app], option[value=app], a[href="#install-app"]';
      expect([...mac.doc.querySelectorAll(app)].map(text), path).toEqual([]);
      expect(mac.headers.get('vary'), path).toContain('User-Agent');
      expect(await a11y(mac.dom), path).toEqual([]);
      const windows = await page(path, 'fr', { userAgent: WINDOWS });
      expect(windows.doc.querySelectorAll(app).length, path).toBeGreaterThan(1);
    }
    const { doc } = await page('/packages/code-review', 'fr', { userAgent: MAC });
    expect(text(doc.querySelector('[data-panel=terminal]'))).toContain('Pas de Node.js ? Prenez VS Code');
    expect([...doc.querySelectorAll('[data-panel=claude] .other-ways a')].map(text)).toEqual([
      'Avec VS Code',
      'Avec le serveur MCP',
    ]);
  });

  it('starts with the Claude app where the app of Agenteca does not exist', async () => {
    expect([WINDOWS, LINUX, MAC, PHONE].map((ua) => firstWays(platformOf(ua)))).toEqual([
      ['app'],
      ['app'],
      ['claude-app', 'editor'],
      ['claude-app', 'app'],
    ]);
    // Nothing on a phone opens the links of the app.
    const card = async (userAgent: string) =>
      (await page('/packages/code-review', 'fr', { userAgent })).doc.querySelector('.panel.install')!;
    expect((await card(PHONE)).querySelector('[data-app-open]')).toBeNull();
    expect((await card(WINDOWS)).querySelector('[data-app-open]')).not.toBeNull();
  });

  it('keeps the extension that was being installed, to open it in the app from here', async () => {
    const opens = async (path: string, userAgent: string) =>
      [...(await page(path, 'fr', { userAgent })).doc.querySelectorAll('.open-waiting a')].map((a) => [
        a.closest('.system')?.id ?? 'top',
        text(a),
        a.getAttribute('href'),
      ]);
    const link = [
      'Ouvrir « Relire du code avant de le partager » dans l’application',
      'agenteca://open?package=code-review%40agenteca',
    ];
    expect(await opens('/download?then=code-review', WINDOWS)).toEqual([
      ['top', ...link],
      ['windows', ...link],
      ['ubuntu', ...link],
      ['linux', ...link],
    ]);
    expect(await opens('/download?then=code-review', LINUX)).toHaveLength(4);
    // The app does not exist there, or nothing was being installed, or it is unknown: the page as usual.
    for (const [path, agent] of [
      ['/download?then=code-review', MAC],
      ['/download?then=code-review', PHONE],
      ['/download', WINDOWS],
      ['/download?then=no-such-extension', WINDOWS],
      ['/download?then=%22%3E%3Cb%3E', WINDOWS],
    ] as const)
      expect(await opens(path, agent), path).toEqual([]);
    const { doc, dom } = await page('/download?then=code-review', 'fr', { userAgent: WINDOWS });
    expect(doc.querySelector('link[rel=canonical]')!.getAttribute('href')).toMatch(/\/download(\?lang=fr)?$/);
    expect(await a11y(dom)).toEqual([]);
    // The window "Install" leads there.
    const from = (await page('/packages/code-review')).doc.querySelector(
      '[data-panel=app] [data-app-download]',
    )!;
    expect([from.getAttribute('href'), from.getAttribute('rel')]).toEqual([
      '/download?then=code-review',
      'nofollow',
    ]);
  });

  it('puts the package of the visitor first, with its version and size', async () => {
    const { doc, headers, dom } = await page('/download', 'fr', { userAgent: WINDOWS });
    const main = doc.querySelector('.get-app .button')!;
    expect(main.getAttribute('href')).toBe(`${RELEASE}/Agenteca-Setup.exe`);
    expect(text(main)).toBe('Télécharger pour Windows');
    expect(text(doc.querySelector('.get-facts'))).toBe(
      'Version 0.4.2 · 116,1 Mo · Windows 10 ou 11, 64 bits',
    );
    expect(doc.querySelector('.get-app a[href="#windows"]')).not.toBeNull();
    // The Microsoft Store is a choice of Windows only, next to the installer and in the steps.
    const store = 'a[href="https://apps.microsoft.com/detail/9N9VZLNL2TT5"]';
    expect(text(doc.querySelector(`.get-app ${store}`))).toBe('Microsoft Store');
    expect(text(doc.querySelector(`#windows ${store}`)!.closest('p'))).toContain(
      'Windows n’affiche pas d’avertissement',
    );
    expect(doc.querySelectorAll(`.system:not(#windows) ${store}`)).toHaveLength(0);
    expect([...doc.querySelectorAll('.system')].map((x) => x.id)).toEqual([
      'windows',
      'ubuntu',
      'linux',
      'mac',
    ]);
    expect(text(doc.querySelector('#windows .badge'))).toBe('Votre système');
    expect(headers.get('vary')).toContain('User-Agent');
    expect(await a11y(dom)).toEqual([]);

    const linux = await page('/download', 'fr', { userAgent: LINUX });
    expect([...linux.doc.querySelectorAll('.get-app .button')].map((a) => a.getAttribute('href'))).toEqual([
      `${RELEASE}/agenteca_amd64.deb`,
      `${RELEASE}/Agenteca-x86_64.AppImage`,
    ]);
    expect(linux.doc.querySelector('.get-app a[href*="apps.microsoft.com"]')).toBeNull();
    // Ubuntu or another distribution: the browser does not say which one.
    expect(linux.doc.querySelector('.system .badge')).toBeNull();
  });

  it('offers what works on a Mac, and the link to send from a phone', async () => {
    const mac = await page('/download', 'fr', { userAgent: MAC });
    expect(mac.doc.querySelector('.get-app [download]')).toBeNull();
    expect(mac.doc.querySelector('.get-app .button')!.getAttribute('href')).toBe('#mac');
    expect(mac.doc.querySelector('.system')!.id).toBe('mac');
    expect(text(mac.doc.querySelector('#cmd-mac'))).toBe('npm install -g @agenteca/cli');

    const phone = await page('/download', 'fr', { userAgent: PHONE });
    expect(phone.doc.querySelector('.get-app [download]')).toBeNull();
    // The button needs JavaScript: until then, the address is written.
    expect(phone.doc.querySelector('[data-share]')!.hasAttribute('hidden')).toBe(true);
    expect(text(phone.doc.querySelector('[data-share-status]'))).toBe('agenteca.org/download');
    expect(await a11y(phone.dom)).toEqual([]);
  });

  it('gives the hosted MCP server to use Agenteca without installing anything, with its listings on Claude and Glama', async () => {
    const { doc } = await page('/download', 'fr');
    const answer = doc.querySelector('#without-installing')!;
    expect(text(answer.querySelector('h3'))).toBe('Peut-on s’en servir sans rien installer ?');
    expect(text(answer.querySelector('code'))).toBe('https://agenteca.org/mcp');
    expect(
      answer.querySelector('a[href="https://glama.ai/mcp/connectors/org.agenteca/agenteca"]'),
    ).not.toBeNull();
    expect(text(answer.querySelector('a[href="https://claude.ai/directory/agenteca"]'))).toBe(
      'Agenteca dans le répertoire des connecteurs de Claude',
    );
    expect(text(answer.querySelector('p'))).toContain('répertoire des connecteurs');
  });

  it('shows the app in the language of the page', async () => {
    for (const lang of ['en', 'fr', 'es', 'zh', 'hi']) {
      const { doc } = await page(`/download?lang=${lang}`);
      const pictures = [...doc.querySelectorAll('.app-window img')];
      expect(pictures.map((i) => i.getAttribute('src'))).toEqual([
        `/app/page-${lang}.webp`,
        `/app/plan-${lang}.webp`,
      ]);
      for (const i of pictures) {
        const res = await fetch(`${base}${i.getAttribute('src')}`);
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toBe('image/webp');
      }
    }
  });
});

describe('selections to install or share', () => {
  it('shows the extensions of the link, installs them at once and gives the link to share', async () => {
    const { status, doc, dom, html } = await page('/selection?p=2-1-1-999&title=%C3%89quipe+juridique');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Sélection « Équipe juridique »');
    // In the order of the link, once each; the one that left the catalog is counted.
    expect([...doc.querySelectorAll('.selection-item h2')].map(text)).toEqual([
      'piege',
      'Relire du code avant de le partager',
    ]);
    expect(text(doc.querySelector('.notice.warning'))).toBe(
      '1 extension de cette liste n’est plus dans le catalogue.',
    );
    expect(text(doc.querySelector('.page-head p'))).toContain('pas par Agenteca');
    expect(doc.querySelector('[data-app-open]')!.getAttribute('href')).toBe(
      'agenteca://open?package=piege%40agenteca&package=code-review%40agenteca',
    );
    expect(text(doc.querySelector('#cmd-all'))).toBe('ahub add acme/piege acme/code-review#v1.2.0');
    // Only a pack of the catalog is known to the editor by its name.
    expect(doc.querySelector('.install-editor')).toBeNull();
    expect(doc.querySelector('#share-url')!.getAttribute('value')).toBe(
      `${base}/selection?p=2-1&title=%C3%89quipe+juridique`,
    );
    // Without JavaScript, a link takes an extension off.
    expect(doc.querySelector('.selection-remove')!.getAttribute('href')).toBe(
      '/selection?p=1&title=%C3%89quipe+juridique',
    );
    expect(doc.querySelector('meta[name="robots"]')!.getAttribute('content')).toBe('noindex, nofollow');
    expect(html).not.toContain('rel="canonical"');
    expect(await a11y(dom)).toEqual([]);
  });

  it('explains how to make one when it is empty, and never shows an address as its title', async () => {
    const { status, doc, dom } = await page('/selection?p=abc&title=Visit+evil.com');
    expect(status).toBe(200);
    expect(text(doc.querySelector('h1'))).toBe('Votre sélection');
    expect(text(doc.querySelector('.empty'))).toContain('le bouton + de chaque extension');
    expect(await a11y(dom)).toEqual([]);
    const other = await page('/selection?p=1&title=%3Cb%3Ex%3C/b%3E');
    expect(other.html).not.toContain('<b>x');
  });

  it('says when the catalog does not answer', async () => {
    apiDown = true;
    try {
      const { status, doc } = await page('/selection?p=1');
      expect(status).toBe(502);
      expect(doc.querySelector('.notice.danger')).not.toBeNull();
      expect(doc.querySelector('.empty')).toBeNull();
    } finally {
      apiDown = false;
    }
  });

  it('has its buttons on the cards and on the page of an extension, shown by the script only', async () => {
    const home = await page('/');
    const button = home.doc.querySelector('.feature-card [data-select="1"]')!;
    expect(button.hasAttribute('hidden')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe(
      'Ajouter «\u00a0Relire du code avant de le partager\u00a0» à ma sélection',
    );
    expect(home.doc.querySelector('[data-selection-bar]')!.hasAttribute('hidden')).toBe(true);
    expect(home.doc.querySelector('[data-selection-bar]')!.getAttribute('data-many')).toBe(
      '2 extensions choisies',
    );
    const one = await page('/packages/code-review');
    expect(text(one.doc.querySelector('.install [data-select="1"]'))).toContain('Ajouter à ma sélection');
  });
});

describe('sending a page to someone', () => {
  const ways = (list: Element | null) =>
    [...(list?.querySelectorAll('[data-share-with]') ?? [])].map((e) => (e as HTMLElement).dataset.shareWith);
  const picture = (doc: Document) => doc.querySelector('meta[property="og:image"]')!.getAttribute('content');

  it('offers the link and the networks, by plain links that load nothing from them', async () => {
    const { doc, dom, html } = await page('/packages/code-review');
    const menu = doc.querySelector('.popular .share-menu')!;
    expect(text(menu.querySelector('summary'))).toBe('Partager');
    expect(ways(menu.querySelector('.share-links'))).toEqual(['copy', 'linkedin', 'x', 'whatsapp', 'email']);
    expect((menu.querySelector('[data-share-with=copy]') as HTMLElement).dataset.url).toBe(
      `${base}/packages/code-review?lang=fr`,
    );
    // Without JavaScript, the button that copies is not shown; the links are.
    expect(menu.querySelector('[data-share-with=copy]')!.closest('li')!.hasAttribute('hidden')).toBe(true);
    const x = new URL(menu.querySelector('[data-share-with=x]')!.getAttribute('href')!);
    expect(x.searchParams.get('text')).toBe(
      '«\u00a0Relire du code avant de le partager\u00a0», une extension pour votre assistant IA',
    );
    expect(menu.querySelector('[data-share-with=linkedin]')!.getAttribute('rel')).toBe('noopener noreferrer');
    expect(html).not.toMatch(/<(script|img|iframe|link)[^>]+(linkedin|x|twitter|whatsapp)\.com/);
    expect(await a11y(dom)).toEqual([]);

    const pack = await page('/collections/writing', 'en');
    expect((pack.doc.querySelector('.title-row [data-share-with=copy]') as HTMLElement).dataset.url).toBe(
      `${base}/collections/writing`,
    );
  });

  it('proposes it to the author of a new extension, before anything else', async () => {
    const { doc, dom } = await page('/packages/code-review?published=1', undefined, { cookie: ALICE });
    const offer = doc.querySelector('.share-now')!;
    expect(text(offer.querySelector('h2'))).toBe('Votre extension est dans le catalogue');
    expect(ways(offer)).toEqual(['copy', 'linkedin', 'x', 'whatsapp', 'email']);
    expect((offer.querySelector('[data-share-with=copy]') as HTMLElement).dataset.url).toBe(
      `${base}/packages/code-review?lang=fr`,
    );
    expect(offer.compareDocumentPosition(doc.querySelector('.package-hero')!)).toBe(4);
    expect(await a11y(dom)).toEqual([]);
    expect((await page('/packages/code-review')).doc.querySelector('.share-now')).toBeNull();
  });

  it('does not offer it for an extension that others cannot open', async () => {
    const { status, doc } = await page('/packages/8?published=1', undefined, { cookie: ALICE });
    expect(status).toBe(200);
    expect(doc.querySelector('[data-share-with]')).toBeNull();
    expect(picture(doc)).toBe(`${base}/preview/fr/site.jpg`);
  });

  it('shows a picture of the page beside its link', async () => {
    const { doc } = await page('/packages/code-review');
    expect(picture(doc)).toBe(`${base}/preview/fr/packages/1.jpg`);
    expect(doc.querySelector('meta[name="twitter:card"]')!.getAttribute('content')).toBe(
      'summary_large_image',
    );
    expect(picture((await page('/collections/writing', 'hi')).doc)).toBe(
      `${base}/preview/hi/collections/writing.jpg`,
    );
    expect(picture((await page('/')).doc)).toBe(`${base}/preview/fr/site.jpg`);
    // A selection has the name that a visitor gave it: never drawn.
    expect(picture((await page('/selection?p=1&title=Anything')).doc)).toBe(`${base}/preview/fr/site.jpg`);

    for (const path of ['fr/packages/1', 'zh/collections/writing', 'es/site']) {
      const res = await fetch(`${base}/preview/${path}.jpg`);
      expect([res.status, res.headers.get('content-type')], path).toEqual([200, 'image/jpeg']);
      expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
      expect(res.headers.get('set-cookie')).toBeNull();
      expect(
        Buffer.from(await res.arrayBuffer())
          .subarray(0, 3)
          .toString('hex'),
      ).toBe('ffd8ff');
    }
  });

  it('draws nothing of what is not public, even for someone who can read it', async () => {
    const status = async (path: string, cookie?: string) =>
      (await fetch(`${base}/preview/${path}.jpg`, cookie ? { headers: { cookie } } : {})).status;
    expect((await page('/packages/8', undefined, { cookie: ALICE })).status).toBe(200);
    expect(await status('fr/packages/8', ALICE)).toBe(404);
    expect(await status('fr/packages/8', ROOT)).toBe(404);
    for (const path of [
      'fr/packages/999',
      'fr/packages/abc',
      'xx/packages/1',
      'fr/collections/nothing',
      'xx/site',
    ])
      expect(await status(path), path).toBe(404);
  });
});
