import type { Tool } from '../lib/api.js';
import {
  checksOf,
  conversationOf,
  draftOf,
  githubName,
  type GuideTexts,
  homeSkillPath,
  shareLinks,
  skillPath,
  type SkillExample,
  tryMessage,
} from '../lib/skill-guide.js';

/** The page "Create a skill" while the visitor writes: everything follows the fields. */

const KEY = 'agenteca-skill';
const FIELDS = ['title', 'description', 'instructions', 'example', 'license', 'name'] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;
interface Saved {
  from: string;
  /** Absent for an example left as it is: it is then shown in the language of the visit. */
  values?: Values;
}

const read = (): Saved | undefined => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (typeof saved?.from !== 'string') return undefined;
    if (!saved.values) return { from: saved.from };
    const values = Object.fromEntries(FIELDS.map((f) => [f, String(saved.values![f] ?? '')])) as Values;
    return { from: saved.from, values };
  } catch {
    return undefined; // storage refused, or not ours
  }
};
const write = (saved: Saved): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // not remembered
  }
};

export function setUpGuide(): void {
  const root = document.querySelector<HTMLElement>('[data-guide]');
  const form = document.querySelector<HTMLFormElement>('#skill-form');
  const json = document.getElementById('guide-data')?.textContent;
  if (!root || !form || !json) return;
  const { examples, texts, release } = JSON.parse(json) as {
    examples: SkillExample[];
    texts: GuideTexts;
    release: string;
  };
  const one = <T extends Element>(selector: string) => root.querySelector<T>(selector);
  const put = (selector: string, text: string) => {
    for (const el of root.querySelectorAll(selector)) if (el.textContent !== text) el.textContent = text;
  };
  const control = (name: string) =>
    form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  const owner = control('owner') as HTMLInputElement;
  const from = control('from') as HTMLInputElement;
  const values = (): Values => Object.fromEntries(FIELDS.map((f) => [f, control(f).value])) as Values;
  const exampleOf = (id: string) => examples.find((e) => e.id === id);
  const valuesOf = (id: string): Values => {
    const e = exampleOf(id);
    return {
      title: e?.title ?? '',
      description: e?.description ?? '',
      instructions: e?.instructions ?? '',
      example: '',
      license: 'MIT',
      name: e?.name ?? '',
    };
  };
  const tool = () =>
    (root.querySelector<HTMLInputElement>('[data-try-tool]:checked')?.value ?? 'claude') as Tool;

  const draw = (): void => {
    const fields = values();
    const draft = draftOf(fields, texts.headings);
    put('#skill-text', draft.text);
    one('[data-download]')?.setAttribute(
      'href',
      `data:text/markdown;charset=utf-8,${encodeURIComponent(draft.text)}`,
    );
    (control('name') as HTMLInputElement).placeholder = draft.name;

    const talk = conversationOf(fields, exampleOf(from.value), texts);
    put('[data-ask], [data-ask-again]', talk.ask);
    put('[data-uses]', talk.uses);
    one('[data-answer]')?.replaceChildren(
      ...talk.answer.flatMap((part) => {
        const list = document.createElement('ul');
        for (const line of part.lines) {
          const item = document.createElement('li');
          item.textContent = line;
          list.append(item);
        }
        if (!part.title) return [list];
        const title = document.createElement('b');
        title.textContent = part.title;
        return [title, list];
      }),
    );
    const checks = checksOf(fields, draft);
    for (const li of root.querySelectorAll<HTMLElement>('[data-check]')) {
      const good = checks[li.dataset.check as keyof typeof checks];
      li.classList.toggle('good', good);
      li.querySelector('.mark')!.textContent = good ? '✓' : '+';
      const missing = li.dataset.check === 'title' && fields.title.trim() ? texts.latin : li.dataset.no;
      li.querySelector('[data-check-text]')!.textContent = (good ? li.dataset.yes : missing) ?? '';
    }
    // A title without any Latin letter gives no name for the folder: the field is one step away.
    if (fields.title.trim() && draft.problems.includes('title'))
      one<HTMLDetailsElement>('[data-more-options]')!.open = true;

    const path = skillPath(tool(), draft.name);
    put('#try-message', tryMessage(draft.text, path, texts.message));
    put('[data-path]', path);
    put('[data-home-path]', homeSkillPath(tool(), draft.name));

    const links = shareLinks(draft, fields, githubName(owner.value), release);
    put('[data-share-detail="file"]', links.file && !links.filled ? texts.pasted : texts.filled);
    for (const a of root.querySelectorAll<HTMLAnchorElement>('[data-share-step]')) {
      const href = links[a.dataset.shareStep as 'repository' | 'file' | 'release' | 'publish'];
      const usable = href && draft.problems.length === 0;
      if (usable) a.href = href;
      else a.removeAttribute('href');
      if (usable) a.removeAttribute('aria-disabled');
      else a.setAttribute('aria-disabled', 'true');
    }
  };

  const load = (saved: Saved): void => {
    from.value = saved.from;
    const loaded = saved.values ?? valuesOf(saved.from);
    for (const f of FIELDS) control(f).value = loaded[f];
    for (const a of root.querySelectorAll<HTMLElement>('[data-example]')) {
      if (a.dataset.example === (exampleOf(saved.from)?.id ?? 'blank'))
        a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    draw();
  };
  const now = (): Saved => {
    const current = values();
    const example = valuesOf(from.value);
    const untouched = FIELDS.every((f) => current[f] === example[f]);
    return untouched ? { from: from.value } : { from: from.value, values: current };
  };

  // An example replaces the fields; what the visitor had written is one click away.
  const undo = one<HTMLElement>('[data-undo]');
  let before: Saved | undefined;
  for (const a of root.querySelectorAll<HTMLAnchorElement>('[data-example]'))
    a.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const current = now();
      if (current.values) before = current;
      if (undo) undo.hidden = !current.values;
      const id = a.dataset.example ?? 'blank';
      load({ from: id });
      write(now());
      if (id === 'blank') control('title').focus();
    });
  one('[data-undo-button]')?.addEventListener('click', () => {
    if (!before) return;
    load(before);
    write(now());
    undo!.hidden = true;
    control('title').focus();
  });

  form.addEventListener('input', () => {
    if (undo) undo.hidden = true;
    draw();
    write(now());
  });
  // Enter in a field: the file is already written, go on to the next stage.
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    document.getElementById('try')?.scrollIntoView();
  });
  owner.addEventListener('input', draw);
  for (const radio of root.querySelectorAll('[data-try-tool]')) radio.addEventListener('change', draw);
  const more = one<HTMLButtonElement>('[data-more-tools]');
  const folded = [...root.querySelectorAll<HTMLElement>('[data-folded]')];
  if (more) {
    for (const label of folded) label.hidden = true;
    more.hidden = false;
    more.addEventListener('click', () => {
      for (const label of folded) label.hidden = false;
      more.hidden = true;
      folded[0]?.querySelector('input')?.focus();
    });
  }

  // GitHub may lose the text of the address when it asks to sign in: it is in the clipboard too.
  for (const a of root.querySelectorAll<HTMLAnchorElement>('[data-share-step]'))
    a.addEventListener('click', () => {
      if (!a.href) {
        owner.focus();
        return;
      }
      a.closest('li')?.classList.add('done');
      if (a.dataset.shareStep !== 'file' || !navigator.clipboard) return;
      navigator.clipboard.writeText(document.getElementById('skill-text')?.textContent ?? '').then(
        () => one<HTMLElement>('[data-paste-hint]')?.removeAttribute('hidden'),
        () => undefined,
      );
    });

  // The stage on screen.
  if ('IntersectionObserver' in window) {
    const stages = [...document.querySelectorAll<HTMLElement>('[data-stage]')];
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!seen) return;
        for (const s of stages) {
          if (s.dataset.stage === seen.target.id) s.setAttribute('aria-current', 'step');
          else s.removeAttribute('aria-current');
        }
      },
      { rootMargin: '-20% 0px -45% 0px' },
    );
    for (const id of ['write', 'try', 'share']) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
  }

  // A draft of an earlier visit, unless the address asks for an example or the server just answered.
  const saved = read();
  const fresh = !new URLSearchParams(location.search).has('example') && !root.querySelector('[role="alert"]');
  if (saved && fresh) load(saved);
  else draw();
}
