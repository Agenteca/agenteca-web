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

/** The pack of the catalog the extensions were ticked in (`pack=marketing`), when the link says so. */
export function selectionPack(params: URLSearchParams): string | undefined {
  const slug = params.get('pack') ?? '';
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug) ? slug : undefined;
}

export function selectionHref(ids: readonly number[], title = '', pack = ''): string {
  const more = new URLSearchParams({ ...(title ? { title } : {}), ...(pack ? { pack } : {}) });
  if (ids.length === 0) return pack ? `/collections/${pack}` : '/selection';
  return `/selection?p=${ids.join('-')}${more.size > 0 ? `&${more}` : ''}`;
}

/** Longest address Windows hands over to an application. */
const APP_LINK_MAX = 2000;

/**
 * Link that opens extensions of the official catalog in the desktop app: one page, or several at
 * once (version 0.5.0 and later; an earlier one opens the first). Undefined when the app cannot
 * take them: another catalog, or a link too long. `pack`: the pack they were ticked in, which tells
 * the app what to leave out of each; an app older than that ignores it.
 */
export function appLink(
  packages: Array<Pick<PackageItem, 'catalog' | 'name'>>,
  pack?: string,
): string | undefined {
  if (packages.length === 0 || packages.some((p) => p.catalog !== 'default')) return undefined;
  const link = `agenteca://open?${packages
    .map((p) => new URLSearchParams({ package: `${p.name}@agenteca` }).toString())
    .join('&')}${pack ? `&pack=${pack}` : ''}`;
  return link.length <= APP_LINK_MAX ? link : undefined;
}

/** One command that installs them all. */
export const installAllCommand = (packages: Array<Pick<PackageItem, 'installCommand'>>): string =>
  `ahub add ${packages.map((p) => p.installCommand.replace(/^ahub add /, '')).join(' ')}`;

/** Extensions ticked in a pack; `only` when they are not just those the pack installs by itself. */
export interface PickedPack {
  slug: string;
  title: string;
  only?: string[];
}

export const packCommand = ({ slug, only }: Pick<PickedPack, 'slug' | 'only'>): string =>
  `ahub add pack:${slug}${only ? ` --only ${only.join(',')}` : ''}`;

export const packEditorLink = ({ slug, only }: Pick<PickedPack, 'slug' | 'only'>): string =>
  `vscode://agenteca.agenteca/open?pack=${slug}${only ? `&only=${only.map(encodeURIComponent).join(',')}` : ''}`;
