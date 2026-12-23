/**
 * The only script written in the pages themselves: it runs before the first drawing, so that what
 * needs JavaScript does not flash. Its fingerprint goes in the Content-Security-Policy (astro.config.mjs).
 */
export const MARK_JS = "document.documentElement.classList.add('js');";
