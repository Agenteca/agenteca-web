import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signInNames, workNames, workProviders } from '../src/lib/ways.js';
import { createI18n } from '../src/lib/i18n.js';

/** Runs the built site (dist/) against a fake API where people sign in with their work account too. */
const ENTRY = fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const INVITATION = 'invitation-token-0123456789abcdef';
const ANNE = {
  ...{ id: 1, email: 'anne@acme.test', login: null, name: 'Anne', avatarUrl: null, role: 'reader' },
  ...{ spaces: true, work: { provider: 'google', company: 'acme.test' } },
};
const OCTO = { ...ANNE, id: 2, email: 'x@users.test', login: 'octo', name: 'Octo', work: null };
const USERS: Record<string, typeof ANNE | typeof OCTO> = { 'session-anne': ANNE, 'session-octo': OCTO };
const ACME = {
  ...{ slug: 'acme-1', name: 'Acme', role: 'admin', teams: [], extensionCount: 0, memberCount: 2 },
  ...{ publicCatalog: 'everything', createdAt: '2026-12-01T10:00:00.000Z' },
};

let door: { company: string; yours: boolean } | null = null;
let open: Array<{ slug: string; name: string }> = [];
let items: unknown[] = [];
let reservedFor: 'github' | 'work' | null = null;
/** What the API answers to the codes of Google and Microsoft: an error, or a session. */
let refusal: [number, string] | undefined;
const asked: Array<{ method: string; path: string; body: any }> = [];
let api: Server;
let web: ChildProcess;
let base = '';

beforeAll(async () => {
  api = createServer(async (req, res) => {
    const p = new URL(req.url ?? '/', 'http://x').pathname;
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const refuse = (status: number, code: string): void => send(status, { error: { code, message: 'no' } });
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const user = USERS[(req.headers.authorization ?? '').replace(/^Bearer /, '')];
    if (req.method !== 'GET') asked.push({ method: req.method!, path: p, body });
    if (p === '/api/v1/auth/providers')
      return send(200, {
        github: { clientId: 'x', authorizeUrl: 'https://github.example/authorize' },
        ...{ password: true, spaces: true, spacesOpen: true, work: { google: true, microsoft: true } },
      });
    const start = /^\/api\/v1\/auth\/work\/(\w+)\/start$/.exec(p);
    if (refusal && p.startsWith('/api/v1/auth/work/')) return refuse(...refusal);
    if (start) return send(200, { url: `https://${start[1]}.example/authorize?state=${body.state}` });
    if (p.startsWith('/api/v1/auth/work/')) return send(200, { token: 'session-anne', user: ANNE });
    if (p === '/api/v1/space-invitations/look')
      return send(200, {
        ...{ space: 'Acme', invitedBy: 'Anne', role: 'member', reserved: reservedFor !== null, reservedFor },
        expiresAt: '2027-01-02T10:00:00.000Z',
      });
    if (!user) return refuse(401, 'UNAUTHENTICATED');
    if (p === '/api/v1/me') return send(200, user);
    if (p === '/api/v1/me/packages') return send(200, { items: [] });
    if (p === '/api/v1/auth/device/answer')
      return body.code === 'GOOD-CODE' ? send(200, { ok: true }) : refuse(404, 'CODE_INVALID');
    if (p === '/api/v1/spaces') return send(200, { items, canCreate: true, open });
    if (p === '/api/v1/spaces/beta-2/join') return send(200, { ...ACME, slug: 'beta-2' });
    if (p === '/api/v1/spaces/acme-1') return send(200, { ...ACME, door });
    if (p === '/api/v1/spaces/acme-1/door') return send(200, { ...ACME, door });
    if (p === '/api/v1/spaces/acme-1/teams') return send(200, { items: [] });
    if (p === '/api/v1/spaces/acme-1/members') {
      const member = { login: null, avatarUrl: null, role: 'member', joinedAt: ACME.createdAt, teams: [] };
      return send(200, {
        items: [
          { ...member, userId: 1, name: 'Anne', role: 'admin', email: 'anne@acme.test', emailChecked: true },
          { ...member, userId: 5, name: 'Eve', email: 'eve@acme.test', emailChecked: false, work: 'acme' },
        ],
      });
    }
    if (p === '/api/v1/spaces/acme-1/invitations') {
      const made = { id: 4, role: 'member', note: null, login: null, email: null, teams: [], ...body };
      const at = { invitedBy: 'Anne', createdAt: ACME.createdAt, expiresAt: '2027-01-02T10:00:00.000Z' };
      return req.method === 'POST'
        ? send(201, { ...made, ...at, token: INVITATION })
        : send(200, { items: [{ ...made, ...at, email: 'bert@acme.test' }] });
    }
    return refuse(404, 'NOT_FOUND');
  });
  await new Promise<void>((r) => api.listen(0, '127.0.0.1', r));
  const probe = createServer();
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
  const port = (probe.address() as AddressInfo).port;
  await new Promise((r) => probe.close(r));
  base = `http://127.0.0.1:${port}`;
  web = spawn(process.execPath, [ENTRY], {
    env: {
      ...{ PATH: process.env.PATH, HOST: '127.0.0.1', PORT: String(port), AGENTECA_CACHE_SECONDS: '0' },
      AGENTECA_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
      AGENTECA_SITE_URL: base,
    },
    stdio: 'ignore',
  });
  for (let i = 0; ; i++) {
    const up = await fetch(`${base}/robots.txt`).catch(() => undefined);
    if (up) break;
    if (i > 100) throw new Error('the site does not start');
    await new Promise((r) => setTimeout(r, 100));
  }
});
afterAll(async () => {
  web?.kill();
  await new Promise((r) => api?.close(r));
});
beforeEach(() => {
  asked.length = 0;
  [door, open, items, reservedFor, refusal] = [null, [], [], null, undefined];
});

