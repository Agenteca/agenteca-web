/**
 * The steps to add a skill by hand, in a window: it opens when a file is downloaded, which is when they are
 * needed. Without this script, they are a part of the page.
 */
export function setUpSkillFiles(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-files-dialog]');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const open = () => {
    if (!dialog.open) dialog.showModal();
  };
  const close = dialog.querySelector<HTMLButtonElement>('[data-files-close]')!;
  close.hidden = false;
  close.addEventListener('click', () => dialog.close());
  // A click beside the window closes it.
  dialog.addEventListener('mousedown', (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.querySelector('[data-files-how]')?.addEventListener('click', (event) => {
    event.preventDefault();
    open();
  });
  // The browser still downloads the file. A click that opens another tab is not ours.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-file]'))
    a.addEventListener('click', (event) => {
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey) open();
    });
}
