# Jina AI LLM Search

Turns live web searches and web pages into clean, numbered sources that fit your model's token budget, ready to paste as Markdown, XML tags or JSON.

It runs entirely in the browser and calls Jina's [Search](https://s.jina.ai) and [Reader](https://r.jina.ai) APIs with **your own Jina API key, which is required**: nothing opens until Jina has accepted one. There is no shared key, no proxy and no demo mode.

- [Screenshots](#screenshots)
- [Bring your own key](#bring-your-own-key)
- [Getting started](#getting-started)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)
- [Keyboard shortcuts](#keyboard-shortcuts)

## Screenshots

The results shown are a built-in sample, not live search output.

### Key page
![The key page, asking for a Jina API key](docs/screenshots/key-page.png)

### Sources
![Sources with token figures, one source left out and one expanded](docs/screenshots/sources.png)

### Output
![The output as XML tags, with instructions added and matches highlighted](docs/screenshots/output.png)

### On a phone
<img src="docs/screenshots/mobile.png" alt="Results on a narrow screen" width="320">

## Bring your own key

[Get a Jina key](https://jina.ai/api-dashboard/key-manager), then paste it on the key page.

- **Without a key, the key page is all there is.** The studio is hidden and inert, samples and History can't be opened, and shared links wait.
- **A key is checked with Jina first**, with one small Reader request for `https://example.com`. A rejected key is never stored. A key that is only out of tokens or rate limited is let in, with a warning.
- **The API client refuses to send anything without a key** ([`src/api/jina.ts`](src/api/jina.ts)).
- **If Jina later answers `401`**, the key is forgotten and the studio closes until a working key is entered.
- **The key lasts as long as the tab** (`sessionStorage`), unless you tick *Remember my key on this device* (`localStorage`). It is only ever sent to Jina, as a request header.

The key button in the header changes or removes the key. Keys saved by versions before this one were never checked, so they are deleted and you are asked once more.

This is a client-side app, so the gate requires a key rather than protecting a secret. What enforces it is Jina: without a valid key there is nothing to search with.

## Getting started

Needs **Node.js** 22.22.2+ (or 24.15+).

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

| Command | Action |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks types |
| `npm run build` | Checks types and builds into `dist/` |
| `npm run preview` | Serves the build with Vite |
| `npm start` | Serves the build with [`server.mjs`](server.mjs), including the security headers |

## What it does

### Search and read

| You enter | What happens |
| --- | --- |
| A question or topic | Searches the web and returns the top results with their page text |
| The same, with **Quick search** on | Returns titles and snippets only; fetch the pages you want afterwards, three at a time |
| One web address | Reads that page |

You can limit a search to certain sites (pasted links are cut down to their site) and skip Jina's cache. **Copy link** shares the query and site filter; opening a link fills them in but never runs them, so it can't spend anyone's tokens.

### Choose what goes to your model

- **Untick sources** to leave them out of Copy and Export.
- **Token budget**, from 4k to 1M, with a meter. Counts are estimates, at about four characters a token.
- **Limit per source** cuts long pages at a paragraph, line or word, and closes any code block left open. **Fit to budget** picks the largest limit that fits.
- **Clean up pages** removes images, menus, cookie lines, repeated lines and empty sections. Fenced code is never touched.
- **Add instructions** puts a prompt after the sources: answer with citations, quote first, summarise, or your own. `{query}` becomes your question.

### Copy or export

| Format | File | Notes |
| --- | --- | --- |
| Markdown | `.md` | Page headings are moved down to sit under each source's heading |
| XML tags | `.txt` | Anthropic's `<documents>` structure. Page text isn't escaped, so code stays readable, except for tags that would close the structure |
| JSON | `.json` | For programs, with token counts and what was trimmed |

### History

The latest 50 results are kept in this browser's IndexedDB, plus any you pin. Reopen one without spending tokens, or combine several into one set of sources with duplicate pages removed. Saving can be turned off.

## Architecture

```text
src/
├── main.ts     Starts each part of the interface, in order
├── core/       Pure logic: sources, cleanup, output formats, history, errors
├── api/        jina.ts, the only code that makes requests
├── ui/         One module per part of the screen, plus the shared state
└── styles/     Tokens, base, layout, controls, then the key page and results
tests/          Core logic, and the real page driven from the key gate onwards
```

- **Imports go one way**: `core` ← `api` ← `ui` ← `main.ts`.
- **State** is one observable store ([`src/ui/state.ts`](src/ui/state.ts)). A view calls `watch(what it depends on, redraw)`, and `update({…})` is the only way to change anything.
- **Platform features** replace hand-written widgets: `<dialog>`, `popover`, `<details>`, and the CSS Custom Highlight API for Find.
- **Two runtime libraries**, `marked` and `dompurify`, bundled with the Host Grotesk and Inter fonts.

Needs a current browser: Chrome or Edge 120+, Firefox 125+ or Safari 17.4+. Find's highlighting needs Firefox 140+; older versions still count and step through matches.

## Deployment

`npm run build` produces static files in `dist/`. There are no functions or environment variables.

- **Netlify**: connect the repository. [`netlify.toml`](netlify.toml) sets the build and the security headers.
- **Node**: `npm run build`, then `npm start`. Set `PORT` to change the port from `8765`.
- **Any other static host** works, but copy the headers from `netlify.toml`.

## Security and privacy

- **Requests go straight from your browser to Jina.** The Content Security Policy allows connections to `s.jina.ai` and `r.jina.ai` only, and scripts, styles and fonts from the app itself.
- **Page content is untrusted.** It is sanitised with DOMPurify, and its images become links rather than being loaded.
- **Your last query, settings and History stay in this browser.** *Clear everything and lock*, in About, deletes them and the key.

## Keyboard shortcuts

`Ctrl` is `⌘` on a Mac.

| Shortcut | Action |
| --- | --- |
| `Enter` / `Shift` `Enter` | Run the query / add a line |
| `Ctrl` `K` | Go to the query |
| `Ctrl` `Enter` | Run the query, from anywhere |
| `Esc` | Cancel a search, or clear Find |
| `/` | Find in results |
| `Enter` / `Shift` `Enter`, in Find | Next / previous match |
| `?` | Show the shortcuts |

`/` and `?` can be turned off, since they can clash with speech input.
