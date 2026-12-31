/** The menus of the top bar close on Escape, which gives the focus back to their button, or on a click elsewhere. */
for (const menu of document.querySelectorAll<HTMLDetailsElement>('.user-menu')) {
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target as Node)) menu.open = false;
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary')!.focus();
  });
}
