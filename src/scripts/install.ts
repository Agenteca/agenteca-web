import { firstWays, platformOf } from '../lib/platform';
import { isTech } from './side-choice';

/**
 * Progressive enhancement shared by the pages that install something: "Open in the app" and the
 * copy buttons. Without JavaScript the links work and the commands stay selectable.
 */
const APP_KEY = 'agenteca-app';

/** What is known of the app on this computer: nothing, it was downloaded, or it was seen opening. */
type AppSeen = '' | '1' | 'opened';

const appSeen = (): AppSeen => {
  try {
    const value = localStorage.getItem(APP_KEY);
    return value === '1' || value === 'opened' ? value : '';
  } catch {
    return ''; // storage refused
  }
};

const remember = (seen: AppSeen): void => {
  try {
    if (appSeen() !== 'opened') localStorage.setItem(APP_KEY, seen);
  } catch {
    // not remembered
  }
};

/** Without a window that takes the focus in this time, nothing opened. */
const NOTHING_MS = 1500;
/** Time the app has to appear once the question of the browser is answered. */
const START_MS = 4000;
/** Away longer than that, the visitor was in the app. */
const AWAY_MS = 20_000;

let stopWatching: (() => void) | undefined;

/**
 * Says whether the app opened after a click. The page only sees that it loses the focus, and the
 * question of the browser ("Open Agenteca?") takes it as well, even without the app on Linux
 * ("Open xdg-open?"). So the first loss proves nothing until the app was seen opening once: it takes
 * a second one, that of the app after the question, or a long absence.
 */
function watchApp(tell: (opened: boolean) => void): void {
  stopWatching?.();
  const sure = appSeen() === 'opened';
  let lost = 0;
  let since = 0;
  const stop = () => {
    window.clearTimeout(timer);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
    stopWatching = undefined;
  };
  const opened = () => {
    stop();
    remember('opened');
    tell(true);
  };
  const nothing = () => {
    stop();
    tell(false);
  };
  let timer = window.setTimeout(nothing, NOTHING_MS);
  const onBlur = () => {
    window.clearTimeout(timer);
    lost += 1;
    since = Date.now();
    if (sure || lost > 1) opened();
  };
  const onFocus = () => {
    window.clearTimeout(timer);
    if (Date.now() - since > AWAY_MS) return opened();
    timer = window.setTimeout(nothing, START_MS);
  };
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  stopWatching = stop;
}

/** Whoever has opened the app from the site, or downloaded it, finds "Open in the app" first. */
export function setUpAppLinks(): void {
  if (appSeen()) {
    document.documentElement.classList.add('has-app');
    const actions = document.querySelector<HTMLElement>('[data-app-actions]');
    const open = actions?.querySelector<HTMLAnchorElement>('[data-app-open]');
    if (actions && open) {
      actions.prepend(open);
      open.classList.remove('secondary');
      actions.querySelector('[data-app-download]')?.classList.add('secondary');
      document.querySelector('[data-app-then]')?.remove();
    }
  }
  // The .deb package declares its links to the system; the AppImage does so once the user agrees.
  if (/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent))
    for (const more of document.querySelectorAll<HTMLElement>('[data-app-linux]')) more.hidden = false;
  for (const link of document.querySelectorAll('[data-app-download]'))
    link.addEventListener('click', () => remember('1'));
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-app-open]'))
    link.addEventListener('click', () => {
      const missing = (link.closest('[data-app-zone]') ?? document).querySelector<HTMLElement>(
        '[data-app-missing]',
      );
      if (missing) missing.hidden = true;
      watchApp((opened) => {
        if (missing) missing.hidden = opened;
      });
    });
}

