/** The buttons and links that are counted, by what they are for. The server refuses any other name. */
export const CLICKS = [
  'account',
  'assistant-directory',
  'copy',
  'download-linux',
  'download-windows',
  'github',
  'install',
  'open-app',
  'open-vscode',
  'other-site',
  'search',
  'select',
  'share',
  'store-jetbrains',
  'store-vscode',
] as const;
export type Click = (typeof CLICKS)[number];

/** What a button or a link says of itself: its address and its `data-…` attributes. */
export interface Used {
  href?: string;
  pressed?: string | null;
  data?: Record<string, string | undefined>;
}

/**
 * The name under which a click is counted; nothing for a link to another page of the site, which is
 * counted when it is seen. Never an address, a word or the name of an extension.
 */
export function clickName({ href, pressed, data = {} }: Used, page: string): Click | undefined {
  if (data.installOpen !== undefined) return 'install';
  if (data.select !== undefined) return pressed === 'true' ? undefined : 'select';
  if (data.copy !== undefined) return 'copy';
  if (data.share !== undefined || data.shareWith !== undefined) return 'share';
  if (!href) return undefined;
  let to: URL;
  try {
    to = new URL(href, page);
  } catch {
    return undefined;
  }
  if (to.protocol === 'agenteca:') return 'open-app';
  if (to.protocol === 'vscode:') return 'open-vscode';
  if (!/^https?:$/.test(to.protocol)) return undefined;
  if (to.origin === new URL(page).origin) return to.pathname.startsWith('/auth/') ? 'account' : undefined;
  if (to.pathname.endsWith('.exe')) return 'download-windows';
  if (/\.(AppImage|deb|snap)$/.test(to.pathname)) return 'download-linux';
  const host = to.host.replace(/^www\./, '');
  // The app for Windows, from the Microsoft Store.
  if (host === 'apps.microsoft.com') return 'download-windows';
  if (host === 'marketplace.visualstudio.com' || host === 'open-vsx.org') return 'store-vscode';
  if (host === 'plugins.jetbrains.com') return 'store-jetbrains';
  if (['glama.ai', 'claude.ai', 'claude.com', 'chatgpt.com'].includes(host)) return 'assistant-directory';
  if (host === 'github.com' && /^\/agenteca(\/|$)/i.test(to.pathname)) return 'github';
  return 'other-site';
}

/** The two letters of the language of the browser, without its region. */
export const languageCode = (tag: string | undefined): string | undefined =>
  /^[a-z]{2}(?=$|-)/i.exec(tag ?? '')?.[0].toLowerCase();

/**
 * Someone has just searched this: not a page read again, nor the same words sorted or filtered otherwise.
 * `kind`: how the page was reached (`PerformanceNavigationTiming.type`).
 */
export function newSearch(kind: string | undefined, referrer: string, address: string): boolean {
  if (kind !== undefined && kind !== 'navigate') return false;
  const words = (url: URL): string => (url.searchParams.get('q') ?? '').trim();
  try {
    const before = new URL(referrer);
    const now = new URL(address);
    return before.origin !== now.origin || words(before) !== words(now);
  } catch {
    return true;
  }
}

/** The visitor asked sites not to follow them, or it is a program that drives the browser. */
export const notCounted = (browser: {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
  webdriver?: boolean;
}): boolean =>
  browser.doNotTrack === '1' || browser.globalPrivacyControl === true || browser.webdriver === true;
