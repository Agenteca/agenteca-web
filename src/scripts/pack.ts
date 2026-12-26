/**
 * Page of a profession: the bar says what is ticked as it changes. Without JavaScript it keeps what
 * the page was sent with, and the form works all the same.
 */
const form = document.querySelector<HTMLFormElement>('[data-pack-form]');
const label = form?.querySelector<HTMLElement>('[data-pack-count]');
const send = form?.querySelector<HTMLButtonElement>('button[type="submit"]');

function draw(): void {
  if (!form || !label || !send) return;
  const texts = (['task', 'app'] as const)
    .map((kind) => ({
      kind,
      n: form.querySelectorAll(`input[data-kind="${kind}"]:checked`).length,
    }))
    .filter(({ n }) => n > 0)
    .map(({ kind, n }) =>
      n === 1
        ? (label.dataset[`${kind}One`] ?? '')
        : (label.dataset[`${kind}Many`] ?? '').replace('2', String(n)),
    );
  label.textContent = texts.join(' · ') || (label.dataset.none ?? '');
  send.disabled = texts.length === 0;
}

form?.addEventListener('change', draw);
// The Back button gives the page back with what was ticked.
window.addEventListener('pageshow', draw);
draw();