async function page(
  path: string,
  { who, form, cookie }: { who?: string; form?: Record<string, string>; cookie?: string } = {},
) {
  const res = await fetch(`${base}${path}`, {
    method: form ? 'POST' : 'GET',
    headers: {
      'accept-language': 'en',
      cookie: [who ? `agenteca_session=session-${who}` : '', cookie].filter(Boolean).join('; '),
      ...(form ? { origin: base, 'content-type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
    redirect: 'manual',
  });
  const dom = new JSDOM(await res.text(), { runScripts: 'outside-only', url: `${base}${path}` });
  const doc = dom.window.document;
  const main = (doc.querySelector('main')?.textContent ?? '').replace(/\s+/g, ' ');
  const cookies = res.headers.getSetCookie();
  return {
    status: res.status,
    to: res.headers.get('location'),
    doc,
    dom,
    main,
    cookies,
    headers: res.headers,
  };
}
type Page = Awaited<ReturnType<typeof page>>;
const links = ({ doc }: Page, where = 'main') =>
  [...doc.querySelectorAll(`${where} a`)].map((a) => a.getAttribute('href'));
/** What a browser sends back of the cookies it was given. */
const kept = ({ cookies }: Page): string => cookies.map((c) => c.split(';')[0]).join('; ');

async function a11y({ dom }: Page): Promise<string[]> {
  dom.window.eval(axe.source);
  const results = await (dom.window as unknown as { axe: typeof axe }).axe.run(dom.window.document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes[0]?.html.slice(0, 120)})`);
}

describe('the ways to sign in', () => {
  it('are named in the language of the page, only those that are set up', () => {
    const both = {
      github: { clientId: 'x', authorizeUrl: 'x' },
      password: false,
      work: { google: true, microsoft: true },
    };
    expect(signInNames(both, createI18n('fr'))).toBe('GitHub, Google ou Microsoft');
    expect(workNames(both, createI18n('en'))).toBe('Google or Microsoft');
    const one = { ...both, work: { google: false, microsoft: true } };
    expect(signInNames(one, createI18n('en'))).toBe('GitHub or Microsoft');
    expect(signInNames({ ...both, github: null }, createI18n('en'))).toBe('Google or Microsoft');
    expect(workProviders({ ...both, work: null })).toEqual([]);
    expect(signInNames(undefined, createI18n('es'))).toBe('GitHub');
  });

  it('are offered on a page of their own, which comes back to the page before', async () => {
    const home = await page('/?q=x');
    expect(links(home, 'header')).toContain('/auth/sign-in?next=%2F%3Fq%3Dx');
    const choice = await page('/auth/sign-in?next=%2Fspaces');
    expect(links(choice)).toEqual([
      '/auth/github?next=%2Fspaces',
      '/auth/google?next=%2Fspaces',
      '/auth/microsoft?next=%2Fspaces',
      '/privacy#account',
    ]);
    expect(choice.doc.querySelector('meta[name=robots]')?.getAttribute('content')).toBe('noindex, nofollow');
    expect(await a11y(choice)).toEqual([]);
    expect(links(await page('/auth/sign-in?next=https%3A%2F%2Fevil.example'))[0]).toBe(
      '/auth/github?next=%2F',
    );
    expect((await page('/auth/sign-in?next=%2Fspaces', { who: 'anne' })).to).toBe('/spaces');
  });

  it('lead to it from the private spaces, and to GitHub from what only it can do', async () => {
    for (const path of ['/spaces/acme-1', '/account', '/activate'])
      expect((await page(path)).to).toBe(`/auth/sign-in?next=${encodeURIComponent(path)}`);
    expect((await page('/mine')).to).toBe('/auth/github?next=%2Fmine');
    expect((await page('/spaces')).main).toContain('sign in with GitHub, Google, or Microsoft');
  });
});

describe('sign-in with a work account', () => {
  it('sends to the provider with a proof, and only their own browser brings the answer back', async () => {
    const start = await page('/auth/microsoft?next=%2Fjoin');
    const { state, nonce, challenge } = asked[0]!.body;
    expect([start.status, start.to]).toEqual([302, `https://microsoft.example/authorize?state=${state}`]);
    expect(start.cookies.join()).toMatch(/HttpOnly/i);
    const cookie = kept(start);
    const back = `code=c&state=${state}`;
    for (const [path, jar] of [
      [`/auth/microsoft/callback?${back}`, ''],
      ['/auth/microsoft/callback?code=c&state=another', cookie],
      // The answer of one is not taken for the answer of the other.
      [`/auth/google/callback?${back}`, cookie],
    ] as const) {
      const refused = await page(path, { cookie: jar });
      expect([refused.status, refused.cookies.join().includes('agenteca_session=session')]).toEqual([
        400,
        false,
      ]);
    }
    expect(asked).toHaveLength(1);
    const done = await page(`/auth/microsoft/callback?${back}`, { cookie });
    expect([done.status, done.to]).toEqual([303, '/join']);
    expect(done.cookies.join()).toContain('agenteca_session=session-anne');
    const { path, body } = asked[1]!;
    expect([path, body.code, body.nonce]).toEqual(['/api/v1/auth/work/microsoft', 'c', nonce]);
    expect(createHash('sha256').update(body.verifier).digest('base64url')).toBe(challenge);
  });

  it('explains a refusal, and offers another account or another way', async () => {
    const start = await page('/auth/google?next=%2Fspaces');
    const callback = (more: string) => page(`/auth/google/callback?${more}`, { cookie: kept(start) });
    const good = `code=c&state=${asked[0]!.body.state}`;
    for (const [query, answer, said] of [
      [good, [403, 'WORK_ACCOUNT_REQUIRED'], 'This is a personal Google account.'],
      [good, [502, 'DIRECTORY_UNAVAILABLE'], 'Google does not answer.'],
      [good, [401, 'DIRECTORY_REFUSED'], 'Google did not confirm who you are.'],
      ['error=access_denied', undefined, 'your company has to allow Agenteca first'],
    ] as const) {
      refusal = answer as typeof refusal;
      const p = await callback(query);
      expect(p.main).toContain(said);
      expect(links(p)).toEqual(['/auth/google?next=%2Fspaces', '/auth/sign-in?next=%2Fspaces']);
      expect(p.cookies.join()).not.toContain('agenteca_session=session');
    }
    refusal = [502, 'DIRECTORY_UNAVAILABLE'];
    expect((await page('/auth/google?next=%2Fspaces')).to).toBe(
      '/auth/google/callback?error=unavailable&next=%2Fspaces',
    );
  });

  it('exists for these two only', async () => {
    for (const path of ['/auth/okta', '/auth/okta/callback', '/auth/company'])
      expect((await page(path)).status).toBe(404);
  });
});

