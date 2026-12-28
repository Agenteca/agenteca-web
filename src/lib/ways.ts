import type { Providers, WorkProvider } from './api';
import { HTML_LANG, type I18n } from './i18n';

/** The two companies that say who someone is, with the account that their employer gives them. */
export const WORK_PROVIDERS: WorkProvider[] = ['google', 'microsoft'];
export const PROVIDER_NAMES: Record<WorkProvider, string> = { google: 'Google', microsoft: 'Microsoft' };
export const isWorkProvider = (value: unknown): value is WorkProvider =>
  WORK_PROVIDERS.some((p) => p === value);

/** Those that this site is set up for. */
export const workProviders = (providers: Providers | undefined): WorkProvider[] =>
  WORK_PROVIDERS.filter((p) => providers?.work?.[p]);

const listed = (names: string[], { locale }: I18n): string =>
  new Intl.ListFormat(HTML_LANG[locale], { type: 'disjunction' }).format(names);
/** "GitHub, Google or Microsoft": every way to sign in here. */
export const signInNames = (providers: Providers | undefined, i18n: I18n): string =>
  listed(
    [
      // Said too while the server does not answer: it is the one that every site has had.
      ...(providers && !providers.github && workProviders(providers).length > 0 ? [] : ['GitHub']),
      ...workProviders(providers).map((p) => PROVIDER_NAMES[p]),
    ],
    i18n,
  );
/** "Google or Microsoft": the work accounts only. */
export const workNames = (providers: Providers | undefined, i18n: I18n): string =>
  listed(
    workProviders(providers).map((p) => PROVIDER_NAMES[p]),
    i18n,
  );
