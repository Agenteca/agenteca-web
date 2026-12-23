import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pages } from '../src/lib/pages';

const html = (body: string, init: ResponseInit = {}) =>
  new Response(body, { ...init, headers: { 'content-type': 'text/html', ...init.headers } });

describe('whole pages', () => {
  it('writes a page once for the visits of the same moment, and gives each a full answer', async () => {
    const pages = new Pages(30_000);
    let written = 0;
    const write = async () => html(`é ${++written}`, { headers: { vary: 'User-Agent' } });
    const answers = await Promise.all([pages.get('a', write), pages.get('a', write), pages.get('a', write)]);
    expect(await Promise.all(answers.map((r) => r.text()))).toEqual(['é 1', 'é 1', 'é 1']);
    const next = await pages.get('a', write);
    expect([next.status, next.headers.get('vary'), await next.text()]).toEqual([200, 'User-Agent', 'é 1']);
    expect(await (await pages.get('b', write)).text()).toBe('é 2');
    expect(await (await pages.get(undefined, write)).text()).toBe('é 3');
    pages.clear();
    expect(await (await pages.get('a', write)).text()).toBe('é 4');
  });

  it('keeps no error, no redirect and no page with other headers', async () => {
    const cases: ResponseInit[] = [
      { status: 404 },
      { status: 502 },
      { headers: { 'cache-control': 'no-store' } },
      { headers: { 'set-cookie': 'a=1' } },
      { headers: { 'content-type': 'application/xml' } },
    ];
    for (const init of cases) {
      const pages = new Pages(30_000);
      let written = 0;
      const write = async () => html(String(++written), init);
      const [a, b] = await Promise.all([pages.get('a', write), pages.get('a', write)]);
      expect(a.status).toBe(init.status ?? 200);
      expect([await a.text(), await b.text()]).toEqual(['1', '2']);
      expect(await (await pages.get('a', write)).text()).toBe('3');
    }
  });
});

