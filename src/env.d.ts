declare namespace App {
  interface Locals {
    i18n: import('./lib/i18n').I18n;
    /** Visitor signed in, if any, and their API session token. */
    user: import('./lib/api').User | undefined;
    token: string | undefined;
    /** Set on the site that a company installed for itself: its people alone enter. */
    company: import('./lib/api').Company | undefined;
    /** Theme chosen with the switch; without it, the system preference applies. */
    theme: 'light' | 'dark' | undefined;
    /** Counts a request that asks for a lot as several, for the address it comes from. */
    spend: (more: number) => void;
  }
}
