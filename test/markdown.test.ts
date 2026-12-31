import { describe, expect, it } from 'vitest';
import { renderReadme, resolveRelative } from '../src/lib/markdown.js';

const links = {
  fileHref: (path: string) =>
    path === 'docs/usage.md' ? `/packages/1?tab=files&file=${encodeURIComponent(path)}` : undefined,
};

describe('README rendering', () => {
  it('keeps the text of raw HTML without its tags, and refuses dangerous links', () => {
    const html = renderReadme(
      '# Title\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) <img src=x onerror=alert(1)>',
      links,
    );
    expect(html).toContain('<h2 id="readme-title">Title</h2>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toMatch(/<img/);
  });

  it('puts its headings under the main one of the page', () => {
    expect(renderReadme('Title\n=====\n\n## Use\n\n###### Note', links)).toBe(
      '<h2 id="readme-title">Title</h2>\n<h3 id="readme-use">Use</h3>\n<h6 id="readme-note">Note</h6>\n',
    );
  });

  it('shows raw HTML as its reader sees it on GitHub', () => {
    const html = renderReadme(
      [
        '<!-- Copyright 2026 -->',
        '',
        '<h1 align="center"><img alt="A > B" src="https://example.org/logo.png"> Tools &amp; co</h1>',
        '',
        'Press <kbd>Ctrl</kbd><!-- hidden --> then 1 < 2.',
        '',
        '<details><summary>More</summary>',
        '',
        '**Bold** <img src=javascript:alert(1) alt="<b>x</b>">',
        '',
        '</details>',
        '',
        '<style>p { color: red }</style>',
      ].join('\n'),
      links,
    );
    expect(html).toBe(
      [
        '<p><a href="https://example.org/logo.png" rel="noopener noreferrer nofollow">[A &gt; B]</a> Tools &amp; co</p>',
        '<p>Press Ctrl then 1 &lt; 2.</p>',
        '<p>More</p>',
        '<p><strong>Bold</strong> <span class="muted">[&lt;b&gt;x&lt;/b&gt;]</span></p>',
        '',
      ].join('\n'),
    );
  });

  it('lets no tag through, however it is written', () => {
    for (const raw of [
      '<<script>script>alert(1)<</script>/script>',
      '<p title="</p><script>alert(1)</script>">x</p>',
      '<div>&lt;script&gt;alert(1)&lt;/script&gt;</div>',
      '<scr<!-- -->ipt>alert(1)</scr<!-- -->ipt>',
      '<div><svg/onload=alert(1)><a href="javascript:alert(1)">x</a></div>',
      '<div>\n<img src="x" alt=\'"><script>alert(1)</script>\'>\n</div>',
    ])
      expect(renderReadme(raw, links).replaceAll(/<\/?(p|span)( class="muted")?>/g, ''), raw).not.toMatch(
        /<[a-z/]/i,
      );
  });

  it('leads a table of contents to its headings', () => {
    const html = renderReadme(
      '[Start](#getting-started) [Again](#getting-started-1) [Été](#%C3%A9t%C3%A9) [Gone](#gone) [Bad](#%E0)\n\n## Getting started\n\n## `Getting` started!\n\n## Été',
      links,
    );
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual([
      '#readme-getting-started',
      '#readme-getting-started-1',
      '#readme-%C3%A9t%C3%A9',
      '#readme',
      '#readme',
    ]);
    expect([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1])).toEqual([
      'readme-getting-started',
      'readme-getting-started-1',
      'readme-été',
    ]);
  });

  it('never loads images, and keeps their description as a link', () => {
    const html = renderReadme('![Logo](https://tracker.example/pixel.png) ![Diagram](./diagram.png)', links);
    expect(html).not.toMatch(/<img/);
    expect(html).toContain(
      '<a href="https://tracker.example/pixel.png" rel="noopener noreferrer nofollow">[Logo]</a>',
    );
    expect(html).toContain('<span class="muted">[Diagram]</span>');
  });

  it('sends links to files of the package to the file viewer, and others away safely', () => {
    const html = renderReadme(
      '[usage](./docs/usage.md) [missing](other.md) [site](https://example.org)',
      links,
    );
    expect(html).toContain('href="/packages/1?tab=files&amp;file=docs%2Fusage.md"');
    expect(html).toContain('href="#readme"');
    expect(html).toContain('href="https://example.org" rel="noopener noreferrer nofollow"');
  });

  it('resolves relative paths without leaving the package', () => {
    expect(resolveRelative('./a/../b/c.md#part')).toBe('b/c.md');
    expect(resolveRelative('../outside.md')).toBeUndefined();
  });
});
