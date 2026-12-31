import {
  type Assistant,
  coachMessage,
  type CoachTexts,
  openLink,
  readSkill,
  type Situation,
} from '../lib/skill-coach.js';
import type { SkillFields, SkillHeadings } from '../lib/skill-template.js';

/** The way "With your assistant": the message follows the choices, and the skill comes back by paste. */

interface Coach {
  texts: CoachTexts;
  headings: SkillHeadings;
  assistant: () => Assistant;
  /** The skill written on the page, to improve it. */
  skill: () => { name: string; text: string } | undefined;
  /** Goes on with the skill that the assistant wrote. */
  bring: (fields: SkillFields) => void;
}

export function setUpCoach(
  root: HTMLElement,
  { texts, headings, assistant, skill, bring }: Coach,
): { draw: () => void; improve: () => void } | undefined {
  const form = root.querySelector<HTMLFormElement>('#coach-form');
  const message = root.querySelector<HTMLElement>('#coach-message');
  const back = root.querySelector<HTMLFormElement>('#bring-form');
  if (!form || !message || !back) return undefined;
  const task = form.elements.namedItem('task') as HTMLInputElement;
  const open = root.querySelector<HTMLAnchorElement>('[data-open-assistant]')!;
  const openHint = root.querySelector<HTMLElement>('[data-open-hint]')!;
  const situation = () => new FormData(form).get('situation') as Situation;

  const draw = (): void => {
    const now = situation();
    const own = now === 'better' ? skill() : undefined;
    root.querySelector<HTMLElement>('[data-task]')!.hidden = now !== 'new';
    root.querySelector<HTMLElement>('[data-own-skill]')!.hidden = !own;
    const text = coachMessage(
      { situation: now, assistant: assistant(), task: task.value, headings, ...(own ? { skill: own } : {}) },
      texts,
    );
    message.textContent = text;
    // A task done together is told in the same conversation: a link would open another one.
    const link = now === 'done' ? undefined : openLink(assistant(), text);
    open.hidden = !link;
    if (link) {
      open.href = link;
      open.textContent = (assistant() === 'claude' ? open.dataset.code : open.dataset.claude) ?? '';
    }
    openHint.hidden = true;
  };

  form.addEventListener('input', draw);
  // The Back button, or a page loaded again, gives back what was typed.
  addEventListener('pageshow', draw);
  form.addEventListener('submit', (event) => event.preventDefault());
  for (const button of form.querySelectorAll<HTMLButtonElement>('[data-idea]'))
    button.addEventListener('click', () => {
      task.value = button.textContent ?? '';
      draw();
    });
  // Nothing tells the page whether the assistant opened: the message is in the clipboard too.
  open.addEventListener('click', () => {
    navigator.clipboard?.writeText(message.textContent ?? '').then(
      () => (openHint.hidden = false),
      () => undefined,
    );
  });

  const pasted = back.elements.namedItem('pasted') as HTMLTextAreaElement;
  const unread = back.querySelector<HTMLElement>('[data-unread]')!;
  back.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = readSkill(pasted.value, headings);
    unread.hidden = Boolean(fields);
    if (fields) {
      pasted.removeAttribute('aria-invalid');
      pasted.value = '';
      bring(fields);
    } else {
      pasted.setAttribute('aria-invalid', 'true');
      pasted.focus();
    }
  });

  return {
    draw,
    improve: () => {
      form.querySelector<HTMLInputElement>('[name="situation"][value="better"]')!.checked = true;
      draw();
    },
  };
}
