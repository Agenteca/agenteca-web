import MarkdownIt from 'markdown-it';

/**
 * README of a package as HTML. The text comes from a repository nobody here controls, so:
 * raw HTML is not allowed (it is shown as text), dangerous link schemes are refused (markdown-it's
 * own check), images are not loaded (no tracking pixel, nothing fetched from elsewhere: their
 * description is shown as a link), links to other sites open with `noopener noreferrer`, and
 * links to files of the package lead to the file viewer of the page.
 */
const md = new MarkdownIt({ html: false, linkify: true, typographer: false });

const external = /^[a-z][a-z0-9+.-]*:/i;

/** Path of a relative link, resolved from the root of the package, or undefined if it leaves it. */
export function resolveRelative(href: string): string | undefined {
  const clean = href.split('#')[0]!.split('?')[0]!;
  if (!clean) return undefined;
  const parts: string[] = [];
  for (const segment of clean.replace(/^\.\//, '').split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else parts.push(segment);
  }
  return parts.length > 0 ? parts.join('/') : undefined;
}

export interface ReadmeLinks {
  /** Address of the file viewer for a file of the package, or undefined if the file is not there. */
  fileHref(path: string): string | undefined;
}

export function renderReadme(text: string, links: ReadmeLinks): string {
  const env = { links };
  return md.render(text, env);
}

md.renderer.rules.image = (tokens, idx, _options, env: { links: ReadmeLinks }) => {
  const token = tokens[idx]!;
  const src = token.attrGet('src') ?? '';
  const alt = md.utils.escapeHtml(token.content || src);
  const target = external.test(src) ? src : (env.links.fileHref(resolveRelative(src) ?? '') ?? undefined);
  if (!target || !/^(https?:|\/)/i.test(target)) return `<span class="muted">[${alt}]</span>`;
  const rel = external.test(target) ? ' rel="noopener noreferrer nofollow"' : '';
  return `<a href="${md.utils.escapeHtml(target)}"${rel}>[${alt}]</a>`;
};

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env: { links: ReadmeLinks }, self) => {
  const token = tokens[idx]!;
  const href = token.attrGet('href') ?? '';
  if (external.test(href)) {
    token.attrSet('rel', 'noopener noreferrer nofollow');
  } else if (!href.startsWith('#')) {
    const path = resolveRelative(href);
    const target = path ? env.links.fileHref(path) : undefined;
    if (target) {
      token.attrSet('href', target);
      token.attrSet('rel', 'nofollow');
    } else token.attrSet('href', '#readme');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};
