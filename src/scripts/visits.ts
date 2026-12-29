/**
 * Tells the catalog that a page was seen or a button used: the path of the page, the name of the button,
 * the name of the site the visitor comes from, the language of the browser and whether a search found
 * nothing. Never the words of the search, nor anything else. No cookie, nothing kept in the browser.
 * The privacy page explains it.
 */
import { type Click, clickName, languageCode, newSearch, notCounted } from '../lib/visits';

const page = location.pathname;
const send = (more: { click?: Click; from?: string; missed?: true; language?: string }): void => {
  navigator.sendBeacon(
    '/api/v1/visits',
    new Blob([JSON.stringify({ page, ...more })], { type: 'application/json' }),
  );
};

if (!notCounted(navigator)) {
  const seen = (): void => {
    let from: string | undefined;
    try {
      const { host } = new URL(document.referrer);
      if (host !== location.host) from = host;
    } catch {
      // Typed address, or a site that does not say its name.
    }
    const [reached] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const missed =
      document.querySelector('[data-missed]') !== null &&
      newSearch(reached?.type, document.referrer, location.href);
    const language = languageCode(navigator.language);
    send({ ...(from ? { from } : {}), ...(missed ? { missed } : {}), ...(language ? { language } : {}) });
  };
  // A browser can prepare a page that nobody will look at.
  if ((document as Document & { prerendering?: boolean }).prerendering)
    document.addEventListener('prerenderingchange', seen, { once: true });
  else seen();

  // Before the page answers the click: a button of the selection changes its state then.
  document.addEventListener(
    'click',
    (event) => {
      const used = (event.target as Element | null)?.closest?.<HTMLElement>('a[href], button');
      if (!used) return;
      const click = clickName(
        {
          ...(used instanceof HTMLAnchorElement ? { href: used.href } : {}),
          pressed: used.getAttribute('aria-pressed'),
          data: used.dataset,
        },
        location.href,
      );
      if (click) send({ click });
    },
    true,
  );
  document.addEventListener('submit', (event) => {
    if ((event.target as Element).getAttribute('role') === 'search') send({ click: 'search' });
  });
}
