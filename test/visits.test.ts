import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { type ChildProcess, spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { askable } from '../src/lib/requests.js';
import { clickName, languageCode, newSearch, notCounted } from '../src/lib/visits.js';

/** Runs the built site (dist/) against a fake API that counts the visits, or not. */
const ENTRY = fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const person = { id: 1, email: 'x@users.test', avatarUrl: null, spaces: false, work: null };
const USERS: Record<string, unknown> = {
  root: { ...person, login: 'root', name: 'Root', role: 'admin' },
  octo: { ...person, id: 2, login: 'octo', name: 'Octo', role: 'reader' },
};
const PAGE = { page: '/packages/12', name: 'kyc-rules' };
/** An extension of the catalog, as its list gives it. */
const CARD = {
  id: 1,
  catalog: 'default',
  name: 'code-review',
  title: 'Know who a customer is',
  source: 'acme/code-review#v1.2.0',
  repository: 'acme/code-review',
  description: 'Checks a file',
  license: 'Apache-2.0',
  tools: ['claude', 'cursor'],
  tags: ['qualité'],
  nativePlugin: false,
  latestVersion: '1.2.0',
  status: 'published',
  statusReason: null,
  scan: 'clean',
  contents: { skills: 1, agents: 1, commands: 1, instructions: 1, hooks: 1, mcpServers: 1 },
  owner: { login: 'acme-dev', name: 'Acme Dev', avatarUrl: null },
  featured: true,
  stars: 1234,
  rating: { average: 4.5, count: 2 },
  installs: 5678,
  installCommand: 'ahub add acme/code-review#v1.2.0',
  examples: ['Relis ma pull request avant la fusion.', 'Liste les failles de ce fichier.'],
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
};
const REPORT = {
  counting: true,
  days: [
    {
      day: '2026-12-27',
      visitors: 0,
      pages: 0,
      clicks: 0,
      installs: 0,
      missed: 0,
      home: 6,
      extensions: 5,
      installClicks: 4,
    },
    {
      day: '2026-12-28',
      visitors: 40,
      pages: 90,
      clicks: 11,
      installs: 3,
      missed: 0,
      home: 30,
      extensions: 8,
      installClicks: 2,
    },
    {
      day: '2026-12-29',
      visitors: 1200,
      pages: 2100,
      clicks: 52,
      installs: 7,
      missed: 17,
      home: 70,
      extensions: 12,
      installClicks: 3,
    },
  ],
  pages: [
    { page: '/', name: null, count: 1500 },
    { ...PAGE, count: 60 },
  ],
  clicks: [
    { click: 'open-app', count: 33 },
    { click: 'download-windows', count: 9 },
  ],
  installClicks: [{ ...PAGE, count: 21 }],
  from: [],
  languages: [{ language: 'fr', count: 31 }],
  requests: [{ words: 'relire un contrat', count: 4, lastDay: '2026-12-29' }],
  failures: [
    { ...PAGE, tool: 'claude', reason: 'conflict', count: 2 },
    { ...PAGE, tool: null, reason: 'unreachable', count: 1 },
  ],
  removals: [{ ...PAGE, tool: 'cursor', count: 1 }],
  installs: [{ ...PAGE, count: 8 }],
  tools: [{ tool: 'mistral', count: 8 }],
  accounts: { total: 14, recent: 5 },
  spaces: { total: 2, recent: 1 },
};
let counting = true;
const asked: string[] = [];
/** What people would like, and what the team does of it. */
let shownWishes: Array<{ id: number; words: string }> = [];
const wishWrites: unknown[][] = [];
let api: Server;
const sites: ChildProcess[] = [];

async function start(): Promise<string> {
  const probe = createServer();
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
  const port = (probe.address() as AddressInfo).port;
  await new Promise((r) => probe.close(r));
  const base = `http://127.0.0.1:${port}`;
  sites.push(
    spawn(process.execPath, [ENTRY], {
      env: {
        ...{ PATH: process.env.PATH, HOST: '127.0.0.1', PORT: String(port), AGENTECA_CACHE_SECONDS: '0' },
        AGENTECA_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
        AGENTECA_SITE_URL: base,
      },
      stdio: 'ignore',
    }),
  );
  for (let i = 0; !(await fetch(`${base}/robots.txt`).catch(() => undefined)); i++) {
    if (i > 100) throw new Error('the site does not start');
    await new Promise((r) => setTimeout(r, 100));
  }
  // The sign-in methods, and with them what is counted, are read by the first page.
  await fetch(`${base}/legal`);
  return base;
}
let on = '';
let off = '';

beforeAll(async () => {
  api = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const user = USERS[(req.headers.authorization ?? '').replace(/^Bearer /, '')];
    if (url.pathname === '/api/v1/auth/providers')
      return send(200, {
        github: { clientId: 'x', authorizeUrl: 'https://github.example/authorize' },
        ...{ password: true, spaces: true, spacesOpen: true, visits: counting },
      });
    if (url.pathname === '/api/v1/me' && user) return send(200, user);
    if (url.pathname.startsWith('/api/v1/wishes')) {
      if (req.method !== 'GET') {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        wishWrites.push([req.method!, url.pathname, raw ? JSON.parse(raw) : undefined]);
        return send(200, {});
      }
      const team = url.pathname.endsWith('/all');
      return send(200, { items: shownWishes.map((w) => (team ? { ...w, waiting: w.id === 1 } : w)) });
    }
    if (url.pathname === '/api/v1/visits') {
      asked.push(url.search);
      return send(200, REPORT);
    }
    // Three searches: one that finds, one that finds close extensions only, one that finds nothing.
    if (url.pathname === '/api/v1/packages') {
      const words = url.searchParams.get('q');
      const found = words && /contrat|@/.test(words) ? 0 : 1;
      return send(200, {
        ...{ items: found ? [CARD] : [], total: found, page: 1, pageSize: 20 },
        ...(words === 'kyc maison' ? { partial: true } : {}),
      });
    }
    return send(404, { error: { code: 'NOT_FOUND', message: 'no' } });
  });
  await new Promise<void>((r) => api.listen(0, '127.0.0.1', r));
  on = await start();
  counting = false;
  off = await start();
});
afterAll(async () => {
  for (const site of sites) site.kill();
  await new Promise((r) => api?.close(r));
});

