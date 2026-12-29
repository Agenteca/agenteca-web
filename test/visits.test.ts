import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { type ChildProcess, spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clickName, notCounted } from '../src/lib/visits.js';

/** Runs the built site (dist/) against a fake API that counts the visits, or not. */
const ENTRY = fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url));
const person = { id: 1, email: 'x@users.test', avatarUrl: null, spaces: false, work: null };
const USERS: Record<string, unknown> = {
  root: { ...person, login: 'root', name: 'Root', role: 'admin' },
  octo: { ...person, id: 2, login: 'octo', name: 'Octo', role: 'reader' },
};
const PAGE = { page: '/packages/12', name: 'kyc-rules' };
const REPORT = {
  counting: true,
  days: [
    { day: '2026-12-28', visitors: 40, pages: 90, clicks: 11, installs: 3 },
    { day: '2026-12-29', visitors: 1200, pages: 2100, clicks: 52, installs: 7 },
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
  installs: [{ ...PAGE, count: 8 }],
  tools: [{ tool: 'mistral', count: 8 }],
  accounts: { total: 14, recent: 5 },
  spaces: { total: 2, recent: 1 },
};
let counting = true;
const asked: string[] = [];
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
  api = createServer((req, res) => {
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
    if (url.pathname === '/api/v1/visits') {
      asked.push(url.search);
      return send(200, REPORT);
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
    expect(counted).not.toContain('no audience measurement');
    const not = (await page(`${off}/privacy`)).text;
    expect(not).not.toContain('Visits of the site');
    expect(not).toContain('no audience measurement');
  });

  it('are shown to the administrators, with what was used', async () => {
    const { status, text, dom } = await page(`${on}/moderation/visits?days=7`, 'root');
    expect(status).toBe(200);
    expect(asked.at(-1)).toBe('?days=7');
    for (const said of ['1,240', '2,190', 'Open in the app', 'Download the app for Windows', 'kyc-rules'])
      expect(text).toContain(said);
    expect(text).toContain('Nothing over this period.');
    const days = [...dom.window.document.querySelectorAll('tbody th')].map((e) => e.textContent);
    expect(days[0]).toContain('29');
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

describe('what a click is counted as', () => {
  const at = 'https://agenteca.org/packages/12?lang=fr';
  it.each([
    [{ data: { installOpen: '' }, href: '#install' }, 'install'],
    [{ data: { copy: 'cmd' } }, 'copy'],
    [{ data: { share: 'https://agenteca.org/' } }, 'share'],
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
