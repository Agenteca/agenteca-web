/** Where the browser keeps the side of the site chosen in the bar: see `src/scripts/side-choice.ts`. */
export const SIDE_KEY = 'agenteca-side';

/**
 * The only script written in the pages themselves: it runs before the first drawing, so that what
 * needs JavaScript, or is for one side of the site, neither flashes nor moves the page. Its fingerprint goes in the Content-Security-Policy (astro.config.mjs).
 */
export const MARK_JS =
  "document.documentElement.classList.add('js');" +
  `try{if(localStorage.getItem('${SIDE_KEY}')==='tech')document.documentElement.classList.add('side-tech')}catch{}`;
