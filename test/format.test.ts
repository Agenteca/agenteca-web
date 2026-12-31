import { describe, expect, it } from 'vitest';
import { apiBase, searchQuery, type Tool } from '../src/lib/api.js';
import {
  authorship,
  contrastRatio,
  formatDate,
  formatSize,
  packagePath,
  pageSummary,
  pageTitle,
  parsePage,
  parseTool,
  scanSentence,
} from '../src/lib/format.js';
import { createI18n, negotiateLocale, pickLocale } from '../src/lib/i18n.js';

describe('display helpers', () => {
  it('validates the URL parameters', () => {
    expect(parseTool('cursor')).toBe('cursor');
    expect(parseTool('emacs')).toBeUndefined();
    expect(parseTool(null)).toBeUndefined();
    expect(parsePage('3')).toBe(3);
    for (const bad of ['0', '-1', 'abc', '1.5', '999999', null]) expect(parsePage(bad)).toBe(1);
  });

  it('builds the search links', () => {
    expect(searchQuery({})).toBe('');
    expect(searchQuery({ q: 'relecture de code', tool: 'claude', page: 2 })).toBe(
      '?q=relecture+de+code&tool=claude&page=2',
    );
    expect(searchQuery({ q: 'a&b=c', page: 1 })).toBe('?q=a%26b%3Dc');
    expect(apiBase({ AGENTECA_API_URL: 'http://api:8080/' })).toBe('http://api:8080');
    expect(apiBase({})).toBe('http://localhost:8080');
  });

  it('formats sizes, dates and plurals in each language', () => {
    // Intl writes non-breaking spaces, which differ between languages: comparisons ignore them.
    const plain = (text: string): string => text.replace(/\s/g, ' ');
    expect(plain(formatSize(512, 'fr'))).toBe('512 octets');
    expect(plain(formatSize(1536, 'fr'))).toBe('1,5 ko');
    expect(plain(formatSize(1536, 'en'))).toBe('1.5 kB');
    expect(plain(formatSize(1, 'en'))).toBe('1 byte');
    expect(formatDate('2026-11-10T21:00:00.000Z', 'fr')).toBe('10 novembre 2026');
    expect(formatDate('2026-11-10T21:00:00.000Z', 'en')).toBe('November 10, 2026');
    expect(formatDate('2026-11-10T21:00:00.000Z', 'zh')).toBe('2026年11月10日');
    const forms = '{0} extension|{0} extensions';
    expect([0, 1, 2].map((n) => createI18n('en').plural(n, forms))).toEqual([
      '0 extensions',
      '1 extension',
      '2 extensions',
    ]);
    expect([0, 1, 2].map((n) => createI18n('fr').plural(n, forms))).toEqual([
      '0 extension',
      '1 extension',
      '2 extensions',
    ]);
    expect(createI18n('zh').plural(3, forms)).toBe('3 个扩展');
    expect(createI18n('es').t('Page {0} of {1}', [2, 3])).toBe('Página 2 de 3');
    expect(createI18n('hi').t('a text nobody translated')).toBe('a text nobody translated');
  });

  it('picks the language: address, then cookie, then browser, then English', () => {
    expect(pickLocale({})).toBe('en');
    expect(pickLocale({ header: 'fr-CH, fr;q=0.9, en;q=0.8' })).toBe('fr');
    expect(pickLocale({ header: 'de;q=0.9, es;q=0.4, hi;q=0.8' })).toBe('hi');
    expect(pickLocale({ header: 'fr;q=0, zh-TW' })).toBe('zh');
    expect(pickLocale({ header: 'fr', cookie: 'es' })).toBe('es');
    expect(pickLocale({ header: 'fr', cookie: 'es', query: 'hi' })).toBe('hi');
    expect(pickLocale({ header: 'fr', cookie: 'xx', query: '../etc' })).toBe('fr');
    expect(negotiateLocale('*')).toBeUndefined();
  });

  it('sums up the scan in one sentence', () => {
    const fr = createI18n('fr');
    expect(scanSentence([], false, fr)).toContain('rien trouvé de suspect');
    const critical = {
      ruleId: 'AHUB-U001',
      severity: 'critical' as const,
      path: 'a',
      line: 1,
      column: 1,
      message: 'm',
    };
    expect(scanSentence([critical], true, fr)).toContain('1 problème grave');
    expect(scanSentence([critical, critical], true, createI18n('en'))).toContain('2 serious problems');
    expect(
      scanSentence(
        [
          { ...critical, severity: 'warning' },
          { ...critical, severity: 'info' },
        ],
        false,
        fr,
      ),
    ).toContain('2 éléments inhabituels');
  });

  it('computes the WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#767676', '#ffffff')).toBeGreaterThan(4.5);
  });
});