describe('the site, with what it keeps', () => {
  let api: Server;
  let web: ChildProcess;
  let base: string;
  let asked: string[] = [];
  const get = (path: string, headers: Record<string, string> = {}) =>
    fetch(base + path, { headers: { 'accept-language': 'en', ...headers }, redirect: 'manual' });

  beforeAll(async () => {
    api = createServer((req, res) => {
      asked.push(req.url!);
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/v1/auth/providers') return res.end(JSON.stringify({ github: null }));
      if (req.url === '/api/v1/me')
        return res.end(JSON.stringify({ id: 1, email: 'a@example.test', role: 'reader', login: 'alice' }));
      if (req.url!.startsWith('/api/v1/collections')) return res.end(JSON.stringify({ items: [] }));
      res.statusCode = req.method === 'GET' ? 404 : 200;
      res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'no' } }));
    });
    await new Promise<void>((r) => api.listen(0, '127.0.0.1', r));
    const probe = createServer();
    await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
    const port = (probe.address() as AddressInfo).port;
    await new Promise((r) => probe.close(r));
    base = `http://127.0.0.1:${port}`;
    web = spawn(process.execPath, [new URL('../dist/server/entry.mjs', import.meta.url).pathname], {
      env: {
        PATH: process.env.PATH,
        HOST: '127.0.0.1',
        PORT: String(port),
        AGENTECA_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
        AGENTECA_SITE_URL: base,
        AGENTECA_TRUST_PROXY: '1',
        AGENTECA_RATE_PER_MINUTE: '40',
      },
      stdio: 'ignore',
    });
    for (let i = 0; i < 100; i++) {
      try {
        await fetch(`${base}/favicon.svg`);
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

  it('gives each language and theme its own page, and still remembers the language chosen', async () => {
    const lang = async (r: Response) => /<html[^>]* lang="([^"]+)"/.exec(await r.text())![1];
    for (let i = 0; i < 2; i++) {
      expect(await lang(await get('/collections'))).toBe('en');
      expect(await lang(await get('/collections', { 'accept-language': 'fr' }))).toBe('fr');
      const chosen = await get('/collections?lang=es');
      expect(chosen.headers.get('set-cookie')).toContain('lang=es');
      expect(chosen.headers.get('content-language')).toBe('es');
      expect(chosen.headers.get('vary')).toContain('Cookie');
      expect(await lang(chosen)).toBe('es');
      expect(await (await get('/collections', { cookie: 'theme=dark' })).text()).toContain(
        'data-theme="dark"',
      );
      expect(await (await get('/collections')).text()).not.toContain('data-theme="dark"');
    }
  });

  it('never shows the page of a signed-in visitor to another one', async () => {
    await get('/collections');
    for (let i = 0; i < 2; i++) {
      const mine = await get('/collections', { cookie: 'agenteca_session=alice' });
      expect(mine.headers.get('cache-control')).toBe('private, no-store');
      expect(await mine.text()).toContain('/account');
      expect(await (await get('/collections')).text()).not.toContain('alice');
    }
  });

  /** Only a page given again names its charset in the header: Astro leaves it to the page. */
  const isKept = (r: Response) => r.headers.get('content-type') === 'text/html; charset=utf-8';

  it('gives a page again without writing it, and never an account page or an error', async () => {
    for (const path of ['/legal', '/collections', '/download', '/guide?lang=fr']) {
      await get(path);
      asked = [];
      expect(isKept(await get(path)), path).toBe(true);
      expect(asked).toEqual([]);
    }
    for (const path of ['/account', '/mine', '/packages/1', '/nowhere', '/packages/1/report']) {
      await get(path);
      expect(isKept(await get(path)), path).toBe(false);
    }
  });

  it('lets only its own scripts run, on a page written or given again, signed in or not', async () => {
    const alice = { cookie: 'agenteca_session=alice' };
    for (const r of [
      await get('/legal'),
      await get('/legal'),
      await get('/account', alice),
      await get('/nowhere'),
    ]) {
      const policy = r.headers.get('content-security-policy') ?? '';
      const scripts = /script-src ([^;]*)/.exec(policy)![1]!;
      expect(scripts).not.toMatch(/unsafe|https?:|\*/);
      expect(policy).toContain("frame-ancestors 'none'");
      // Every script written in the page has its fingerprint in the policy.
      for (const [, attributes, code] of (await r.text()).matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
        if (code && !attributes!.includes('ld+json'))
          expect(scripts).toContain(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);
    }
  });

  it('closes the services of Astro it does not use', async () => {
    for (const path of ['/_image?href=/favicon.svg&f=webp', '/_server-islands/x', '/_actions/x'])
      expect((await get(path)).status, path).toBe(404);
  });

  it('forgets every page as soon as someone changes something on the site', async () => {
    await get('/collections');
    const form = await fetch(`${base}/account`, {
      method: 'POST',
      headers: {
        origin: base,
        cookie: 'agenteca_session=alice',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'action=delete-account&confirm=yes',
      redirect: 'manual',
    });
    expect(form.headers.get('location')).toBe('/?account=deleted');
    asked = [];
    await get('/collections');
    expect(asked).toContain('/api/v1/collections');
  });

  it('slows down one address in a loop, not the others nor the files of the pages', async () => {
    const from = (ip: string) => ({ 'x-forwarded-for': `198.51.100.1, ${ip}` });
    const first = await Promise.all(Array.from({ length: 14 }, () => get('/legal', from('203.0.113.7'))));
    expect(first.map((r) => r.status).sort()).toEqual([...Array(10).fill(200), ...Array(4).fill(429)]);
    const refused = await get('/legal', from('203.0.113.7'));
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await get('/favicon.svg', from('203.0.113.7'))).status).toBe(200);
    expect((await get('/legal', from('203.0.113.8'))).status).toBe(200);
  });
});
