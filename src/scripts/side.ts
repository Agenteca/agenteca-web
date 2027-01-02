/** Shows the page as the side chosen in the bar wants it: see `side-choice.ts`. */
import { chooseSide, isTech } from './side-choice';

const views = document.querySelector<HTMLElement>('[data-views]');
// Whoever lands on the page of a side, from a search or a link, is on that side.
if (views?.dataset.views === 'tech') chooseSide('tech');
for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-side]'))
  link.addEventListener('click', () => chooseSide(link.dataset.side ?? 'public'));

if (isTech()) {
  // The other pages are the same on both sides: the bar says which one the visitor comes from.
  if (views?.dataset.views === '')
    for (const link of views.querySelectorAll<HTMLAnchorElement>('a[data-side]'))
      if (link.dataset.side === 'tech') link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
  for (const only of document.querySelectorAll<HTMLElement>('[data-tech-only]')) only.hidden = false;
  for (const details of document.querySelectorAll<HTMLDetailsElement>('details[data-tech-open]'))
    details.open = true;
  // A pack: the command before the windows.
  const terminal = document.querySelector<HTMLElement>('[data-terminal]');
  const title = terminal?.querySelector('h3');
  if (terminal && title) {
    title.textContent = terminal.dataset.terminal ?? title.textContent;
    terminal.parentElement?.prepend(terminal);
  }
}
