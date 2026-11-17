// Shared helpers of the "Vitrine" mockups: theme switch, icons, copy buttons.
const V = {
  grad: (h) => `linear-gradient(135deg, hsl(${h} 80% 62%), hsl(${(h + 40) % 360} 85% 58%))`,
  initials: (n) => n.replace('*', '').split('-').filter((w) => w !== 'agenteca').slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'A',
  esc: (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  TOOLS: { claude: 'Claude Code', codex: 'Codex', copilot: 'GitHub Copilot', cursor: 'Cursor' },
  shield: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/></svg>',
  copyIcon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  tools: (list) => `<div class="tools">${list.map((t) => `<span class="tool"><span class="dot" style="background:var(--${t})"></span>${V.TOOLS[t]}</span>`).join('')}</div>`,
};
(function theme() {
  let saved = null;
  try { saved = localStorage.getItem('mock-theme'); } catch {}
  document.documentElement.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.addEventListener('click', (e) => {
    if (e.target.closest('#theme')) {
      const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem('mock-theme', t); } catch {}
    }
    const c = e.target.closest('.copy');
    if (c) {
      const label = c.querySelector('span');
      const before = label ? label.textContent : '';
      c.classList.add('done');
      if (label) label.textContent = 'Copié';
      setTimeout(() => { c.classList.remove('done'); if (label) label.textContent = before; }, 1200);
    }
  });
})();