describe('authorship', () => {
  it('names the owner of the repository, and the account that added it when another one did', () => {
    expect(
      authorship({ repository: 'github.com/anthropics/skills/skills/pdf', owner: { login: 'Agenteca' } }),
    ).toEqual({
      author: 'anthropics',
      addedBy: 'Agenteca',
    });
    expect(authorship({ repository: 'https://github.com/Acme/tool', owner: { login: 'acme' } })).toEqual({
      author: 'Acme',
      addedBy: undefined,
    });
    expect(authorship({ repository: 'acme/tool', owner: null })).toEqual({
      author: 'acme',
      addedBy: undefined,
    });
    // Outside GitHub, only the account is known.
    expect(authorship({ repository: 'gitlab.com/acme/tool', owner: { login: 'alice' } })).toEqual({
      author: 'alice',
      addedBy: undefined,
    });
  });
});

describe('the title of an extension page', () => {
  const en = createI18n('en');
  const parts = { skills: 0, agents: 0, commands: 0, instructions: 0, hooks: 0, mcpServers: 0 };
  const skill = { ...parts, skills: 1 };

  it('says its name, what it is and what it does', () => {
    const pdf = { name: 'pdf', title: 'Fill in, merge and convert PDFs' };
    expect(pageTitle({ ...pdf, contents: skill }, en)).toBe('pdf skill: Fill in, merge and convert PDFs');
    expect(pageTitle({ ...pdf, contents: { ...parts, mcpServers: 1 } }, en)).toBe(
      'pdf MCP server: Fill in, merge and convert PDFs',
    );
    expect(pageTitle({ ...pdf, contents: { ...skill, agents: 2 } }, en)).toBe(
      'pdf extension: Fill in, merge and convert PDFs',
    );
    expect(pageTitle({ ...pdf, title: 'Remplir des PDF', contents: skill }, createI18n('fr'))).toBe(
      'Compétence pdf\u00a0: Remplir des PDF',
    );
  });

  it('takes the first sentence of its description when it has no clear name', () => {
    const description =
      'Deploy web projects to Netlify using the Netlify CLI (`npx netlify`). Use when asked.';
    expect(pageTitle({ name: 'netlify-deploy', description, contents: skill }, en)).toBe(
      'netlify-deploy skill: Deploy web projects to Netlify using the…',
    );
    expect(
      pageTitle(
        { name: 'xlsx', description: '打开、创建、修正和转换电子表格。结果始终是电子表格文件。' },
        createI18n('zh'),
      ),
    ).toBe('xlsx 扩展：打开、创建、修正和转换电子表格');
  });

  it('keeps the name alone without a useful description', () => {
    expect(pageTitle({ name: 'pdf', description: null }, en)).toBe('pdf');
    expect(pageTitle({ name: 'pdf', description: 'PDF' }, en)).toBe('pdf');
    const name = 'a-very-long-name-that-leaves-no-room-for-anything-else-at-all';
    expect(pageTitle({ name, description: 'Does things.' }, en)).toBe(name);
  });

  it('stays within the length of a search result', () => {
    const title = pageTitle({ name: 'code-review', description: 'Review a pull request '.repeat(10) }, en);
    expect(title.length).toBeLessThanOrEqual(70);
    expect(title.endsWith('…')).toBe(true);
  });
});

describe('the text under the title in a search result', () => {
  const en = createI18n('en');

  it('says for which assistants, and stays short', () => {
    const tools = ['claude', 'codex', 'copilot', 'cursor', 'opencode', 'gemini'] as Tool[];
    const text = pageSummary({ description: 'Use this skill for PDF files. '.repeat(20), tools }, en);
    expect(text).toMatch(/… For Claude Code, Codex, GitHub Copilot and 3 others\.$/);
    expect(text?.length).toBeLessThanOrEqual(160);
    expect(pageSummary({ description: 'Reads PDFs', tools: ['claude'] }, en)).toBe(
      'Reads PDFs. For Claude Code.',
    );
    expect(pageSummary({ description: null, tools: [] }, en)).toBeUndefined();
  });
});

describe('the address of an extension', () => {
  it('has its name in the public catalog, and its number wherever a name could mislead', () => {
    const at = (name: string, catalog = 'default') => packagePath({ id: 7, name, catalog });
    expect(at('pdf')).toBe('/packages/pdf');
    expect(at('code-review.v2')).toBe('/packages/code-review.v2');
    // Another catalog may have the same name; digits alone are a number; the rest does not belong in an address.
    for (const [name, catalog] of [
      ['pdf', 'interne'],
      ['2048', 'default'],
      ['PDF', 'default'],
      ['a/b', 'default'],
      ['..', 'default'],
      ['', 'default'],
    ])
      expect(at(name!, catalog), name).toBe('/packages/7');
  });
});
