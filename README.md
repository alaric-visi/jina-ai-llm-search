# Jina AI LLM Search

A standalone, 100% client-side TypeScript studio for live web search and webpage reading formatted specifically for LLMs and AI agents via Jina AI's Search (`https://s.jina.ai`) and Reader (`https://r.jina.ai`) APIs.

**Bring Your Own Key (BYOK)**: There is no backend server, no proxy, and no built-in or shared API key anywhere in this project. Every user must enter their personal Jina API key in the frontend UI, and requests go directly from the browser to Jina AI over HTTPS. Click **Try Demo** in the header (or **Load test data**) to explore the app offline without an API key.

## Screenshots

### Initial Studio View (BYOK & Demo Controls)
![Jina AI LLM Search initial view with API key prompt and Try Demo button](docs/screenshots/initial-empty-state.png)

### Sources View (Boilerplate Cleanup & Rendered Markdown)
![Jina AI LLM Search sources view showing expanded Markdown and token cleanup summary](docs/screenshots/sources-expanded.png)

### Output View (Markdown / XML / JSON Builder)
![Jina AI LLM Search output view showing formatted JSON output and token budget controls](docs/screenshots/output-view.png)

## Features

- **Bring-Your-Own-Key Security** — Search and page-reading requests strictly require the user's personal Jina API key entered in the browser. Keys are optionally persisted in browser storage (`session` by default, or saved locally if toggled) and never leave the user's browser except directly to Jina AI.
- **Dual API Mode (Search & Reader)** — Query live web results via `s.jina.ai` (with optional multi-site filters, cache bypass, and quick/no-content mode) or fetch full readable markdown for specific URLs via `r.jina.ai`.
- **Source Curation & Boilerplate Cleanup** — Toggle individual sources on/off and run a deterministic, line-based, **code-fence-aware** cleanup pipeline that removes clutter without touching fenced ```` ``` ```` or `~~~` blocks.
- **Token-Budgeted Output Builder** — Compile included sources into **Markdown** (`.md`), **XML tags** (`.txt` — unescaped for LLM readability), or **JSON** (`.json`), with configurable total token budgets (`4k`–`1M`), per-source token caps (`250`–`8k` or unlimited), heading demotion, and paragraph/line/word-boundary truncation that safely closes any open code fences.
- **Prompt Instruction Presets** — Optionally append grounding instructions (`Answer with citations`, `Quote first, then answer`, or `Summarise the sources`) bound to `{query}`.
- **Local-First History & Offline Samples** — Persist up to 50 unpinned searches in IndexedDB (`llm-search` database, `history` store) and preview built-in illustrative samples (MCP, Core Web Vitals, Rust-to-Wasm) offline.
- **Find in Results & Export** — Debounced search across Sources and Output views (up to 1,000 matches), copy to clipboard, and download formatted output directly.
- **Self-Contained & Sanitized Rendering** — `marked` and `dompurify` are bundled locally via Vite (`src/globals.ts`) with no external CDN script dependencies.

## Architecture & Data Flow

```mermaid
flowchart LR
    User["User (personal Jina API key)"] --> UI["Studio UI (src/app.ts)"]
    UI -->|"HTTPS + Bearer token (direct)"| Jina["Jina AI APIs\ns.jina.ai / r.jina.ai"]
    Jina -->|"JSON / text"| Parse["Parse -> Source[]"]
    Parse --> Clean["Optional Cleanup Pipeline\n(code-fence aware)"]
    Clean --> Build["Output Builder\n(MD / XML / JSON + token cap)"]
    Build --> Out["Preview / Find / Copy / Export"]
