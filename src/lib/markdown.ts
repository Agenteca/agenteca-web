import MarkdownIt from 'markdown-it';

/**
 * README of a package as HTML. The text comes from a repository nobody here controls, so:
 * raw HTML never reaches the page (its text is kept, its tags and comments are dropped, as a reader of
 * GitHub sees it), dangerous link schemes are refused (markdown-it's own check), images are not
 * loaded (no tracking pixel, nothing fetched from elsewhere: their description is shown as a link),
 * links to other sites open with `noopener noreferrer`, links to files of the package lead to the
 * file viewer of the page, and links to a heading (a table of contents) lead to it.
 */
const md = new MarkdownIt({ html: true, linkify: true, typographer: false });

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

interface Env {
  links: ReadmeLinks;
  /** Names of the headings, as GitHub makes them; in the page they start with `readme-`. */
  headings: Set<string>;
}

/** Name GitHub gives to a heading: `Getting started!` is `getting-started`. */
const slug = (heading: string): string =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replaceAll(' ', '-');

export function renderReadme(text: string, links: ReadmeLinks): string {
  const env: Env = { links, headings: new Set() };
  const tokens = md.parse(text, env);
  // The page has its own main heading: those of the README come one level below.
  for (const token of tokens)
    if (token.type === 'heading_open' || token.type === 'heading_close')
      token.tag = `h${Math.min(6, Number(token.tag[1]) + 1)}`;
  for (const [i, token] of tokens.entries()) {
    if (token.type !== 'heading_open') continue;
    const words = (tokens[i + 1]?.children ?? []).filter(
      (t) => t.type === 'text' || t.type === 'code_inline',
    );
    const name = slug(words.map((t) => t.content).join(''));
    if (!name) continue;
    let unique = name;
    for (let n = 1; env.headings.has(unique); n++) unique = `${name}-${n}`;
    env.headings.add(unique);
    token.attrSet('id', `readme-${unique}`);
  }
  return md.renderer.render(tokens, md.options, env);
}

/** An image is a link named after its description: nothing is loaded from elsewhere. */
function imageLink(src: string, description: string, env: Env): string {
  const alt = md.utils.escapeHtml(description || src);
  const target = external.test(src) ? src : (env.links.fileHref(resolveRelative(src) ?? '') ?? undefined);
  if (!target || !/^(https?:|\/)/i.test(target)) return `<span class="muted">[${alt}]</span>`;
  const rel = external.test(target) ? ' rel="noopener noreferrer nofollow"' : '';
  return `<a href="${md.utils.escapeHtml(target)}"${rel}>[${alt}]</a>`;
}

md.renderer.rules.image = (tokens, idx, _options, env: Env) =>
  imageLink(tokens[idx]!.attrGet('src') ?? '', tokens[idx]!.content, env);

/** What a reader sees of raw HTML: its text, escaped, and its images as links. No tag goes through. */
function withoutTags(raw: string, env: Env): string {
  const visible = raw
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
  const attribute = (tag: string, name: string): string => {
    const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
    return md.utils.unescapeAll(m?.[1] ?? m?.[2] ?? m?.[3] ?? '');
  };
  let html = '';
  let from = 0;
  for (const m of visible.matchAll(/<\/?([a-z][\w:-]*)(?:"[^"]*"|'[^']*'|[^'"<>])*>/gi)) {
    html += md.utils.escapeHtml(md.utils.unescapeAll(visible.slice(from, m.index)));
    if (/^img$/i.test(m[1]!)) html += imageLink(attribute(m[0], 'src'), attribute(m[0], 'alt'), env);
    from = m.index + m[0].length;
  }
  return html + md.utils.escapeHtml(md.utils.unescapeAll(visible.slice(from)));
}

md.renderer.rules.html_inline = (tokens, idx, _options, env: Env) => withoutTags(tokens[idx]!.content, env);
md.renderer.rules.html_block = (tokens, idx, _options, env: Env) => {
  const text = withoutTags(tokens[idx]!.content, env).trim();
  return text ? `<p>${text}</p>\n` : '';
};

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env: Env, self) => {
  const token = tokens[idx]!;
  const href = token.attrGet('href') ?? '';
  if (external.test(href)) {
    token.attrSet('rel', 'noopener noreferrer nofollow');
  } else if (href.startsWith('#')) {
    let name = href.slice(1).toLowerCase();
    try {
      name = decodeURIComponent(name);
    } catch {
      // Not an encoded name: compared as it is.
    }
    token.attrSet('href', env.headings.has(name) ? `#readme-${encodeURIComponent(name)}` : '#readme');
  } else {
    const path = resolveRelative(href);
    const target = path ? env.links.fileHref(path) : undefined;
    if (target) {
      token.attrSet('href', target);
      token.attrSet('rel', 'nofollow');
    } else token.attrSet('href', '#readme');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};
