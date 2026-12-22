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

const known = (): boolean => {
  try {
    return localStorage.getItem('agenteca-app') === '1';
  } catch {
    return false; // storage refused
  }
};

/** Whoever has opened the app from the site, or downloaded it, finds "Open in the app" first. */
export function setUpAppLinks(): void {
  if (known()) {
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
  for (const link of document.querySelectorAll('[data-app-download]'))
    link.addEventListener('click', remember);
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-app-open]'))
    link.addEventListener('click', () => {
      // When the app opens, the page loses the focus; if nothing happened, say why.
      const missing = (link.closest('[data-app-zone]') ?? document).querySelector<HTMLElement>(
        '[data-app-missing]',
      );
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
  const asked = /^#install(?:-([a-z]+))?$/.exec(location.hash);
  if (asked) open(asked[1]);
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
