/**
 * The selection being made, kept in this browser only: "add to my selection" buttons on the cards
 * and on the page of an extension, and the bar that leads to the selection.
 */
import { SELECTION_MAX, selectionHref } from '../lib/selection';

const KEY = 'agenteca-selection';

function read(): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value)
      ? value.filter((n): n is number => Number.isSafeInteger(n) && n > 0).slice(0, SELECTION_MAX)
      : [];
  } catch {
    return [];
  }
}

function write(ids: number[]): void {
  try {
    if (ids.length > 0) localStorage.setItem(KEY, JSON.stringify(ids));
    else localStorage.removeItem(KEY);
  } catch {
    // storage refused: nothing is kept
  }
}

function storageWorks(): boolean {
  try {
    localStorage.setItem(`${KEY}-test`, '1');
    localStorage.removeItem(`${KEY}-test`);
    return true;
  } catch {
    return false;
  }
}

function setUp(): void {
  if (!storageWorks()) return;
  const bar = document.querySelector<HTMLElement>('[data-selection-bar]');
  const label = bar?.querySelector<HTMLElement>('[data-selection-count]');
  const link = bar?.querySelector<HTMLAnchorElement>('[data-selection-link]');
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-select]')];
  const status = document.querySelector<HTMLElement>('[data-selection-status]');
  const onSelectionPage = document.querySelector('[data-selection-page]') !== null;

  const draw = () => {
    const ids = read();
    for (const b of buttons) {
      const on = ids.includes(Number(b.dataset.select));
      b.hidden = false;
      b.setAttribute('aria-pressed', String(on));
      const text = b.querySelector<HTMLElement>('[data-label]');
      if (text) text.textContent = (on ? b.dataset.on : b.dataset.off) ?? '';
      const sign = b.querySelector<HTMLElement>('[data-sign]');
      if (sign) sign.textContent = on ? '✓' : '+';
    }
    if (!bar || !label || !link) return;
    const shown = ids.length > 0 && !onSelectionPage;
    bar.hidden = !shown;
    document.documentElement.classList.toggle('has-selection', shown);
    label.textContent =
      ids.length === 1 ? (bar.dataset.one ?? '') : (bar.dataset.many ?? '').replace('2', String(ids.length));
    link.href = selectionHref(ids);
  };

  for (const b of buttons)
    b.addEventListener('click', () => {
      const id = Number(b.dataset.select);
      const ids = read();
      if (ids.includes(id)) write(ids.filter((n) => n !== id));
      else if (ids.length < SELECTION_MAX) write([...ids, id]);
      else {
        if (status) status.textContent = status.dataset.full ?? '';
        return;
      }
      draw();
      if (status) status.textContent = label?.textContent ?? '';
    });
  bar?.querySelector('[data-selection-clear]')?.addEventListener('click', () => {
    write([]);
    draw();
  });

  // On the page of a selection: an extension taken off it leaves this browser's selection too, and
  // "Add others" goes on from the list shown.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-unselect]'))
    a.addEventListener('click', () => write(read().filter((n) => n !== Number(a.dataset.unselect))));
  const more = document.querySelector<HTMLAnchorElement>('[data-selection-more]');
  if (more) {
    more.hidden = false;
    more.addEventListener('click', () => {
      const shown = (more.dataset.selectionMore ?? '').split('-').map(Number).filter(Boolean);
      write([...new Set([...shown, ...read()])].slice(0, SELECTION_MAX));
    });
  }

  draw();
  // Another tab, or the Back button showing the page as it was left.
  window.addEventListener('storage', (e) => e.key === KEY && draw());
  window.addEventListener('pageshow', (e) => e.persisted && draw());
}

setUp();
