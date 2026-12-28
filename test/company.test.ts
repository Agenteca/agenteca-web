import type { AstroCookies } from 'astro';
import { describe, expect, it } from 'vitest';
import { companyAnswer } from '../src/lib/company.js';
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
      appLink: 'agenteca://open?package=x',
      space: { search: 'quote', server: 'https://agenteca.acme.test' },
    };
    const ways = installWays(target, createI18n('en'));
    expect(ways.length).toBeGreaterThan(4);
    const typed = Object.fromEntries(
      ways.map((way) => {
        const step = way.steps.find((s) => s.title === 'Connect your computer to this site')!;
        expect(step.once, way.id).toBe(true);
        expect(step.parts.at(-1)?.links?.[0]?.href, way.id).toBe('/activate');
        return [way.id, step.parts.flatMap((p) => p.commands ?? [])];
      }),
    );
    // One command, or nothing to type but the address: the app and the editors need no terminal.
    expect(typed).toEqual({
      claude: ['ahub login https://agenteca.acme.test'],
      cursor: ['https://agenteca.acme.test'],
      app: ['https://agenteca.acme.test'],
      terminal: ['ahub login https://agenteca.acme.test'],
      editor: ['https://agenteca.acme.test'],
      mcp: ['npx -y @agenteca/cli login https://agenteca.acme.test'],
    });
    // The link to the app gives it the address: it comes first.
    const app = ways.find((w) => w.id === 'app')!.steps.map((s) => s.title);
    expect(app.indexOf('Open the extension in it')).toBeLessThan(
      app.indexOf('Connect your computer to this site'),
    );
    const links = ways.flatMap((w) => w.steps.flatMap((s) => s.parts.flatMap((p) => p.links ?? [])));
    expect(links.find((l) => l.action === 'download-app')?.href).toBe('https://agenteca.org/download');
  });
});