async function page(address: string, who?: string) {
  const res = await fetch(address, {
    headers: { 'accept-language': 'en', ...(who ? { cookie: `agenteca_session=${who}` } : {}) },
    redirect: 'manual',
  });
  const html = await res.text();
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: address });
  const text = (dom.window.document.querySelector('main')?.textContent ?? '').replace(/\s+/g, ' ');
  return { status: res.status, location: res.headers.get('location'), html, dom, text };
}
/** The script of the counts, written in the page or in a file of the site. */
async function counts(address: string, who?: string): Promise<boolean> {
  const { dom, html } = await page(address, who);
  if (html.includes('/api/v1/visits')) return true;
  for (const script of dom.window.document.querySelectorAll<HTMLScriptElement>('script[src]'))
    if ((await (await fetch(script.src)).text()).includes('/api/v1/visits')) return true;
  return false;
}

describe('visits of the site', () => {
  it('are told by the pages only where they are counted, and not when the team reads them', async () => {
    expect(await counts(`${on}/legal`)).toBe(true);
    expect(await counts(`${on}/legal`, 'octo')).toBe(true);
    expect(await counts(`${on}/legal`, 'root')).toBe(false);
    expect(await counts(`${off}/legal`)).toBe(false);
  });

  it('are explained on the privacy page, which says nothing of them elsewhere', async () => {
    const counted = (await page(`${on}/privacy`)).text;
    expect(counted).toContain('Visits of the site');
    expect(counted).toContain('visits are counted without cookies');
    for (const said of [
      'Never the error message',
      'unless you send them to us',
      'without knowing who wrote them',
    ])
      expect(counted).toContain(said);
    expect(counted).not.toContain('no audience measurement');
    const not = (await page(`${off}/privacy`)).text;
    expect(not).not.toContain('Visits of the site');
    expect(not).not.toContain('Requests for extensions');
    expect(not).toContain('no audience measurement');
  });

  it('are shown to the administrators, with what was used', async () => {
    const { status, text, dom } = await page(`${on}/moderation/visits?days=7`, 'root');
    expect(status).toBe(200);
    expect(asked.at(-1)).toBe('?days=7');
    for (const said of ['1,240', '2,190', 'Open in the app', 'Download the app for Windows', 'kyc-rules'])
      expect(text).toContain(said);
    for (const said of [
      'French 31',
      'relire un contrat 4',
      'kyc-rules, Claude Code, files already in the way 2',
      'kyc-rules, its repository did not answer 1',
      'kyc-rules, Cursor 1',
    ])
      expect(text).toContain(said);
    expect(text).toContain('Nothing over this period.');
    const rows = (id: string) =>
      [...dom.window.document.querySelectorAll(`[aria-labelledby=${id}] tbody tr`)].map((tr) =>
        [...tr.children].map((e) => e.textContent.replace(/[\u2009\u00a0]/g, ' ')),
      );
    expect(rows('visits-days')[0]![0]).toContain('29');
    // By week, from Monday, the latest first.
    expect(rows('visits-weeks')).toEqual([
      ['Dec 28 – 29', '1,240', '100', '20', '5', '10'],
      ['Dec 27', '0', '6', '5', '4', '0'],
    ]);
    dom.window.eval(axe.source);
    const found = await (dom.window as unknown as { axe: typeof axe }).axe.run(dom.window.document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(found.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  it('are shown to no one else', async () => {
    const reader = await page(`${on}/moderation/visits`, 'octo');
    expect(reader.status).toBe(403);
    expect(reader.text).not.toContain('Most seen pages');
    expect((await page(`${on}/moderation/visits`)).location).toContain('/auth/');
  });
});

describe('a search that finds nothing', () => {
  const search = async (words: string, where = on, more = '') => {
    const { dom } = await page(`${where}/?q=${encodeURIComponent(words)}${more}`);
    const { document } = dom.window;
    return {
      missed: document.querySelector('[data-missed]') !== null,
      ask: document.querySelector<HTMLElement>('[data-ask]'),
    };
  };

  it('is marked for the count, and offers to send its words', async () => {
    for (const words of ['relire un contrat', 'kyc maison']) {
      const { missed, ask } = await search(words);
      expect(missed, words).toBe(true);
      expect(ask?.dataset.ask, words).toBe(words);
      // Shown by its script: without one, the button could do nothing.
      expect(ask?.hidden).toBe(true);
    }
    expect(await search('kyc')).toEqual({ missed: false, ask: null });
    expect(await search('')).toEqual({ missed: false, ask: null });
    // The next pages of the same search are not another search.
    expect((await search('kyc maison', on, '&page=2')).missed).toBe(false);
  });

  it('does not offer to send what can lead to a person, nor where nothing is counted', async () => {
    expect(await search('jane@example.org')).toEqual({ missed: true, ask: null });
    expect((await search('relire un contrat', off)).ask).toBeNull();
    for (const words of ['relire un contrat', 'excel 2026', '合同审查']) expect(askable(words)).toBe(true);
    for (const words of ['a', '!!', 'www.example.org', 'https://x.org', '06 12 34 56 78', 'x'.repeat(101)])
      expect(askable(words), words).toBe(false);
  });

  it('counts once: not when the page is read again, nor when its list is sorted', () => {
    const at = 'https://agenteca.org/?q=contrat';
    expect(newSearch('navigate', 'https://agenteca.org/', at)).toBe(true);
    expect(newSearch('navigate', '', at)).toBe(true);
    expect(newSearch('navigate', 'https://news.example.org/?q=contrat', at)).toBe(true);
    expect(newSearch('reload', 'https://agenteca.org/', at)).toBe(false);
    expect(newSearch('back_forward', 'https://agenteca.org/', at)).toBe(false);
    expect(newSearch('navigate', 'https://agenteca.org/?q=contrat&sort=recent', at)).toBe(false);
    expect([languageCode('fr-CA'), languageCode('EN'), languageCode('fil'), languageCode(undefined)]).toEqual(
      ['fr', 'en', undefined, undefined],
    );
  });
});

describe('the page where people say what they would like', () => {
  const wishes = [
    { id: 1, words: 'Préparer un déménagement', language: 'fr', votes: 4, day: '2027-01-02', packages: [] },
    { id: 2, words: 'Help <b>me</b> plan a trip', language: 'en', votes: 1, day: '2027-01-02', packages: [] },
    {
      id: 3,
      words: 'Check a contract before I sign',
      language: 'en',
      votes: 2,
      day: '2027-01-01',
      packages: [{ id: 9, name: 'contract-analyzer', title: 'Understand a contract' }],
    },
  ];
  const lines = (dom: JSDOM, id: string) =>
    [...dom.window.document.querySelectorAll(`[aria-labelledby=${id}] li`)].map((li) =>
      li.textContent.replace(/\s+/g, ' ').trim(),
    );

  it('shows what waits, those of the visitor first, and what has an answer', async () => {
    shownWishes = wishes;
    const { status, dom } = await page(`${on}/requests`);
    expect(status).toBe(200);
    const { document } = dom.window;
    expect(lines(dom, 'open-title')).toEqual([
      'Help <b>me</b> plan a trip Me too 1',
      'Préparer un déménagement Français Me too 4',
    ]);
    expect(document.querySelector('[aria-labelledby=open-title] p[lang=fr]')).not.toBeNull();
    expect(lines(dom, 'answered-title')).toEqual(['Check a contract before I sign Understand a contract']);
    expect(document.querySelector('.wish-answer a')!.getAttribute('href')).toBe(
      '/packages/contract-analyzer',
    );
    // Shown where there is JavaScript, from the first drawing; asleep until their script is there.
    const form = document.querySelector<HTMLFormElement>('form[data-wish]')!;
    expect(form.classList.contains('js-only')).toBe(true);
    expect(form.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-support]')) {
      expect(button.classList.contains('js-only')).toBe(true);
      expect(button.disabled).toBe(true);
    }
    expect(document.querySelector('a[href="/requests"]')!.textContent.trim()).toBe('Ask for a skill');
    dom.window.eval(axe.source);
    const found = await (dom.window as unknown as { axe: typeof axe }).axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(found.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  it('does not exist where nothing is counted', async () => {
    expect((await page(`${off}/requests`)).status).toBe(404);
    expect((await page(off)).dom.window.document.querySelector('a[href="/requests"]')).toBeNull();
  });

  it('is read, answered and emptied by the administrators alone', async () => {
    shownWishes = wishes;
    expect((await page(`${on}/moderation/requests`, 'octo')).status).toBe(403);
    expect((await page(`${on}/moderation/requests`)).location).toContain('/auth/');
    const { status, dom } = await page(`${on}/moderation/requests`, 'root');
    expect(status).toBe(200);
    const forms = [...dom.window.document.querySelectorAll('main form')];
    expect(forms).toHaveLength(3);
    expect(forms[0]!.textContent).toContain('Not read yet');
    expect(forms[2]!.querySelector<HTMLInputElement>('input[name=packages]')!.value).toBe(
      'contract-analyzer',
    );
    const post = (body: Record<string, string>) =>
      fetch(`${on}/moderation/requests`, {
        method: 'POST',
        headers: { cookie: 'agenteca_session=root', origin: on },
        body: new URLSearchParams(body),
      });
    wishWrites.length = 0;
    await post({ id: '2', action: 'show', words: 'Plan a trip', packages: 'trip-plan, packing-list' });
    await post({ id: '1', action: 'erase', words: 'x', packages: '' });
    expect(wishWrites).toEqual([
      ['PUT', '/api/v1/wishes/2', { words: 'Plan a trip', packages: ['trip-plan', 'packing-list'] }],
      ['DELETE', '/api/v1/wishes/1', undefined],
    ]);
  });
});

describe('what a click is counted as', () => {
  const at = 'https://agenteca.org/packages/12?lang=fr';
  it.each([
    [{ data: { installOpen: '' }, href: '#install' }, 'install'],
    [{ data: { copy: 'cmd' } }, 'copy'],
    [{ data: { share: 'https://agenteca.org/' } }, 'share'],
    [{ data: { shareWith: 'copy' } }, 'share'],
    [{ data: { shareWith: 'x' }, href: 'https://x.com/intent/post' }, 'share'],
    [{ data: { select: '12' }, pressed: 'false' }, 'select'],
    [{ data: { select: '12' }, pressed: 'true' }, undefined],
    [{ href: 'agenteca://open?package=pdf@agenteca' }, 'open-app'],
    [{ href: 'vscode://agenteca.agenteca/open?package=pdf@agenteca' }, 'open-vscode'],
    [
      {
        href: 'https://github.com/Agenteca/agenteca-desktop/releases/latest/download/Agenteca-Setup.exe',
      },
      'download-windows',
    ],
    [{ href: 'https://apps.microsoft.com/detail/9N9VZLNL2TT5' }, 'download-windows'],
    [
      { href: 'https://github.com/Agenteca/agenteca-desktop/releases/latest/download/agenteca_amd64.deb' },
      'download-linux',
    ],
    [{ href: 'https://marketplace.visualstudio.com/items?itemName=agenteca.agenteca' }, 'store-vscode'],
    [{ href: 'https://plugins.jetbrains.com/plugin/36194-agenteca' }, 'store-jetbrains'],
    [{ href: 'https://glama.ai/mcp/connectors/org.agenteca/agenteca' }, 'assistant-directory'],
    [{ href: 'https://github.com/Agenteca' }, 'github'],
    [{ href: 'https://github.com/anthropics/skills' }, 'other-site'],
    [{ href: '/auth/github?next=/' }, 'account'],
    [{ href: '/guide' }, undefined],
    [{ href: 'mailto:agenteca@proton.me' }, undefined],
    [{}, undefined],
  ])('%j → %s', (used, name) => expect(clickName(used, at)).toBe(name));

  it('is not counted when the visitor asks not to be followed', () => {
    expect(notCounted({ doNotTrack: '1' })).toBe(true);
    expect(notCounted({ globalPrivacyControl: true })).toBe(true);
    expect(notCounted({ webdriver: true })).toBe(true);
    expect(notCounted({ doNotTrack: null, webdriver: false })).toBe(false);
  });
});