describe('someone with a work account', () => {
  it('finds in the menu what serves them, and nothing that asks for GitHub', async () => {
    expect(links(await page('/', { who: 'anne' }), '.user-menu:not(.nav-menu)')).toEqual([
      '/spaces',
      '/account',
      '/activate',
    ]);
    const publish = await page('/publish', { who: 'anne' });
    expect(publish.main).toContain('Publishing needs a GitHub account');
    expect(publish.doc.querySelector('main input[name=url], main input[name=source]')).toBeNull();
    const account = await page('/account', { who: 'anne' });
    expect(account.main).toContain('You sign in with Google, as anne@acme.test, of acme.test.');
    expect(account.main).not.toContain('Access to GitHub');
    expect(await a11y(account)).toEqual([]);
  });

  it('joins the spaces that are open to their company', async () => {
    const none = await page('/spaces', { who: 'anne' });
    expect(none.main).toContain('No space is open to the people of acme.test yet.');
    open = [{ slug: 'beta-2', name: 'Beta' }];
    const list = await page('/spaces', { who: 'anne' });
    expect(list.main).toContain('Open to your company');
    expect(await a11y(list)).toEqual([]);
    const joined = await page('/spaces', { who: 'anne', form: { join: 'beta-2' } });
    expect(joined.to).toBe('/spaces/beta-2?done=joined');
    expect(asked.at(-1)!.path).toBe('/api/v1/spaces/beta-2/join');
    asked.length = 0;
    await page('/spaces', { who: 'anne', form: { join: '../x' } });
    expect(asked.map((a) => a.path)).not.toContain('/api/v1/spaces/../x/join');
  });

  it('signs in a computer with the code it shows', async () => {
    const wrong = await page('/activate', { who: 'anne', form: { code: 'X' } });
    expect([wrong.status, wrong.main.includes('This code is not right')]).toEqual([404, true]);
    expect((await page('/activate', { who: 'octo', form: { code: 'GOOD-CODE' } })).to).toBe(
      '/activate?done=yes',
    );
  });
});

