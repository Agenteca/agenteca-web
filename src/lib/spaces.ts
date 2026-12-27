import type { AstroGlobal } from 'astro';
import {
  ApiError,
  type HostKind,
  type Space,
  type SpaceAudience,
  type SpaceAudienceChoice,
  spacesApi,
} from './api';
import { refusalSentence } from './format';
import type { I18n } from './i18n';
import { signInHref } from './session';

/**
 * The space of the address, for one of its people. Otherwise the answer to give: the sign-in, or the same
 * "page not found" for a space that does not exist and for one the visitor is not in.
 */
export async function openSpace(
  astro: Pick<AstroGlobal, 'locals' | 'params' | 'url' | 'redirect' | 'rewrite'>,
): Promise<{ space: Space; token: string } | Response> {
  const { token } = astro.locals;
  if (!token) return astro.redirect(signInHref(astro.url.pathname), 303);
  try {
    return { space: await spacesApi.get(token, astro.params.slug ?? ''), token };
  } catch (e) {
    if (e instanceof ApiError && e.status < 500) return astro.rewrite('/404');
    // The catalog does not answer: the list of the spaces says it.
    return astro.redirect('/spaces', 303);
  }
}

/** What was chosen in `WhoSees.astro`; nothing when the choice is not finished. */
export function audienceIn(form: FormData): SpaceAudienceChoice | undefined {
  const who = form.get('who');
  if (who === 'admins' || who === 'everyone') return { who, teams: [] };
  const teams = form
    .getAll('teams')
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  return who === 'teams' && teams.length > 0 ? { who, teams } : undefined;
}
/** What was ticked in it, finished or not: given back after a refusal. */
export function audienceTyped(form: FormData): SpaceAudienceChoice | undefined {
  return audienceIn(form) ?? (form.get('who') === 'teams' ? { who: 'teams', teams: [] } : undefined);
}
export const choiceOf = ({ who, teams }: SpaceAudience): SpaceAudienceChoice => ({
  who,
  teams: teams.map((team) => team.id),
});
export const whoSees = ({ who, teams }: SpaceAudience, { t }: I18n): string =>
  who === 'everyone'
    ? t('Everyone in the space')
    : who === 'admins'
      ? t('Only the administrators')
      : teams.map((team) => team.name).join(', ');

/** Whether a sentence is about the reading key: the only thing to do is then to replace it. */
export const isKeyProblem = (code: string | null): boolean => code !== null && code.startsWith('KEY_');

export const hostName = (kind: HostKind): string => (kind === 'gitlab' ? 'GitLab' : 'Bitbucket');

/** Why repositories could not be read, and what to do. */
export function problemSentence(code: string, { t }: I18n): string {
  switch (code) {
    case 'ADDRESS_INVALID':
      return t(
        'This address is not one of a repository or a group. Copy it from your browser, with that page open.',
      );
    case 'ADDRESS_NOT_PUBLIC':
      return t('This git server can only be reached from inside your company: Agenteca cannot read it.');
    case 'HOST_UNREACHABLE':
      return t('This git server does not answer. Check the address, or try again later.');
    case 'KEY_REFUSED':
      return t('The git server refuses this key: it has expired, was withdrawn or was not copied in full.');
    case 'KEY_CAN_WRITE':
      return t(
        'This key could change your repositories, so Agenteca does not use it. Create one that can only read.',
      );
    case 'KEY_MISSING_RIGHT':
      return t(
        'This key does not allow reading the repositories. Create one with the rights listed below its field.',
      );
    case 'KEY_LOST':
      return t('The key can no longer be read here. Give it again, or a new one.');
    case 'SOURCE_NOT_FOUND':
      return t('Nothing was found at this address with this key. Check both.');
    case 'REPOSITORY_TOO_LARGE':
      return t('This repository is too large to be read.');
    case 'REPOSITORY_UNREADABLE':
      return t('This repository could not be read. It will be tried again at the next reading.');
    default:
      return t('The git server answered with an error. Try again later.');
  }
}

const PROBLEMS = [
  'ADDRESS_INVALID',
  'ADDRESS_NOT_PUBLIC',
  'HOST_UNREACHABLE',
  'HOST_ERROR',
  'KEY_REFUSED',
  'KEY_CAN_WRITE',
  'KEY_MISSING_RIGHT',
  'KEY_LOST',
  'SOURCE_NOT_FOUND',
];

/** What to tell someone whose request about a space was refused. */
export function spaceRefusal(error: unknown, i18n: I18n): string {
  const { t } = i18n;
  const code = error instanceof ApiError ? error.code : undefined;
  if (code && PROBLEMS.includes(code)) return problemSentence(code, i18n);
  switch (code) {
    case 'SOURCE_EXISTS':
      return t('This address is already linked to the space.');
    case 'TOO_MANY_SOURCES':
      return t('A space cannot have more linked addresses. Link a whole group rather than each repository.');
    case 'TOO_MANY_SPACES':
      return t('You have already created as many spaces as an account can.');
    case 'TOO_MANY_INVITATIONS':
      return t('Too many invitations are waiting. Withdraw some first.');
    case 'SPACE_FULL':
      return t('This space cannot have more people.');
    case 'LAST_SPACE_ADMIN':
      return t('This is the only administrator of the space: name another one first.');
    case 'INVITATION_INVALID':
      return t('This invitation has expired, was already used or was withdrawn. Ask for a new one.');
    case 'INVITATION_FOR_ANOTHER':
      return t(
        'This invitation is for another GitHub account than yours. Sign in with the right one, or ask for a new invitation.',
      );
    case 'LOGIN_REQUIRED':
      return t('To invite an administrator, write the GitHub account of this person.');
    case 'TEAM_EXISTS':
      return t('The space already has a team with this name.');
    case 'TEAM_NOT_FOUND':
      return t('One of these teams no longer exists: someone else may have just deleted it.');
    case 'TOO_MANY_TEAMS':
      return t('This space cannot have more teams.');
    case 'VALIDATION':
      return t('Something is missing or was not copied well. Check what you typed.');
    case 'NOT_FOUND':
      return t('It is no longer there: someone else may have just removed it.');
    case 'SESSION_REQUIRED':
      return t('Sign in again, then start over.');
    default:
      return refusalSentence(error, i18n);
  }
}

/** The invitation in what was pasted: the whole link, or only its last part. */
export function invitationIn(text: string): string | undefined {
  const token = text.trim().split('#').pop() ?? '';
  return /^[A-Za-z0-9_-]{20,200}$/.test(token) ? token : undefined;
}
