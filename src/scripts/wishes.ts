import { askable } from '../lib/requests';

/**
 * The page of the requests. First the catalog is searched with the sentence, as from the home page:
 * what may already do it is better than a wait. The sentence is only sent when nothing fits. Sent
 * without the cookies: it does not say who is signed in.
 */
const SEEN = 'agenteca-wishes';

interface Found {
  partial?: boolean;
  items?: Array<{ name: string; title?: string | null; description?: string | null }>;
}

const send = (path: string, body?: unknown): Promise<Response | undefined> =>
  fetch(path, {
    method: 'POST',
    credentials: 'omit',
    ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
  }).catch(() => undefined);

function setUpForm(form: HTMLFormElement): void {
  const field = form.querySelector<HTMLTextAreaElement>('textarea')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const found = form.querySelector<HTMLElement>('[data-found]')!;
  const list = found.querySelector('ul')!;
  const anyway = form.querySelector<HTMLButtonElement>('[data-anyway]')!;
  const says = form.querySelector<HTMLElement>('[data-says]')!;
  const { language = 'en' } = form.dataset;
  const say = (what: string, text = form.dataset[what] ?? '') => {
    says.textContent = text;
    says.dataset.tone = what;
  };
  const busy = (is: boolean) => {
    button.disabled = is;
    anyway.disabled = is;
  };

  const ask = async (): Promise<void> => {
    busy(true);
    const res = await send('/api/v1/wishes', { words: field.value, language });
    busy(false);
    if (!res?.ok) return say(res?.status === 400 ? 'refused' : res?.status === 429 ? 'many' : 'failed');
    found.hidden = true;
    form.reset();
    say('thanks');
  };
  /** What may already do it; nothing when the catalog does not answer: the request goes on. */
  const look = async (): Promise<Found['items']> => {
    const query = new URLSearchParams({ q: field.value, pageSize: '3' });
    if (language !== 'en') query.set('lang', language);
    const res = await fetch(`/api/v1/packages?${query}`, { credentials: 'omit' }).catch(() => undefined);
    const answer = res?.ok ? ((await res.json()) as Found) : {};
    // Only the closest ones: next to a whole sentence, they would rather puzzle than help.
    return answer.partial ? [] : answer.items;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    // Not even searched: it may lead to a person.
    if (!askable(field.value, field.maxLength)) return say('refused');
    say('');
    busy(true);
    const items = (await look()) ?? [];
    busy(false);
    if (items.length === 0) return ask();
    list.replaceChildren(
      ...items.map(({ name, title, description }) => {
        const [item, link, text] = ['li', 'a', 'span'].map((tag) => document.createElement(tag));
        link!.setAttribute('href', `/packages/${encodeURIComponent(name)}`);
        link!.textContent = title || name;
        text!.textContent = description ?? '';
        item!.append(link!, text!);
        return item!;
      }),
    );
    found.hidden = false;
    found.focus();
  });
  anyway.addEventListener('click', () => void ask());
  // Another sentence: what was found no longer answers it.
  field.addEventListener('input', () => {
    found.hidden = true;
    say('');
  });
  // Written in the page, but not sent before this program is there: a plain form would do nothing.
  button.disabled = false;
}

function setUpSupport(buttons: NodeListOf<HTMLButtonElement>): void {
  let seen: string[] = [];
  try {
    seen = JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[];
  } catch {
    // storage refused
  }
  for (const button of buttons) {
    const id = button.dataset.support!;
    const count = button.querySelector<HTMLElement>('[data-votes]')!;
    const done = () => {
      button.disabled = true;
      button.setAttribute('aria-pressed', 'true');
    };
    if (seen.includes(id)) done();
    else button.disabled = false;
    button.addEventListener('click', async () => {
      button.disabled = true;
      const res = await send(`/api/v1/wishes/${id}/votes`);
      if (!res?.ok) {
        button.disabled = false;
        return;
      }
      count.textContent = String(((await res.json()) as { votes: number }).votes);
      done();
      seen = [...seen, id].slice(-500);
      try {
        localStorage.setItem(SEEN, JSON.stringify(seen));
      } catch {
        // not remembered
      }
    });
  }
}

export function setUpWishes(): void {
  const form = document.querySelector<HTMLFormElement>('form[data-wish]');
  if (form) setUpForm(form);
  setUpSupport(document.querySelectorAll<HTMLButtonElement>('button[data-support]'));
}