describe('the administrator of a space', () => {
  const settings = (who: string) => page('/spaces/acme-1/settings', { who });
  const choices = ({ doc }: Page) =>
    [...doc.querySelectorAll<HTMLInputElement>('input[name=door]')].map((i) => [i.value, i.checked]);

  it('opens it to their own company, or closes it', async () => {
    const closed = await settings('anne');
    expect(choices(closed)).toEqual([
      ['invited', true],
      ['company', false],
    ]);
    expect(await a11y(closed)).toEqual([]);
    const save = (choice: string) =>
      page('/spaces/acme-1/settings', { who: 'anne', form: { action: 'door', door: choice } });
    expect((await save('company')).to).toBe('/spaces/acme-1/settings?done=door');
    await save('invited');
    expect(asked.map((a) => [a.method, a.path, a.body.open])).toEqual([
      ['PUT', '/api/v1/spaces/acme-1/door', true],
      ['PUT', '/api/v1/spaces/acme-1/door', false],
    ]);
    door = { company: 'acme.test', yours: true };
    expect(choices(await settings('anne'))).toEqual([
      ['invited', false],
      ['company', true],
    ]);
  });

  it('does not change by accident what another company was given', async () => {
    door = { company: 'other.test', yours: false };
    expect(choices(await settings('octo'))).toEqual([
      ['invited', false],
      ['same', true],
    ]);
    await page('/spaces/acme-1/settings', { who: 'octo', form: { action: 'door', door: 'same' } });
    expect(asked).toEqual([]);
  });

  it('is told what is missing with a GitHub account', async () => {
    const p = await settings('octo');
    expect(choices(p)).toEqual([]);
    expect(p.main).toContain(
      'an administrator has to sign in with their work account, at Google or Microsoft.',
    );
  });

  it('invites a GitHub account or a work address, in the same field', async () => {
    const invite = (login: string) =>
      page('/spaces/acme-1/people', { who: 'anne', form: { action: 'invite', role: 'admin', login } });
    const work = await invite(' bert@acme.test ');
    expect(work.main).toContain('Only the work account bert@acme.test can use it.');
    await invite('@octo');
    expect(asked.map((a) => a.body)).toEqual([
      { role: 'admin', teams: [], email: 'bert@acme.test' },
      { role: 'admin', teams: [], login: 'octo' },
    ]);
  });

  it('sees the addresses that nobody has checked as such', async () => {
    door = { company: 'acme.test', yours: true };
    const p = await page('/spaces/acme-1/people', { who: 'anne' });
    expect(p.main).toContain('eve@acme.test (address not confirmed)');
    expect(p.main).not.toContain('anne@acme.test (address');
    expect(p.main).toContain('for the work account bert@acme.test only');
    expect(p.main).toContain('The people of acme.test can also join by themselves');
    expect(await a11y(p)).toEqual([]);
  });
});

describe('an invitation', () => {
  const cookie = `agenteca_invitation=${INVITATION}`;
  it('says with which kind of account it is used', async () => {
    reservedFor = 'work';
    const work = await page('/join', { cookie });
    expect(work.main).toContain(
      'reserved for one work address: sign in with that account, at Google or Microsoft.',
    );
    expect(links(work)).toContain('/auth/sign-in?next=%2Fjoin');
    reservedFor = 'github';
    const github = await page('/join', { cookie });
    expect(github.main).toContain('reserved for one GitHub account');
    expect(links(github)).toContain('/auth/github?next=%2Fjoin');
    reservedFor = null;
    expect((await page('/join', { cookie })).main).not.toContain('reserved');
  });
});

describe('privacy', () => {
  it('says what is kept of a work account, and by whom it is seen', async () => {
    const { main } = await page('/privacy');
    expect(main).toContain('the account that your company gives you, at Google or Microsoft');
    expect(main).toContain('The administrators of a space also see the work address');
  });
});
