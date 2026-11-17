import { describe, expect, it } from 'vitest';
import { renderReadme, resolveRelative } from '../src/lib/markdown.js';

const links = {
  fileHref: (path: string) =>
    path === 'docs/usage.md' ? `/packages/1?tab=files&file=${encodeURIComponent(path)}` : undefined,
};

describe('README rendering', () => {
  it('shows raw HTML as text and refuses dangerous links', () => {
    const html = renderReadme(
      '# Title\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) <img src=x onerror=alert(1)>',
      links,
    );
    expect(html).toContain('<h1>Title</h1>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toMatch(/<img/);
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
