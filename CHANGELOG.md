# Changelog

This project follows [Semantic Versioning](https://semver.org/) and the
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

### Security

- The pictures of the shared links are drawn one at a time, and each counts as several requests of its address: whoever asks for all of them no longer holds up the pages of the others.
- Astro 7, whose earlier versions have known vulnerabilities, among them in its image service. That service, which the site does not use, is closed.
- Newer versions of two libraries that come with Astro (`domutils`, `css-what`), whose earlier versions have known vulnerabilities. The site did not use the code at fault.
- Content-Security-Policy on every page: only the scripts of the site run, even if a text read from a repository slipped one in, and no other site can show it in a frame.
- The image is built from the exact versions of `package-lock.json`.
- An extension whose address on GitHub now leads to another repository is hidden from the visitors. Its page explains it to its maintainer, who can publish it again, and to the catalog team, who can accept the new repository; the moderation page lists it.

### Added

- Moderation: taking an extension down can advise the people who installed it to remove it; `ahub audit` tells them. The box is ticked in advance when the extension was reported as dangerous.
- “Windsurf, Kiro, Zed…” in the window “Install”: the command for Windsurf, Kiro, Zed, Cline, Goose, Roo Code, Kilo Code, Warp and every other assistant that reads the shared folder `.agents/skills`, with what it does not get. Publishers can tick it too.
- The page of the visits, for the administrators, shows week by week the way from the site to an install: visitors, home page, pages of extensions, clicks to install, installs.
- A page compares the 16 assistants: which take skills, agents, commands, rules, automations and MCP servers, and in which folder each keeps its skills (`/compatibility`).
- The page of each assistant also gives the places of the rules and of the automations.
- On a Mac, where the app does not exist, the window Install and the page of a selection no longer lead to it: they propose VS Code, whose extension needs no Node.js either.
- Who downloads the app from the window Install finds the extension on the page of the download, with the button that opens it in the app: they no longer have to find its page again.
- On a phone, the button Install comes right under what the extension does, on the first screen for most of them, instead of under all the facts.
- The page of an extension has one main heading: those of the README come one level below, for search engines and screen readers, with the space they had lost above and below.
- Under the search field of the home page, four everyday tasks (review a contract, make a presentation…) open the extension that does them: on a phone, the first extension was two screens lower.
- The page of a profession says, under each box, one thing to ask the assistant once the extension is installed, in the language of the reader.
- The page of each assistant (`/?tool=cursor`) says where that one keeps skills, agents, commands and MCP servers, for one project and for all of them. The sixteen pages showed nearly the same list.
- The page of an extension has its name in its address: `/packages/pdf` instead of `/packages/5`, in the links of the site, the sitemap, what is shared and what search engines keep. The numbered addresses lead there for good, with their language, tab and file. A name that does not exist offers to search for it.
- The page of an extension says which of its parts are not installed: the automations that start a program of the extension by themselves, which it counted among what runs, and the workflows, which only Claude Code has.
- « Share » on the page of an extension and of a pack: copy the link, LinkedIn, X, WhatsApp or an e-mail, by plain links that load nothing from these companies; on a phone, its own share menu. Someone who has just published an extension is offered to send its page. A link to the site now shows a picture that names the extension or the pack and says what it does, in the language of the person who sends it; an extension that is not public has none.
- A link to the page of the private spaces shows a picture of its own, which says what a space is, instead of the one of the whole site.
- « Ask for this extension », after a search that finds nothing or only close extensions: the person sends the words of the search if they choose to, without saying who they are. The pages also tell the server that a search found nothing, never with its words, and the two letters of the language of the browser. `/moderation/visits` shows these totals, the installations that failed and why, and the extensions that were removed.
- When the server counts the visits (`AGENTECA_VISIT_COUNTS`), the public pages tell it that they are seen, which button is used and the name of the site the visitor comes from. No cookie, never the words of a search, and nothing from a browser that asks not to be tracked. The privacy page explains it, and the administrators read the totals on `/moderation/visits`.
- Sign-in with the account that a company gives its people at Google or at Microsoft, for the private spaces: a page to choose how to sign in, the spaces open to the company of the visitor, a setting to open one, and invitations for a work address. Shown only when the server is set up for it. The page that signs in a computer with a code is there too.
- The site of a company that installs Agenteca for itself: its people sign in with their work account, see its space and nothing else, and sign in a computer with the code that it shows. The people, the administrators and the groups come from the directory of the company; a team can be one of its groups, and an administrator removes someone at once. Someone who is refused can sign in with another account. A computer is connected to it with one command, or from the app and the editors, with no terminal.
- Private spaces for companies, when the server has them: create a space, link the GitLab or Bitbucket repositories of the company with a key that can only read, or its GitHub repositories without any key (GitHub says who the person is, and only the repositories they administer there can be linked), choose who sees each of the extensions found (the administrators, some teams or everyone), and invite people with a link that works once, for one GitHub account if wanted. An administrator can look at the catalog as someone else sees it. The catalog, the repositories, the people, the teams and the settings each have their page, in the five languages, on a phone too. When anyone can create a space, the top of every page chooses between « Public » and « Company », and a visitor reads what a space is before signing in, with an example of catalog to look at as three different people. The side of the companies has its own look: the coloured band of the home page, by night.
- Twenty packs by profession, in five families. The page of a pack asks what you want to do, then which software you use: what matters most is ticked, a bar counts your choices, and « Install my pack » leads to its page. The app, VS Code and `ahub` install exactly what was ticked, and connect only the software that was.

### Changed

- Titles that say what people search for: “pdf skill: Fill in, merge and convert PDFs” for an extension, the number of extensions for a profession, and a heading of its own for the list of each assistant and each use. Search engines also get the way to a page (`BreadcrumbList`), and a short text that says for which assistants an extension is.
- The bar at the top keeps three links: explore, create a skill, download. The bottom of every page lists all the pages, by subject, and a phone has a menu with them.
- « Nothing opened? » says that the AppImage (0.8.0 and later) opens the links of the site too, once it is in the applications of the computer.
- Search engines are kept on the real pages. They no longer follow the sign-in, the tabs and the files of an extension, nor index the next pages of a list or a use crossed with a tool: thousands of nearly empty addresses were read in place of the extensions. The list of each tool and of each use has its own title and description, and the sitemap gives every page in the five languages.
- Security in plain words: « Nothing is installed without your agreement » instead of the list of files to approve, « Security checked », what our check looks for in everyday words, and « If in doubt, do not install ». What the check noticed is told in the language of the visitor, with the passage it is about. The exact commands and files stay in the technical information.
- A whole pack installs from the app, from the Packs tab of the VS Code extension (0.6.0 and later, with a link that opens it), or with `ahub add pack:<name>` (ahub 0.8.0 and later). On a phone, its page offers to send the link to the computer.
- « Pack » for the collections by profession, as in the app; « Install the whole pack » is the first button of their page.
- Installing on a phone: the window takes the whole height with its title and its close button always in sight, the steps have the whole width, the commands are cut between words only, and a button sends the page to the computer, where the installation is done. The links to the app, which is for computers, are left out of the card.
- « Install » says « soon » for the assistants whose Agenteca extension waits for an approval (Claude Code, Antigravity, ZCode), and leads to the app and to the MCP server in the meantime; the commands that already work are one click away. The list is `AWAITING` in `src/lib/install-ways.ts`.
- « An MCP server » replaces « ChatGPT and others »: it now installs, through the server that runs on the computer, and the address for the assistants on the web follows.
- Whole pages are kept 30 seconds for the visitors who are not signed in, in each language and colour theme. A change made on the site is seen at once; one made elsewhere, after a minute at most.
- Behind the proxy (`AGENTECA_TRUST_PROXY=1`), one address can ask for 1200 pages a minute (`AGENTECA_RATE_PER_MINUTE`), a quarter of them at once; beyond, the answer is 429 with `Retry-After`.
- The site stands many visitors at once: the answers of the catalog to anonymous reads are kept 30 seconds (`AGENTECA_CACHE_SECONDS`), and visits at the same moment share one request. The home page alone made 21 of them, and twenty visitors were enough for some to get an error page. When the catalog does not answer, the pages show the last answer, up to 10 minutes old.
- The pictures of the app on the download page show version 0.8.1, with its packs and its plain words on security.
- « Create a skill »: sharing takes three steps, one open at a time, and every button works. Three of them did nothing, without a word, until the name on GitHub was given; the page now asks for it where it is needed, accepts the address of the repository as well, and no longer sends the visitor back a step on the Enter key. Creating a version is no longer asked for: the catalog reads a repository without any.
- The forms of « Create a skill » and « Publish an extension » are plainer: labels next to their fields, real radio buttons, a menu for the assistant, suggestions as words to click; no more emojis, coloured pills and boxes inside boxes.
- « Create a skill » and « Publish an extension » are as wide as the other pages on a computer, aligned with the header; they were a narrow column in the middle. The steps are still read from top to bottom, and the tips sit next to the questions, under the steps.
- The home page starts with what visitors come for: « For your job » (the collections, by profession), then six extensions useful to everyone, then the rest. The extensions shown above are not repeated in the list below, and on a phone the professions hold on one screen. The sentence under the title names the assistants instead of the formats.
- A search says when nothing does exactly what was asked, and shows the closest extensions; with no result at all, it offers to create the skill. Both lead to « Create a skill » with the words of the search already in place.
- « Publish an extension » is one column with three steps (sign-in, repository, publishing). The result of the check comes first, in one sentence, with the details folded; only a title and a description are asked for, the technical name, tags and tools being under « More options ». A refusal keeps what was typed.

### Added

- Clear names: an extension is shown under what it does (« Create and edit Word documents »), in the language of the visitor, with its technical name in small next to it: cards, pages, selections, « My extensions », page titles for search engines. Its maintainer writes them when publishing, or from « Edit » in the five languages.
- `/collections`: every collection on a page of its own, listed in the sitemap.
- Selections: the + button of each extension (cards, and « Add to my selection » on its page) puts it in a selection kept in the visitor's browser. `/selection` installs them in one go, in the desktop app (0.5.0 and later) or with one `ahub add` command, and gives a link to share, with an optional name. The link holds the whole list: no account, and nothing kept by the catalog. The page says that the list comes from the person who shares it, is not for search engines, and works without JavaScript. The page of a collection has « Install the whole collection ».

- « Open in the app » next to « Download the app » on the page of an extension: an `agenteca://` link that opens it in the desktop app (0.4.2 and later). Once the visitor has the app (opened from the site, or downloaded), « Open » becomes a button; when nothing opens, the page says why.

- « What you can ask it » on the page of an extension: examples of requests it answers, in the language of the page, each ready to copy, under the summary.
- A public page per author (`/authors/<account>`): the extensions whose GitHub repository belongs to that account or organisation, with their number, their installs and their average rating, a link to GitHub, and a note when some were added by the Agenteca team and can be claimed. The author's name on an extension's page links to it, and the sitemap lists the authors.
- The home page comes alive on a first visit: slow lights and a faint grid behind its band, a glowing search field, and next to the title a conversation that shows what a skill changes, for five trades (legal, marketing, data, HR, development), each marked as an example. The scenes can be chosen and paused; without JavaScript the first one shows complete, and nothing moves when the system asks for less motion. Below, « One installation, all your tools » draws an extension sending its files to the 16 tools, next to the three steps of an installation. The featured cards light up under the pointer. A search shows none of this and goes straight to its results.
- The maintainer of an extension sees on its page a « Quality of the entry » card: a score ring, what to improve with how, what is already met, and the Markdown of a badge for the README of the repository, ready to copy. « My extensions » shows the score of each one. `AGENTECA_PUBLIC_API_URL` gives the address of the badge when the API is not served on the site's own address.
- A package that no tool can install anything from says so where its tools are listed, instead of an empty list.
- The publish page explains how to publish from the command line (`ahub login`, then `ahub publish`) and from an assistant through the Agenteca MCP server.
- Search engines: `robots.txt` (pages of an account excluded) and `sitemap.xml` (the public pages, every collection and every package, kept 10 minutes); every page gives its absolute canonical address, its other languages as absolute `hreflang` links with an `x-default`, and Open Graph tags; a search and the pages of an account are `noindex`. With `AGENTECA_GOOGLE_SITE_VERIFICATION`, the Google Search Console meta tag. The home page is titled "Catalog of AI agents, skills and MCP servers", with a fuller description.
- Download page (`/download`, in the menu): the Agenteca app for Windows (installer), Ubuntu and Debian (`.deb`) and other Linux distributions (AppImage), always the latest release, with what to know before starting (Git, unsigned Windows installer, no macOS yet). The Install block of a package links to it.

### Fixed

- Pages seen once signed in: initials instead of an empty circle when the picture of an account cannot be loaded, one full stop after a name that ends with one, long buttons and the list of collections inside the screen of a phone, the tables of the visits reachable with the keyboard.
- The page of an assistant said that its commands or agents were not installed when they become skills (Codex, Antigravity, DeepSeek, Kimi Code, Mistral Vibe, TRAE): it gives their place.
- On a small phone, or with a text enlarged in its settings, the menu stays on the line of the other buttons, and the home page and the page for companies no longer go out of the screen.
- On an iPhone or an iPad, the page no longer zooms in by itself when a field is touched.
- In Safari, coming back to a pack or to the page « Create a skill » no longer loses what was ticked or typed, while the page still counted it.
- The icon of the site, for the browsers that do not read its drawing.
- Someone who makes the text of the browser bigger gets the layout that has room for it: the bar at the top went out of the screen.
- The bar at the top also stays in the screen for someone who widens the spaces of the text: it takes a second line. On a narrow window, « Sign in » shows its picture alone, and the menu replaces the links a little earlier.
- The coloured end of the big titles, the grey text of the search fields and the links of the top bar are easier to read, in both themes.
- The menus of the top bar close on Escape, which gives the focus back to their button, and on a click elsewhere.
- Sentences that said more than the truth: the app “has no telemetry” though it counts installs, `ahub` “refuses” a content changed later (it keeps yours until you accept an update), and the text of the files of a private space is “erased” though the security check keeps the short passages it points out. The privacy page also says where the backups are copied.
- A site that no longer answers, without having stopped, is stopped by the health check of its image after two to three minutes, and Docker starts it again (with `init: true` and a restart policy, as in the deployment of agenteca-server).
- Sorting the home page, by most installed for example, lists every extension: those shown above, as good to start with, were left out, sometimes the first of the list.
- « Open in the app »: when the app is missing, Chromium-based browsers on Linux also get the message that says so. Their question (« Open xdg-open? ») was taken for the app. The message also explains that the AppImage does not open from these links.
- An extension that no tool can install anything from no longer offers to install it: its page sends to the author's page, and it cannot join a selection from the catalog.
- The header stays on one line at every width and in every language: the search field shrinks, then hides below 1180 px, and the sign-in button reads « Sign in » (its accessible name still says GitHub). It used to drop onto a second line on every page but the home page.
- The « More tools » menu of the home page opens in full again: the moving lights of the band are clipped in their own layer, no longer by the band. It opens under its button and never past the edges of the list of tools, wherever the button wraps, over the results of a search.
- On a phone, the home page has its side margins again and the Search button sits under the field instead of covering it.
- On a phone, the pages keep their space above and below again: the first block of an extension page no longer touches the band, nor the titles of the other pages the header.

### Changed

- The download page shows the app: a picture of its window in the language of the page, then the three steps next to a real plan. The package for the visitor's computer comes first, with its version and size (read from the release, at most twice an hour); a Mac is told what already works there, a phone gets the link to send to a computer. Each system says what to do once the file is downloaded, the Windows warning included. Common questions and « Technical information » are folded below. `scripts/app-screenshots.sh` takes the pictures again.
- « Install » on the page of an extension opens a window: the visitor's assistant among those the extension works with, then three numbered steps for it, each command ready to copy; the app, a terminal, the editors and the assistants that only take an MCP server have the same weight, in a second list. The choice is remembered, `#install` in the address opens the window, and on a phone the list is a menu. The page no longer grows with the ways to install. The steps now say what was missing: Node.js 22 and Git, and `ahub`, which the plugin of Claude Code needs. Another version than the latest offers only the ways that can install it. Without JavaScript, the window is a part of the page.
- « Create a skill » offers two ways, each in three steps (create, try, share) in a single column, with one step on screen at a time and an address of its own, so that « Back » works. With one's assistant: a message to copy, or to open directly in Claude or Claude Code, makes it ask simple questions, write the skill where that assistant keeps it and try it; it starts from an idea, from a task just done in the conversation, or from a skill to improve. The page then gives the words to correct the skill, and takes back the text the assistant wrote to share it. On the page: three questions from an example of everyday work or a blank page, with sentences and rules to add in one click and steps that number themselves, then a conversation, a checklist and the file. To try it, the way in of each assistant, the Claude app and ChatGPT included. To share it, four buttons open the pages of GitHub already filled in, then the publication with the repository already named. The draft and the assistant stay in the browser, and everything works without JavaScript.
- The page of an extension speaks to everyone first. At the top: what it does, then what matters before installing (the check, what it can start, the online services it connects to, the tools, whether it is open source). Below: what you can ask it, what it adds, « Is it safe? » in three answers, the reviews. The author's README and « Technical information » are folded at the bottom: repository, folder, exact revision with its link, fingerprint, license, files, versions and the whole check, with the command to verify it. The addresses with `?tab=files`, `versions` or `security` still open the right part.
- An extension that contains scripts says so, and no longer reads « only brings text »; a remote MCP server is an online service, no longer counted as a program started on the computer.
- New Agenteca icon, the "network of agents" (an A made of linked nodes): favicon, logo of the header and footer, icon for phones (`/icon-512.png`). Its sources are in `design/icon/`.

### Added

- Legal notice page (`/legal`, linked from the footer): publisher (a private individual, not named, contact address), host (OVH Hosting Limited, servers in London), ownership of the packages and how to have one taken down, licenses of Agenteca. The privacy page now says who is responsible, where the data is, how long it is kept and the rights of each person (with the CNIL).
- The uses of the catalog (its tags) have readable, translated names on the home page, the package page and the title of a filtered list ("Development", "Agent building"…); other tags are shown as written.
- Packages are credited to the owner of their repository; when another account added them (an administrator importing a package), the package page says who ("Added by @…").
- OpenCode among the tools: filter, colour, texts and the folder of skills in the guide.
- "Vitrine" design: home page with a large search, tool filters, featured packages, uses (tags) and cards; package page with an install box (assistant, terminal, editor), tabs Overview (README), Contents, Versions and Security; light and dark themes with a switch. Mock-ups in `design/`.
- Sign-in with GitHub (`/auth/github`), "Publish a package" (pick one of your repositories or type an address, checks, catalog entry), "My packages", editing and deletion of an entry, reports, moderation page for administrators.
- Guide "Build and publish your agent" (`/guide`) for people who do not write code: six steps, from a form that writes the SKILL.md file to the publication on Agenteca, with the GitHub steps done in the browser.
- README of packages rendered safely: raw HTML shown as text, images not loaded, links to files of the package open the file viewer.
- "In short" box on each package page: what the package adds, explained in everyday words, whether it can start programs on the computer, the result of the security check.
- Ratings and reviews: a Reviews tab with the mean, the distribution and the reviews (shown as plain text); signed-in visitors rate a package from 1 to 5 stars and can write a review, edit it or delete it; reviews can be reported, and administrators hide them from the package page or the moderation page.
- GitHub stars and ratings on the cards and the package page; sorting by trend, GitHub stars and rating.
- Install counts reported by `ahub` on the cards and the package page, and sorting by most installed.
- A Privacy page (`/privacy`), linked from every page: install counts, account data and cookies.
- A My account page (`/account`, in the user menu): link to withdraw Agenteca's access in the GitHub settings, and account deletion with a confirmation, keeping or deleting the packages one added.
- Collections by profession or use on the home page, a page per collection (`/collections/<slug>`), and a page where administrators edit them with their titles in the five languages (`/moderation/collections`).

### Changed

- Page titles keep the side margin of the page, aligned with its content.
- Cross-site form check done by the site against `AGENTECA_SITE_URL` (Astro's own check refused every form behind a proxy).

## [0.1.0] - 2026-11-10

### Added

- Catalog page: search, filter by tool, pagination.
- Package page: command to copy, security check, content, file reading, versions.
- Light and dark themes, axe-core and contrast tests.
- Site in English, French, Spanish, Chinese and Hindi: `?lang=`, then the `lang` cookie, then `Accept-Language`.