/** The window "Install": opened by its buttons or by `#install` in the address, on the way used last. */
export function setUpInstallDialog(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-install-dialog]');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const panels = [...dialog.querySelectorAll<HTMLElement>('[data-panel]')];
  const links = [...dialog.querySelectorAll<HTMLAnchorElement>('[data-way]')];
  const select = dialog.querySelector<HTMLSelectElement>('[data-way-select]');
  const more = dialog.querySelector<HTMLButtonElement>('[data-more-ways]');
  const folded = [...dialog.querySelectorAll<HTMLElement>('[data-folded]')];
  const unfold = () => {
    for (const item of folded) item.hidden = false;
    if (more) more.hidden = true;
  };
  const show = (id: string): void => {
    if (!panels.some((p) => p.dataset.panel === id)) return;
    for (const p of panels) p.hidden = p.dataset.panel !== id;
    for (const a of links) {
      if (a.dataset.way !== id) a.removeAttribute('aria-current');
      else {
        a.setAttribute('aria-current', 'true');
        if (a.closest<HTMLElement>('[data-folded]')?.hidden) unfold();
      }
    }
    if (select) select.value = id;
    dialog.querySelector('.install-steps')?.scrollTo?.({ top: 0 });
  };
  const choose = (id: string): void => {
    show(id);
    try {
      localStorage.setItem('agenteca-tool', id);
    } catch {
      // not remembered
    }
  };
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('agenteca-tool');
  } catch {
    // storage refused: the first way is shown
  }
  for (const item of folded) item.hidden = true;
  if (more) {
    more.hidden = false;
    more.addEventListener('click', () => {
      unfold();
      folded[0]?.querySelector('a')?.focus();
    });
  }
  show(panels[0]?.dataset.panel ?? '');
  const first = firstWays(platformOf(navigator.userAgent));
  show(first.find((id) => panels.some((p) => p.dataset.panel === id)) ?? '');
  // At ease with a terminal: the command first, and the ways that need none at the end.
  if (isTech()) {
    const others = dialog.querySelector('[data-other-ways]');
    for (const id of ['mcp', 'terminal']) {
      const item = others?.querySelector(`[data-way="${id}"]`)?.closest('li');
      if (item) others?.prepend(item);
    }
    dialog
      .querySelector('.install-nav')
      ?.prepend(...dialog.querySelectorAll('[data-other-title], [data-other-ways]'));
    show('terminal');
  }
  if (saved) show(saved);
  for (const a of links)
    a.addEventListener('click', (event) => {
      event.preventDefault();
      choose(a.dataset.way ?? '');
    });
  for (const a of dialog.querySelectorAll<HTMLAnchorElement>('[data-way-link]'))
    a.addEventListener('click', (event) => {
      event.preventDefault();
      choose(a.dataset.wayLink ?? '');
    });
  select?.addEventListener('change', () => choose(select.value));
  for (const el of dialog.querySelectorAll<HTMLElement>('[data-install-close], [data-way-label]'))
    el.hidden = false;

  const open = (id?: string) => {
    if (id) show(id);
    if (!dialog.open) dialog.showModal();
  };
  dialog.querySelector('[data-install-close]')?.addEventListener('click', () => dialog.close());
  // A click beside the window closes it.
  dialog.addEventListener('mousedown', (event) => {
    if (event.target === dialog) dialog.close();
  });
  for (const button of document.querySelectorAll<HTMLAnchorElement>('[data-install-open]'))
    button.addEventListener('click', (event) => {
      event.preventDefault();
      open(button.dataset.installOpen || undefined);
    });
  const asked = /^#install(?:-([a-z]+(?:-app)?))?$/.exec(location.hash);
  if (asked) open(asked[1]);
}

/** `<button data-share="address">`: the share menu of the phone or the system; where there is none, copies. */
export function setUpShare(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-share]')) {
    const url = button.dataset.share ?? '';
    const canShare = typeof navigator.share === 'function';
    if (!canShare && !(navigator.clipboard && button.dataset.copied)) continue;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        if (canShare) return await navigator.share({ title: button.dataset.shareTitle ?? '', url });
        await navigator.clipboard.writeText(url);
        const label = button.textContent;
        button.textContent = button.dataset.copied ?? label;
        setTimeout(() => (button.textContent = label), 1500);
      } catch {
        // closed without sending
      }
    });
  }
}

/** The ways to send a page (`ShareLinks`, `ShareMenu`): without this script, their links still work. */
export function setUpShareLinks(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-share-with="copy"]')) {
    if (!navigator.clipboard) continue;
    button.closest('li')!.hidden = false;
    const label = button.querySelector('span')!;
    const text = label.textContent;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.url ?? '');
        label.textContent = button.dataset.copied ?? text;
        setTimeout(() => (label.textContent = text), 1500);
      } catch {
        // refused by the browser: the address bar still has the link
      }
    });
  }
  // The menu of a phone knows the apps of the person; the one of a computer knows little.
  const phone = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
  for (const menu of document.querySelectorAll<HTMLElement>('[data-share-menu]')) {
    const details = menu.querySelector('details')!;
    if (phone) {
      const button = menu.querySelector<HTMLButtonElement>('button[data-share-with="phone"]')!;
      button.hidden = false;
      details.hidden = true;
      button.addEventListener('click', () => {
        // Closed without sending: nothing to say.
        navigator.share({ title: button.dataset.text ?? '', url: button.dataset.url ?? '' }).catch(() => {});
      });
      continue;
    }
    document.addEventListener('click', (event) => {
      if (!menu.contains(event.target as Node)) details.open = false;
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !details.open) return;
      details.open = false;
      menu.querySelector('summary')!.focus();
    });
  }
}

/** `<button data-copy="id">` copies the text of the element, or the value of the field, with that id. */
export function setUpCopyButtons(): void {
  const status = document.querySelector<HTMLElement>('[data-copy-status]');
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-copy]')) {
    if (!navigator.clipboard) continue;
    const source = document.getElementById(button.dataset.copy ?? '');
    if (!source) continue;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(
          source instanceof HTMLInputElement ? source.value : (source.textContent ?? ''),
        );
        const copied = button.dataset.copied ?? status?.dataset.copied ?? '';
        if (status) status.textContent = copied;
        const label = button.textContent;
        button.textContent = copied || label;
        setTimeout(() => (button.textContent = label), 1500);
      } catch {
        if (status) status.textContent = status.dataset.failed ?? '';
      }
    });
  }
}