```

## Cleanup Pipeline & Output Builder

### Cleanup (`cleanContent` in `src/app.ts`)
Applied strictly outside fenced code blocks (```` ``` ```` and `~~~`):
1. Strips linked images and standalone Markdown images from prose lines.
2. Removes common boilerplate lines (skip links, menu toggles, cookie banners/buttons, share prompts, "Back to top", "Was this page helpful?", sign-in/subscribe prompts).
3. Filters link-only navigation runs (4+ consecutive link-only lines) and pipe/bullet-delimited nav lines.
4. Deduplicates repeated lines and collapses empty residue.

### Output Builder (`src/app.ts`)
- **Formats**: `markdown` (`.md`), `xml` (`.txt`), and `json` (`.json`). XML output intentionally leaves source content unescaped so code blocks remain readable to LLMs.
- **Token estimation & truncation (`truncateToTokens`)**: Estimates ~4 chars/token. When capping a source, prefers breaking at `\n\n` (paragraph), then `\n` (line), then whitespace (word) above 50% of the cap, and automatically appends the closing fence marker if truncation falls inside an open code block.
- **Heading demotion (`demoteHeadings`)**: Shifts Markdown headings inside source bodies downward (capped at `######`) so they nest cleanly beneath the source heading, again skipping code fences.
- **Presets**:
  - Budgets: `4,000`, `8,000`, `16,000`, `32,000`, `64,000`, `128,000`, `200,000`, `1,000,000`
  - Per-source caps: unlimited (`0`), `250`, `500`, `1,000`, `2,000`, `4,000`, `8,000`

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173` and enter your Jina API key (from https://jina.ai/api-dashboard) in the **Search options and API key** panel to start searching or reading pages.

### NPM Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check (`tsc --noEmit`) and build static assets into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm start` | Serve `./dist` with the standalone static Node server (`server.mjs`) |
| `npm run typecheck` | Run TypeScript strict type-checking |

## Deployment

This project builds to purely static files in `dist/` with no serverless functions or environment variables required.

### Netlify
Connect this repository to Netlify. [`netlify.toml`](netlify.toml) builds `dist/` and applies security response headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`).

### Standalone Node.js
```bash
npm install
npm run build
PORT=8765 npm start
```

## Security & Privacy

- **Zero server-side keys** — No API keys, `.env` files, or backend proxies exist in this repository.
- **Direct browser-to-Jina requests** — Queries, target URLs, and the user's API key go straight from the browser to `https://s.jina.ai` / `https://r.jina.ai` over HTTPS.
- **Sanitized Markdown rendering** — `marked` output is sanitized with `DOMPurify`, both bundled locally (no third-party CDN scripts; the `Inter` web font is loaded from Google Fonts).
- **Local browser storage** — API keys and search history (`llm-search:*` / IndexedDB `llm-search`) stay local to the user's browser.

## Developer Console Helpers

For local debugging or capturing real responses as fixtures, `window.LLMSearchDev` is exposed in DevTools:

```js
LLMSearchDev.exportFixture('my-id', 'My label') // downloads current live result as JSON
LLMSearchDev.parseSearchResponse(body, query)
LLMSearchDev.cleanContent(rawMarkdown)
LLMSearchDev.truncateToTokens(text, 1000)
LLMSearchDev.parseSites('github.com, mdn.io')
LLMSearchDev.asReadableUrl(input)
```

## Project Structure

```text
├── docs/
│   └── screenshots/    # README screenshots
├── index.html          # Studio HTML shell, Privacy dialog, and About modal
├── netlify.toml        # Static Netlify build and security headers
├── server.mjs          # Standalone static Node.js server for ./dist
├── vite.config.ts      # Vite dev/build config
├── tsconfig.json       # Strict TypeScript config (ES2022, bundler resolution)
└── src/
    ├── main.ts         # Entry point and About dialog wiring
    ├── globals.ts      # Local marked & DOMPurify bindings
    ├── types.ts        # Global Window declarations
    ├── app.ts          # Core studio engine, cleanup, output builder, Jina client
    ├── styles.css      # Dark studio stylesheet
    └── vite-env.d.ts   # Vite client type definitions
```
