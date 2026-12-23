import {
  type Assistant,
  type CoachTexts,
  giveMessage,
  isAssistant,
  toolOf,
  type TryTexts,
} from '../lib/skill-coach.js';
import {
  addStep,
  checksOf,
  conversationOf,
  draftOf,
  githubPlace,
  type GuideTexts,
  homeSkillPath,
  nextNumber,
  shareLinks,
  skillPath,
  type SkillExample,
} from '../lib/skill-guide.js';
import { setUpCoach } from './coach.js';

/** The page "Create a skill" while the visitor writes: everything follows the fields. */

const KEY = 'agenteca-skill';
/** The assistant chosen here; the one of the window "Install" stands in for it at first. */
const ASSISTANT_KEYS = ['agenteca-assistant', 'agenteca-tool'];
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
  const { examples, texts, coach, give } = JSON.parse(json) as {
    examples: SkillExample[];
    texts: GuideTexts;
    coach: CoachTexts;
    give: TryTexts;
  };
  const one = <T extends Element>(selector: string) => root.querySelector<T>(selector);
  const put = (selector: string, text: string) => {
    for (const el of root.querySelectorAll(selector)) if (el.textContent !== text) el.textContent = text;
  };
  const control = (name: string) =>
    form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  const owner = control('owner') as HTMLInputElement;
  const shareButtons = [...root.querySelectorAll<HTMLAnchorElement>('[data-share-step]')];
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
  const assistant = (): Assistant => {
    const value = one<HTMLSelectElement>('[data-assistant]')?.value;
    return isAssistant(value) ? value : 'claude-app';
  };

  const draw = (): void => {
    const fields = values();
    const draft = draftOf(fields, texts.headings);
    put('#skill-text', draft.text);
    for (const a of root.querySelectorAll('[data-download]'))
      a.setAttribute('href', `data:text/markdown;charset=utf-8,${encodeURIComponent(draft.text)}`);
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
      li.querySelector('.mark')!.textContent = good ? '✓' : '–';
      const missing = li.dataset.check === 'title' && fields.title.trim() ? texts.latin : li.dataset.no;
      li.querySelector('[data-check-text]')!.textContent = (good ? li.dataset.yes : missing) ?? '';
    }
    // A title without any Latin letter gives no name for the folder: the field is one click away.
    const nameless = Boolean(fields.title.trim()) && draft.problems.includes('title');
    (control('name') as HTMLInputElement).required = nameless;
    if (nameless) one<HTMLDetailsElement>('[data-more-options]')!.open = true;

    const who = assistant();
    const tool = toolOf(who);
    put('#try-message', giveMessage(who, draft.name, draft.text, give));
    if (tool) {
      put('[data-file-path]', skillPath(tool, draft.name));
      put('[data-home-path]', homeSkillPath(tool, draft.name));
    }
    for (const el of root.querySelectorAll<HTMLElement>('[data-give]'))
      el.hidden = (el.dataset.give === 'claude-app') !== (who === 'claude-app');
    for (const el of root.querySelectorAll<HTMLElement>('[data-about]')) el.hidden = el.dataset.about !== who;
    const byHand = one<HTMLElement>('[data-by-hand]');
    if (byHand) byHand.hidden = !tool;

    const links = shareLinks(draft, fields, githubPlace(owner.value));
    put('[data-share-detail]', links.file && !links.filled ? texts.pasted : texts.filled);
    for (const a of shareButtons) {
      const href = links[a.dataset.shareStep as 'repository' | 'file' | 'publish'];
      a.href = href ?? '#owner';
      if (href && a.dataset.shareStep !== 'publish') a.target = '_blank';
      else a.removeAttribute('target');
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

  const changed = (): void => {
    if (undo) undo.hidden = true;
    draw();
    write(now());
  };
  form.addEventListener('input', changed);

  // Help to begin a sentence, to add a step, and to number them.
  const when = control('description') as HTMLTextAreaElement;
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-start-with]'))
    button.addEventListener('click', () => {
      const start = button.dataset.startWith ?? '';
      // The text of an example is replaced; that of the visitor stays, and gets one more case.
      const own = exampleOf(from.value)?.description === when.value ? '' : when.value.trimEnd();
      when.value = `${own}${own && ' '}${start} `;
      when.focus();
      when.setSelectionRange(when.value.length, when.value.length);
      changed();
    });
  const steps = control('instructions') as HTMLTextAreaElement;
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-add-step]'))
    button.addEventListener('click', () => {
      const step = button.dataset.addStep ?? '';
      if (!steps.value.includes(step)) steps.value = addStep(steps.value, step);
      steps.scrollTop = steps.scrollHeight;
      changed();
    });
  steps.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    const at = steps.selectionStart;
    const next = at === steps.selectionEnd ? nextNumber(steps.value.slice(0, at)) : undefined;
    if (!next || steps.value.slice(at).split('\n')[0]!.trim()) return;
    event.preventDefault();
    steps.setRangeText(next, at, at, 'end');
    changed();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    go('try');
  });

  // The assistant is the same in both ways, and at the next visit.
  const pickers = [...root.querySelectorAll<HTMLSelectElement>('[data-assistant]')];
  const pick = (chosen: string): void => {
    for (const picker of pickers) picker.value = chosen;
  };
  for (const picker of pickers)
    picker.addEventListener('change', () => {
      pick(picker.value);
      try {
        localStorage.setItem(ASSISTANT_KEYS[0]!, picker.value);
      } catch {
        // not remembered
      }
      draw();
      talk?.draw();
    });
  try {
    const known = ASSISTANT_KEYS.map((key) => localStorage.getItem(key)).find(isAssistant);
    if (known) pick(known);
  } catch {
    // the first one stays
  }

  // Sharing: one step open at a time, and the next one opens when the page of a step was opened.
  const shareSteps = [...root.querySelectorAll<HTMLDetailsElement>('[data-share]')];
  const openShare = (step: HTMLDetailsElement): void => {
    for (const other of shareSteps) other.open = other === step;
  };
  const doneWith = (step: HTMLDetailsElement): void => {
    step.querySelector('.number')!.textContent = '✓';
    const next = shareSteps[shareSteps.indexOf(step) + 1];
    if (!next) return;
    openShare(next);
    next.querySelector('summary')!.focus({ preventScroll: true });
  };
  const ownerError = one<HTMLElement>('[data-owner-error]')!;
  const missOwner = (missing: boolean): void => {
    ownerError.hidden = !missing;
    if (missing) owner.setAttribute('aria-invalid', 'true');
    else owner.removeAttribute('aria-invalid');
  };
  for (const button of root.querySelectorAll<HTMLElement>('[data-share-next]'))
    button.addEventListener('click', () => doneWith(button.closest('details')!));
  for (const a of shareButtons)
    a.addEventListener('click', (event) => {
      // Reached by the address, without a complete skill: the form names the field that is missing.
      if (draftOf(values(), texts.headings).problems.length > 0) {
        event.preventDefault();
        go('write');
        form.reportValidity();
        return;
      }
      if (a.dataset.shareStep !== 'repository' && !githubPlace(owner.value)) {
        event.preventDefault();
        openShare(owner.closest('details')!);
        missOwner(true);
        owner.focus();
        return;
      }
      if (a.dataset.shareStep === 'publish') return;
      // GitHub may lose the text of the address when it asks to sign in: it is in the clipboard too.
      if (a.dataset.shareStep === 'file')
        navigator.clipboard?.writeText(document.getElementById('skill-text')?.textContent ?? '').then(
          () => one<HTMLElement>('[data-paste-hint]')?.removeAttribute('hidden'),
          () => undefined,
        );
      doneWith(a.closest('details')!);
    });
  owner.addEventListener('input', () => {
    missOwner(false);
    draw();
  });
  // The field belongs to the form of the first step: the Enter key would send it, and go back there.
  owner.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    shareButtons.find((a) => a.dataset.shareStep === 'file')!.click();
  });

  // Two ways of three steps, one step on screen; the address tells which, so that "Back" works.
  const params = new URLSearchParams(location.search);
  const ways = [...root.querySelectorAll<HTMLElement>('[data-path-of]')];
  let first = ways.find((way) => !way.hidden)?.dataset.pathOf;
  const stepsOf = (way: HTMLElement) => [...way.querySelectorAll<HTMLElement>('.guide-step')];
  /** The address of a way, with the task that a search of the catalog brought here. */
  const address = (way = 'assistant'): string => {
    const task = new URLSearchParams(location.search).get('task');
    return `?${new URLSearchParams({ with: way, ...(task ? { task } : {}) })}`;
  };
  const place = (): void => {
    const asked = ways.flatMap(stepsOf).find((step) => `#${step.id}` === location.hash);
    const chosen = new URLSearchParams(location.search).get('with') ?? first;
    const way =
      asked?.closest<HTMLElement>('[data-path-of]') ??
      ways.find((w) => w.dataset.pathOf === chosen) ??
      ways[0]!;
    const step = asked ?? stepsOf(way)[0]!;
    for (const w of ways) w.hidden = w !== way;
    for (const other of stepsOf(way)) other.classList.toggle('on', other === step);
    let past = true;
    for (const a of way.querySelectorAll<HTMLElement>('.guide-steps a')) {
      const current = a.dataset.go === step.id;
      if (current) past = false;
      a.classList.toggle('past', past);
      if (current) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    }
    for (const a of document.querySelectorAll('[data-way]')) {
      if (a.getAttribute('data-way') === way.dataset.pathOf) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  const go = (id: string): void => {
    const step = document.getElementById(id);
    const way = step?.closest<HTMLElement>('[data-path-of]');
    if (!step || !way) return;
    // An unfinished skill has nothing to show: the browser names the field that is missing.
    if (
      id !== 'write' &&
      form.closest('.guide-step.on') &&
      !way.hidden &&
      way.contains(form) &&
      !form.reportValidity()
    )
      return;
    history.pushState(null, '', `${address(way.dataset.pathOf)}#${id}`);
    place();
    way.querySelector('.guide-steps')?.scrollIntoView({ block: 'start' });
    step.querySelector('h2')?.focus({ preventScroll: true });
  };
  addEventListener('popstate', place);
  document.addEventListener('click', (event) => {
    const a = (event.target as Element).closest<HTMLAnchorElement>('[data-go], [data-way]');
    if (!a || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (a.dataset.go) {
      go(a.dataset.go);
      return;
    }
    history.pushState(null, '', address(a.dataset.way));
    place();
  });

  const talk = setUpCoach(root, {
    texts: coach,
    headings: texts.headings,
    assistant,
    // The skill of the page, unless it is still an example.
    skill: () => {
      const { values: own } = now();
      if (!own) return undefined;
      const draft = draftOf(own, texts.headings);
      return draft.problems.length === 0 ? { name: draft.name, text: draft.text } : undefined;
    },
    bring: (fields) => {
      const current = now();
      if (current.values) before = current;
      if (undo) undo.hidden = !current.values;
      load({ from: 'blank', values: { ...fields, name: fields.name ?? '' } });
      write(now());
      const brought = one<HTMLElement>('[data-brought]');
      if (brought) brought.hidden = false;
      go('write');
    },
  });
  one<HTMLAnchorElement>('[data-improve]')?.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !talk) return;
    event.preventDefault();
    talk.improve();
    go('ask');
  });

  // A draft of an earlier visit, unless the address asks for an example or the server just answered.
  const saved = read();
  const answered = root.dataset.posted !== undefined;
  if (saved && !params.has('example') && !answered) {
    load(saved);
    // Back to a skill already begun on the page.
    if (saved.values) first = 'page';
  } else draw();
  place();
  talk?.draw();
}
