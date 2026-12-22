import type { PackageItem } from './api.js';

/**
 * A selection: a few extensions chosen by a visitor, to install at once or to share. It lives in
 * its address (`/selection?p=5-13-22&title=…`) and, while it is being made, in the visitor's
 * browser: the catalog keeps no copy of it.
 */

/** Enough for a team's tools, short enough for a link that every chat and system accepts. */
export const SELECTION_MAX = 30;
export const SELECTION_TITLE_MAX = 60;

/** Identifiers of the extensions, in the order given; `5-13`, `5,13` and repeated `p=` all work. */
export function parseSelection(params: URLSearchParams): number[] {
  const ids = params
    .getAll('p')
    .join('-')
    .slice(0, 1000)
    .split(/[^0-9]+/)
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  return [...new Set(ids)].slice(0, SELECTION_MAX);
}

/**
 * Title given by the person who shares the selection: a short plain text. Shown as theirs, never as
 * a message of the site, and without anything that reads as an address to visit.
 */
export function selectionTitle(params: URLSearchParams): string {
  const title = (params.get('title') ?? '')
    .replace(/[\p{C}\s]+/gu, ' ')
    .replace(/[«»“”"<>]/g, '')
    .trim();
  if (/:\/\/|www\.|@|\b[\w-]+\.(com|org|net|io|app|dev|fr|me|co|xyz|info|ru|cn|top)\b/i.test(title))
    return '';
  return [...title].slice(0, SELECTION_TITLE_MAX).join('').trim();
}

export function selectionHref(ids: readonly number[], title = ''): string {
  if (ids.length === 0) return '/selection';
  return `/selection?p=${ids.join('-')}${title ? `&${new URLSearchParams({ title })}` : ''}`;
}

/** Longest address Windows hands over to an application. */
const APP_LINK_MAX = 2000;

/**
 * Link that opens extensions of the official catalog in the desktop app: one page, or several at
 * once (version 0.5.0 and later; an earlier one opens the first). Undefined when the app cannot
 * take them: another catalog, or a link too long.
 */
export function appLink(packages: Array<Pick<PackageItem, 'catalog' | 'name'>>): string | undefined {
  if (packages.length === 0 || packages.some((p) => p.catalog !== 'default')) return undefined;
  const link = `agenteca://open?${packages
    .map((p) => new URLSearchParams({ package: `${p.name}@agenteca` }).toString())
    .join('&')}`;
  return link.length <= APP_LINK_MAX ? link : undefined;
}

/** One command that installs them all. */
export const installAllCommand = (packages: Array<Pick<PackageItem, 'installCommand'>>): string =>
  `ahub add ${packages.map((p) => p.installCommand.replace(/^ahub add /, '')).join(' ')}`;
