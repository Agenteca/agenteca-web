# Changelog

This project follows [Semantic Versioning](https://semver.org/) and the
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

### Added

- "Vitrine" design: home page with a large search, tool filters, featured packages, uses (tags) and cards; package page with an install box (assistant, terminal, editor), tabs Overview (README), Contents, Versions and Security; light and dark themes with a switch. Mock-ups in `design/`.
- Sign-in with GitHub (`/auth/github`), "Publish a package" (pick one of your repositories or type an address, checks, catalog entry), "My packages", editing and deletion of an entry, reports, moderation page for administrators.
- Guide "Build and publish your agent" (`/guide`) for people who do not write code: six steps, from a form that writes the SKILL.md file to the publication on Agenteca, with the GitHub steps done in the browser.
- README of packages rendered safely: raw HTML shown as text, images not loaded, links to files of the package open the file viewer.

### Changed

- Cross-site form check done by the site against `AGENTECA_SITE_URL` (Astro's own check refused every form behind a proxy).

## [0.1.0] - 2026-11-10

### Added

- Catalog page: search, filter by tool, pagination.
- Package page: command to copy, security check, content, file reading, versions.
- Light and dark themes, axe-core and contrast tests.
- Site in English, French, Spanish, Chinese and Hindi: `?lang=`, then the `lang` cookie, then `Accept-Language`.
