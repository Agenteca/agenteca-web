/**
 * Progressive enhancement shared by the pages that install something: "Open in the app" and the
 * copy buttons. Without JavaScript the links work and the commands stay selectable.
 */
const remember = () => {
  try {
    localStorage.setItem('agenteca-app', '1');
  } catch {
    // not remembered
  }
};

/** Whoever has opened the app from the site, or downloaded it, finds "Open in the app" first. */
export function setUpAppLinks(): void {
  const appActions = document.querySelector<HTMLElement>('[data-app-actions]');
  const appOpen = document.querySelector<HTMLAnchorElement>('[data-app-open]');
  const appDownload = document.querySelector<HTMLAnchorElement>('[data-app-download]');
  let hasApp = false;
  try {
    hasApp = localStorage.getItem('agenteca-app') === '1';
  } catch {
    // not remembered
  }
  if (appActions && appOpen && appDownload && hasApp) {
    appActions.prepend(appOpen);
    appOpen.classList.remove('secondary');
    appDownload.classList.add('secondary');
    document.querySelector<HTMLElement>('[data-app-then]')?.remove();
  }
  appDownload?.addEventListener('click', remember);
  appOpen?.addEventListener('click', () => {
    // When the app opens, the page loses the focus; if nothing happened, say why.
    const missing = document.querySelector<HTMLElement>('[data-app-missing]');
    let left = false;
    const onBlur = () => (left = true);
    window.addEventListener('blur', onBlur, { once: true });
    setTimeout(() => {
      window.removeEventListener('blur', onBlur);
      if (left || document.hidden) remember();
      else if (missing) missing.hidden = false;
    }, 1500);
  });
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
