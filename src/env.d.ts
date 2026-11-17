declare namespace App {
  interface Locals {
    i18n: import('./lib/i18n').I18n;
    /** Visitor signed in, if any, and their API session token. */
    user: import('./lib/api').User | undefined;
    token: string | undefined;
    /** Theme chosen with the switch; without it, the system preference applies. */
    theme: 'light' | 'dark' | undefined;
  }
}
