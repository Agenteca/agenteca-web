import type { AstroCookies } from 'astro';
import { describe, expect, it } from 'vitest';
import { companyAnswer, serverName } from '../src/lib/company.js';
import { createI18n } from '../src/lib/i18n.js';
import { installWays } from '../src/lib/install-ways.js';
import { setCompanyState, takeCompanyState } from '../src/lib/session.js';

describe('the site of a company', () => {
  it.each([
    ['/', 'door', 'home'],
    ['/company', 'door', 'home'],
    ['/spaces', 'sign-in', 'page'],
    ['/spaces/acme-0123abcd/teams/2', 'sign-in', 'page'],
    ['/activate', 'sign-in', 'page'],
    ['/auth/company', 'page', 'page'],
    ['/auth/company/callback', 'page', 'page'],
    ['/auth/logout', 'page', 'page'],
    ['/robots.txt', 'page', 'page'],
    // What only agenteca.org has.
    ['/packages/3', 'missing', 'missing'],
    ['/collections', 'missing', 'missing'],
    ['/legal', 'missing', 'missing'],
    ['/account', 'missing', 'missing'],
    ['/join', 'missing', 'missing'],
    ['/spacesuit', 'missing', 'missing'],
    ['/sitemap.xml', 'missing', 'missing'],
  ])('answers %s with %s to a stranger, %s to its people', (path, stranger, person) => {
    expect(companyAnswer(path, 'GET', false)).toBe(stranger);
    expect(companyAnswer(path, 'GET', true)).toBe(person);
  });

  it('brings back to its door a form sent after the end of the session', () => {
    expect(companyAnswer('/spaces/acme/people', 'POST', false)).toBe('door');
    expect(companyAnswer('/spaces/acme/people', 'POST', true)).toBe('page');
  });

  it('names the server as the company', () => {
    expect(serverName('acme-sas-0123abcd')).toBe('acme-sas');
    expect(serverName('acme')).toBe('acme');
  });

  it('remembers a sign-in once, and comes back to a page of the site only', () => {
    const jar = new Map<string, string>();
    const cookies = {
      set: (name: string, value: string) => void jar.set(name, value),
      get: (name: string) => (jar.has(name) ? { value: jar.get(name)! } : undefined),
      delete: (name: string) => void jar.delete(name),
    } as unknown as AstroCookies;
    const saved = { state: 's', nonce: 'n', verifier: 'v', next: '//evil.test' };
    setCompanyState(cookies, saved, new Request('https://agenteca.acme.test/auth/company'));
    expect(takeCompanyState(cookies)).toEqual({ ...saved, next: '/' });
    expect(takeCompanyState(cookies)).toBeUndefined();
    for (const bad of ['{', 'null', '{"state":"s"}', '{"state":"s","nonce":"","verifier":"v"}']) {
      jar.set('agenteca_company', bad);
      expect(takeCompanyState(cookies)).toBeUndefined();
    }
  });

  it('says how to connect a computer to it, in every way to install', () => {
    const target = {
      name: 'quote@acme-0123abcd',
      repository: 'acme/skills',
      tools: ['claude', 'cursor'] as const,
      installCommand: 'ahub add quote@acme-0123abcd',
      vscodeLink: 'vscode://x',
      space: { search: 'quote', server: { url: 'https://agenteca.acme.test', name: 'acme' } },
    };
    const ways = installWays(target, createI18n('en'));
    expect(ways.length).toBeGreaterThan(4);
    for (const way of ways) {
      const step = way.steps[1]!;
      expect(step.once, way.id).toBe(true);
      const commands = step.parts.flatMap((p) => p.commands ?? []);
      expect(commands[0]).toMatch(/ registry add https:\/\/agenteca\.acme\.test --name acme$/);
      expect(commands[1]).toMatch(/ login --registry acme$/);
    }
    const links = ways.flatMap((w) => w.steps.flatMap((s) => s.parts.flatMap((p) => p.links ?? [])));
    expect(links.find((l) => l.action === 'download-app')?.href).toBe('https://agenteca.org/download');
  });
});
