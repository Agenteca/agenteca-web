# Agenteca Web

Web site of the Agenteca catalog: search, filter by compatible tool, content of each package readable before installation, "copy the installation command" button.

> It is the site of [agenteca.org](https://agenteca.org), with sign-in, publication, moderation and the private spaces of companies. The Docker image is not published: it is built from source.

Every page is rendered on the server (Astro): the site works without JavaScript, which only adds the copy button.

## Getting started

The site reads the API of `agenteca-server`, whose address is given by `AGENTECA_API_URL` (default: `http://localhost:8080`).

```bash
npm install
```

```bash
npm run build
```

```bash
AGENTECA_API_URL=http://localhost:8080 npm start
```

| Variable                    | Default                                      | Purpose                                                                                                                                                                                                                                      |
| --------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AGENTECA_API_URL`          | `http://localhost:8080`                      | Address of the catalog API                                                                                                                                                                                                                   |
| `AGENTECA_CACHE_SECONDS`    | `30`                                         | Time the answers of the catalog and the pages are kept in memory for the visitors who are not signed in (`0`: never). A change made on the site is seen at once; one made elsewhere (`ahub publish`, the API), after twice this time at most |
| `AGENTECA_TRUST_PROXY`      | none                                         | `1` behind one reverse proxy: the address of a visitor is the last `X-Forwarded-For` entry. Used in memory only, for the limit below                                                                                                         |
| `AGENTECA_RATE_PER_MINUTE`  | `1200`                                       | Behind the proxy, pages one address can ask for per minute, a quarter of them at once (`0`: no limit)                                                                                                                                        |
| `AGENTECA_SITE_URL`         | address of the request                       | Public address of the site. **Set it in production**: the GitHub callback address (`<site>/auth/github/callback`) and the check of form origins are built from it, and session cookies are `Secure` when it starts with `https:`             |
| `AGENTECA_APP_RELEASES_URL` | the releases of `agenteca-desktop` on GitHub | Where the download page reads the version and the sizes of the app, at most twice an hour. Without an answer, the page shows none and its links still work                                                                                   |

Sign-in with GitHub is configured on the server (`AGENTECA_GITHUB_CLIENT_ID`, `AGENTECA_GITHUB_CLIENT_SECRET`); the site shows the button when the server offers it. The session token of the visitor is kept in an `HttpOnly`, `SameSite=Lax` cookie for 12 hours.

With Docker, see `compose.yaml` in `agenteca-server`.

## Languages

The site is available in English, French, Spanish, Chinese and Hindi. The language of a visit is, in order:

1. `?lang=<code>` in the address (`en`, `fr`, `es`, `zh`, `hi`), remembered for a year in a `lang` cookie;
2. that cookie;
3. the browser's `Accept-Language` header;
4. English.

Every page has a language menu in its footer and `hreflang` links for search engines. Sizes, dates and plurals follow the language (`Intl`).

Texts are written in English in the pages (`t('…')`, `plural(n, 'singular|plural')`) and translated in `src/locales/<code>.json`. `test/i18n.test.ts` fails when a text has no translation, when a translation is no longer used, or when its placeholders differ. Package descriptions come from their authors and are shown as written.

## Accessibility (WCAG 2.1 AA)

- Checked by the tests: axe-core rules on every page served (`test/pages.test.ts`), in French, Chinese and Hindi, and the contrast of both themes, light and dark (`test/contrast.test.ts`).
- Checked by hand: visual rendering of the catalog and package pages in a browser (dark theme).
- Not checked: a real screen reader, end-to-end keyboard navigation, 400 % zoom, the light theme by eye, the Hindi and Chinese pages by a native reader.

## Security

- Pages carry a Content-Security-Policy (`astro.config.mjs`): only the scripts of the site run, and no other site can show it in a frame. A script written in a page needs its fingerprint there; put it in `src/scripts` instead.
- Libraries: the image is built from the exact versions of `package-lock.json`. After a change of dependencies, or to take their corrections: `npm install --package-lock-only --no-workspaces`. Astro needs Node.js 22.23.4 or later.

## Tests

```bash
npm test
```

The tests run the built site against a fake API.

## License

AGPL-3.0. Contributions under a contributor license agreement (CLA), see the `.github` repository of the organisation.
