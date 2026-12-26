import { describe, expect, it } from 'vitest';
import {
  appLink,
  installAllCommand,
  packCommand,
  packEditorLink,
  parseSelection,
  SELECTION_MAX,
  selectionHref,
  selectionPack,
  selectionTitle,
} from '../src/lib/selection.js';

const params = (qs: string) => new URLSearchParams(qs);

describe('selection in an address', () => {
  it('reads the identifiers, once each, in order, thirty at most', () => {
    expect(parseSelection(params('p=5-13-5-22'))).toEqual([5, 13, 22]);
    expect(parseSelection(params('p=5,13&p=22'))).toEqual([5, 13, 22]);
    expect(parseSelection(params('p=-0--x-7;drop'))).toEqual([7]);
    expect(parseSelection(params(''))).toEqual([]);
    const many = Array.from({ length: 50 }, (_, i) => i + 1).join('-');
    expect(parseSelection(params(`p=${many}`))).toHaveLength(SELECTION_MAX);
  });

  it('keeps a title short and plain, without any address', () => {
    expect(selectionTitle(params('title=%20Outils%0Adu%20%20service%20'))).toBe('Outils du service');
    expect(selectionTitle(params('title=%C2%AB%20<b>Demo</b>%20%C2%BB'))).toBe('bDemo/b');
    for (const bad of ['Go to evil.com', 'https://x.y', 'www.site', 'write a@b.c'])
      expect(selectionTitle(params(`title=${encodeURIComponent(bad)}`)), bad).toBe('');
    expect([...selectionTitle(params(`title=${'é'.repeat(200)}`))]).toHaveLength(60);
    expect(selectionTitle(params('title=Node.js%20v2.0'))).toBe('Node.js v2.0');
  });

  it('writes the address back', () => {
    expect(selectionHref([5, 13])).toBe('/selection?p=5-13');
    expect(selectionHref([5], 'À lire')).toBe('/selection?p=5&title=%C3%80+lire');
    expect(selectionHref([])).toBe('/selection');
  });

  it('gives the link of the app and the command for all of them', () => {
    const pkg = (name: string, catalog = 'default') => ({
      name,
      catalog,
      installCommand: `ahub add acme/${name}`,
    });
    expect(appLink([pkg('a'), pkg('b')])).toBe('agenteca://open?package=a%40agenteca&package=b%40agenteca');
    expect(appLink([pkg('a'), pkg('b', 'other')])).toBeUndefined();
    expect(appLink([])).toBeUndefined();
    // Too long for Windows: the terminal remains.
    expect(appLink(Array.from({ length: 30 }, (_, i) => pkg(`${'n'.repeat(90)}${i}`)))).toBeUndefined();
    expect(installAllCommand([pkg('a'), pkg('b')])).toBe('ahub add acme/a acme/b');
  });

  it('keeps the pack the extensions were ticked in', () => {
    expect(selectionPack(params('pack=human-resources'))).toBe('human-resources');
    for (const bad of ['', 'pack=', 'pack=A%20b', 'pack=../x', `pack=${'a'.repeat(64)}`])
      expect(selectionPack(params(bad))).toBeUndefined();
    expect(selectionHref([3, 1], '', 'legal')).toBe('/selection?p=3-1&pack=legal');
    expect(selectionHref([], '', 'legal')).toBe('/collections/legal');
    expect(appLink([{ name: 'a', catalog: 'default' }], 'legal')).toBe(
      'agenteca://open?package=a%40agenteca&pack=legal',
    );
    expect(packCommand({ slug: 'legal' })).toBe('ahub add pack:legal');
    expect(packCommand({ slug: 'legal', only: ['a', 'b'] })).toBe('ahub add pack:legal --only a,b');
    expect(packEditorLink({ slug: 'legal', only: ['a', 'b'] })).toBe(
      'vscode://agenteca.agenteca/open?pack=legal&only=a,b',
    );
  });
});
