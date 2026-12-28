import type { AstroGlobal } from 'astro';
import {
  ApiError,
  CATALOG_RULES,
  type CatalogRule,
  type HostKind,
  type Space,
  type SpaceAudience,
  type SpaceAudienceChoice,
  spacesApi,
} from './api';
import { refusalSentence } from './format';
import type { I18n } from './i18n';
import { choiceHref } from './session';

/**
 * The space of the address, for one of its people. Otherwise the answer to give: the sign-in, or the same
 * "page not found" for a space that does not exist and for one the visitor is not in.
 */
export async function openSpace(
  astro: Pick<AstroGlobal, 'locals' | 'params' | 'url' | 'redirect' | 'rewrite'>,
): Promise<{ space: Space; token: string } | Response> {
  const { token } = astro.locals;
  if (!token) return astro.redirect(choiceHref(astro.url.pathname), 303);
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

export const catalogRuleIn = (value: unknown): CatalogRule | undefined =>
  CATALOG_RULES.find((rule) => rule === value);

/** A space whose rule keeps its people from installing some extensions of the public catalog. */
export interface CatalogLimit {
  space: Pick<Space, 'slug' | 'name'>;
  rule: CatalogRule;
  refused: Set<number>;
}
/**
 * Which of these extensions of the public catalog the visitor cannot install, because of their spaces.
 * `ahub` is what holds the rule; the pages only say it before the visitor tries.
 */
export async function catalogLimits(
  token: string | undefined,
  ids: number[],
  lang: string,
): Promise<CatalogLimit[]> {
  if (!token || ids.length === 0) return [];
  try {
    const { items } = await spacesApi.list(token);
    const limits = await Promise.all(
      items
        .filter((space) => space.publicCatalog !== 'everything')
        .map(async (space): Promise<CatalogLimit> => {
          const { rule, accepted } = await spacesApi.publicCatalog(token, space.slug, lang);
          const known = new Set(accepted.map((p) => p.id));
          const refused = rule === 'everything' ? [] : ids.filter((id) => !known.has(id));
          return { space, rule, refused: new Set(refused) };
        }),
    );
    return limits.filter((limit) => limit.refused.size > 0);
  } catch {
    // Without spaces on this server, or when it does not answer: nothing to say here.
    return [];
  }
}

/** Whether reading again changes nothing: someone first has to give another key, or to link them again. */
export const isLinkProblem = (code: string | null): boolean =>
  code !== null && (code.startsWith('KEY_') || code === 'PERSON_LOST' || code === 'APP_REMOVED');

const HOST_NAMES: Record<HostKind, string> = {
  github: 'GitHub',
  gitlab: 'GitLab',
  bitbucket: 'Bitbucket',
  'bitbucket-server': 'Bitbucket',
};
export const hostName = (kind: HostKind): string => HOST_NAMES[kind];

/** Why repositories could not be read, and what to do. `login`: on GitHub, by whose rights they were read. */
export function problemSentence(code: string, { t }: I18n, login?: string | null): string {
  switch (code) {
    case 'PERSON_LOST':
      return login
        ? t(
            '{0} no longer administers them on GitHub, or no longer manages this space: they are not read any more. Someone who does both has to link them again.',
            [login],
          )
        : t(
            'The person who linked them no longer administers them on GitHub, or no longer manages this space: they are not read any more. Someone who does both has to link them again.',
          );
    case 'APP_REMOVED':
      return t(
        'Agenteca was taken off this account on GitHub: what had been read there is erased. Install it again, then link the repositories again.',
      );
    case 'APP_SUSPENDED':
      return t('Agenteca is on hold on this account of GitHub: nothing is read until it is allowed again.');
    case 'NOT_SHARED':
      return t(
        'On GitHub, this repository is no longer shared with Agenteca: what had been read there is erased.',
      );
    case 'GITHUB_REFUSED':
      return t('GitHub did not confirm who you are. Start again.');
    case 'GITHUB_OFF':
      return t('GitHub repositories cannot be read here at the moment.');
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
  'GITHUB_REFUSED',
  'GITHUB_OFF',
];

/** What to tell someone whose request about a space was refused. */
export function spaceRefusal(error: unknown, i18n: I18n): string {
  const { t } = i18n;
  const code = error instanceof ApiError ? error.code : undefined;
  if (code && PROBLEMS.includes(code)) return problemSentence(code, i18n);
  switch (code) {
    case 'NOT_YOURS':
      return t(
        'You do not administer all these repositories on GitHub, or they are no longer shared with Agenteca. Nothing was linked.',
      );
    case 'GITHUB_OTHER_ACCOUNT':
      return t(
        'GitHub answered with another account than the one you use on Agenteca. Change account on GitHub, then start again.',
      );
    case 'GITHUB_SIGN_IN_REQUIRED':
      return t('GitHub has to confirm again who you are. Start again.');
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
        'This invitation is for another account than yours. Sign in with the right one, or ask for a new invitation.',
      );
    case 'ADDRESS_NOT_CHECKED':
      return t(
        'This invitation is for one address, and nothing proves that yours really belongs to your company. Ask for an invitation link without an address.',
      );
    case 'WORK_ACCOUNT_REQUIRED':
      return t(
        'Only an administrator signed in with their work account can open the space to their company.',
      );
    case 'LOGIN_REQUIRED':
      return t('To invite an administrator, write the account of this person.');
    case 'TEAM_EXISTS':
      return t('The space already has a team with this name.');
    case 'TEAM_NOT_FOUND':
      return t('One of these teams no longer exists: someone else may have just deleted it.');
    case 'TOO_MANY_TEAMS':
      return t('This space cannot have more teams.');
    case 'PACKAGE_NOT_FOUND':
      return t('One of these extensions has just left the public catalog. Nothing was changed.');
    case 'TOO_MANY_ACCEPTED':
      return t('A space cannot accept more extensions. Choose “The whole public catalog”, or remove some.');
    case 'VALIDATION':
      return t('Something is missing or was not copied well. Check what you typed.');
    case 'NOT_FOUND':
      return t('It is no longer there: someone else may have just removed it.');
    case 'DIRECTORY_MANAGED':
      return t('The directory of the company decides this: change it there.');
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
