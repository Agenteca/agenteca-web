import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/lib/format.js';

/** Reads the color tokens of both themes from the style sheet. */
function themes(): { light: Record<string, string>; dark: Record<string, string> } {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const block = (selector: string): Record<string, string> => {
    const start = css.indexOf(`${selector} {`);
    expect(start, selector).toBeGreaterThanOrEqual(0);
    const body = css.slice(start, css.indexOf('}', start));
    const tokens: Record<string, string> = {};
    for (const t of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) tokens[t[1]!] = t[2]!;
    return tokens;
  };
  const dark = block(":root[data-theme='dark']");
  // The dark theme asked by the system is the same as the one chosen with the switch.
  expect(block(":root:not([data-theme='light'])")).toEqual(dark);
  return { light: block(':root'), dark };
}

// Normal text: 4.5:1 (WCAG 1.4.3). Interface components and focus: 3:1 (WCAG 1.4.11).
const TEXT_PAIRS: Array<[string, string]> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'code-bg'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['muted', 'surface-2'],
  ['text', 'surface-2'],
  ['accent', 'accent-soft'],
  ['accent', 'bg'],
  ['accent', 'surface'],
  ['accent-contrast', 'accent'],
  ['danger', 'danger-bg'],
  ['warning', 'warning-bg'],
  ['ok', 'ok-bg'],
];
const UI_PAIRS: Array<[string, string]> = [
  ['control-border', 'bg'],
  ['control-border', 'surface'],
  ['control-border', 'surface-2'],
  ['focus', 'bg'],
  ['focus', 'surface'],
  ['star', 'bg'],
  ['star', 'surface'],
  ['star', 'surface-2'],
];

describe('contrastes WCAG AA', () => {
  for (const [name, tokens] of Object.entries(themes())) {
    it(`${name} theme: text ≥ 4.5:1, components ≥ 3:1`, () => {
      for (const [fg, bg] of TEXT_PAIRS) {
        expect(contrastRatio(tokens[fg]!, tokens[bg]!), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const [fg, bg] of UI_PAIRS) {
        expect(contrastRatio(tokens[fg]!, tokens[bg]!), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it('the coloured end of the big titles is readable over the lights of the band', () => {
    for (const [name, tokens] of Object.entries(themes()))
      for (const light of ['bg', 'aurora-1', 'aurora-2', 'aurora-3'])
        // Big text: 3:1. By night the lights are drawn half transparent over the page.
        if (name === 'light' || light === 'bg')
          expect(
            contrastRatio(tokens['title-end']!, tokens[light]!),
            `${name}, ${light}`,
          ).toBeGreaterThanOrEqual(3);
  });

  it('the widths of the media queries follow the size of the text', () => {
    const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
    expect(css.match(/@media[^{]*\dpx[^{]*\{/g)).toBeNull();
  });

  it('both themes define the same tokens', () => {
    const { light, dark } = themes();
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  });
});

describe('fields on a touch screen', () => {
  it('have a text of 16 px or more, or Safari zooms the whole page on an iPhone', () => {
    const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const selectors = (list: string) => list.split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    const touch = /@media \(pointer: coarse\) \{\s*([^{}]+)\{\s*font-size: max\(1rem, 16px\);/.exec(css);
    expect(touch).not.toBeNull();
    const small = [...css.slice(0, touch!.index).matchAll(/([^{}]+)\{[^{}]*font-size: 0?\.\d+rem/g)]
      .flatMap((rule) => selectors(rule[1]!))
      .filter((s) => /(^| )(input|select|textarea)(\[[^\]]+\])?$/.test(s));
    expect(small.length).toBeGreaterThan(5);
    expect(small.filter((s) => !selectors(touch![1]!).includes(s))).toEqual([]);
    const later = [
      ...css.slice(touch!.index + touch![0].length).matchAll(/([^{}]+)\{[^{}]*font-size: 0?\.\d+rem/g),
    ];
    expect(
      later
        .flatMap((rule) => selectors(rule[1]!))
        .filter((s) => /(^| )(input|select|textarea)(\[[^\]]+\])?$/.test(s)),
    ).toEqual([]);
  });
});
