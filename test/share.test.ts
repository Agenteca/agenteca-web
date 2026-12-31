import { describe, expect, it } from 'vitest';
import { LOCALES } from '../src/lib/i18n.js';
import { drawPreview, pieces, PREVIEW_HEIGHT, PREVIEW_WIDTH, wrap } from '../src/lib/preview.js';
import { previewAnswer } from '../src/lib/preview-answer.js';
import { SHARE_TARGETS, sharedUrl, shareHref } from '../src/lib/share.js';

/** Ten units for each letter: the lines can be counted by hand. */
const measure = (s: string): number => [...s].length * 10;

describe('the address that is sent', () => {
  it('names the language, except English, the one of a program that asks for none', () => {
    expect(sharedUrl('https://agenteca.org/packages/2', 'en')).toBe('https://agenteca.org/packages/2');
    expect(sharedUrl('https://agenteca.org/packages/2', 'fr')).toBe(
      'https://agenteca.org/packages/2?lang=fr',
    );
  });

  it('arrives whole on each network, whatever the title holds', () => {
    const url = 'https://agenteca.org/packages/2?lang=fr';
    const said = '« Coût & marge »\u00a0: 100\u202f% #1 + “plus”';
    const to = (target: (typeof SHARE_TARGETS)[number]) => new URL(shareHref(target, url, said));
    expect(to('linkedin').origin).toBe('https://www.linkedin.com');
    expect(to('linkedin').searchParams.get('url')).toBe(url);
    expect([to('x').searchParams.get('text'), to('x').searchParams.get('url')]).toEqual([said, url]);
    expect(to('whatsapp').searchParams.get('text')).toBe(`${said}\n${url}`);
    expect(to('email').protocol).toBe('mailto:');
    expect(to('email').searchParams.get('subject')).toBe(said);
    expect(to('email').searchParams.get('body')).toBe(`${said}\n\n${url}`);
    // An e-mail program shows a "+" as it is, not as a space.
    expect(shareHref('email', url, 'a b')).toContain('subject=a%20b&');
  });
});

describe('the lines of the picture', () => {
  it('are cut between words, a sign staying with its word', () => {
    expect(pieces('Relire, puis « signer » !', 'fr').join('')).toBe('Relire, puis « signer » !');
    expect(pieces('Relire, puis signer', 'fr')).toEqual(['Relire, ', 'puis ', 'signer']);
    expect(pieces('创建文档。', 'zh').at(-1)).toMatch(/。$/);
  });

  it('say that something is left out, and never go past the edge', () => {
    const fit = (text: string, max: number, width = 100, language = 'en') =>
      wrap(text, { width, max, language, measure });
    expect(fit('one two three', 2)).toEqual({ lines: ['one two', 'three'], cut: false });
    expect(fit('one two three four five', 2)).toEqual({ lines: ['one two', 'three…'], cut: true });
    expect(fit('', 2)).toEqual({ lines: [], cut: false });
    expect(fit('incomprehensibilities', 1).lines[0]).toMatch(/^incompr.*…$/);
    for (const [text, language] of [
      ['Créer, relire et corriger des documents Word (.docx) : rapports, notes, lettres', 'fr'],
      ['跨四个平台研究关键词、创建广告、分析效果并优化预算。需要账号。', 'zh'],
      ['व्यवहार के आँकड़े, रिकॉर्ड किए सत्र और ग्राहक अनुभव देखें।', 'hi'],
    ] as const)
      for (const max of [1, 2, 3])
        for (const line of fit(text, max, 120, language).lines)
          expect(measure(line), line).toBeLessThanOrEqual(120);
  });
});

/** Width and height written in a JPEG file. */
function jpegSize(file: Buffer): [number, number] {
  let at = 2;
  while (at < file.length) {
    const marker = file[at + 1]!;
    if (marker >= 0xc0 && marker <= 0xc3) return [file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)];
    at += 2 + file.readUInt16BE(at + 2);
  }
  throw new Error('no size');
}

describe('the picture', () => {
  const said = {
    en: 'Create Word documents',
    fr: 'Créer des œuvres à Noël',
    es: '¿Qué año?',
    zh: '创建和编辑文档',
    hi: 'दस्तावेज़ बनाएँ',
  };

  it('is drawn in every language, light enough for the messaging apps', async () => {
    const seen = new Set<string>();
    for (const locale of LOCALES) {
      const file = await drawPreview({
        kind: said[locale],
        title: said[locale],
        text: said[locale].repeat(12),
        note: '@acme',
        icon: { hue: 200, letters: 'AB' },
        language: locale,
      });
      expect(jpegSize(file)).toEqual([PREVIEW_WIDTH, PREVIEW_HEIGHT]);
      expect(file.length).toBeGreaterThan(20_000);
      expect(file.length).toBeLessThan(300_000);
      seen.add(file.toString('base64'));
    }
    expect(seen.size).toBe(LOCALES.length);
  });
});

describe('the pictures asked for', () => {
  it('are drawn once, count for several requests, and never pile up', async () => {
    let spent = 0;
    const ask = (title: string, locale = 'en') =>
      previewAnswer(
        { params: { locale }, locals: { spend: (n: number) => (spent += n) } as unknown as App.Locals },
        () => Promise.resolve({ kind: 'Extension', title, text: '', note: '' }),
      );
    expect((await ask('Again')).headers.get('content-type')).toBe('image/jpeg');
    expect(spent).toBe(5);
    expect((await ask('Again')).status).toBe(200);
    expect(spent).toBe(5);
    expect((await ask('Again', 'xx')).status).toBe(404);
    const all = await Promise.all(Array.from({ length: 60 }, (_, n) => ask(`Picture ${n}`)));
    const refused = all.filter((r) => r.status === 503);
    expect(refused).toHaveLength(10);
    expect(refused[0]!.headers.get('retry-after')).toBe('5');
    expect(all.filter((r) => r.status === 200)).toHaveLength(50);
    expect((await ask('Picture 59')).status).toBe(200);
  }, 30_000);
});
