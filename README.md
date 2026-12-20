# Jina AI LLM Search

A standalone, self-contained TypeScript studio for live web search and webpage reading formatted specifically for LLMs and AI agents via Jina AI's Search (`https://s.jina.ai`) and Reader (`https://r.jina.ai`) APIs.

It works either **directly from the browser** using a personal Jina API key, or through an included **`/api/llm-search` proxy** backed by a server-side `JINA_API_KEY` with per-IP daily quota enforcement for shared demo access.

## Features

- **Dual API Mode (Search & Reader)** — Query live web results via `s.jina.ai` (with optional multi-site filters, cache bypass, and quick/no-content mode) or fetch full readable markdown for specific URLs via `r.jina.ai`.
- **Source Curation & Boilerplate Cleanup** — Toggle individual sources on/off and run a deterministic, line-based, **code-fence-aware** cleanup pipeline that removes clutter without touching fenced ```` ``` ```` or `~~~` blocks.
- **Token-Budgeted Output Builder** — Compile included sources into **Markdown** (`.md`), **XML tags** (`.txt` — unescaped for LLM readability), or **JSON** (`.json`), with configurable total token budgets (`4k`–`1M`), per-source token caps (`250`–`8k` or unlimited), heading demotion, and paragraph/line/word-boundary truncation that safely closes any open code fences.
- **Prompt Instruction Presets** — Optionally append grounding instructions (`Answer with citations`, `Quote first, then answer`, or `Summarise the sources`) bound to `{query}`.
- **Local-First History & Samples** — Persist up to 50 unpinned searches in IndexedDB (`llm-search` database, `history` store) and explore built-in illustrative samples (MCP, Core Web Vitals, Rust-to-Wasm) without needing an API key.
- **Find in Results & Export** — Debounced search across Sources and Output views (up to 1,000 matches), copy to clipboard, and download formatted output directly.
- **Self-Contained & Sanitized Rendering** — `marked` and `dompurify` are bundled locally via Vite (`src/globals.ts`) with no external CDN script dependencies.

## Architecture & Data Flow

```mermaid
flowchart LR
    UI["Studio UI (src/app.ts)"] -->|"Personal API key (direct)"| Jina["Jina AI APIs\ns.jina.ai / r.jina.ai"]
    UI -->|"Shared demo key (proxy)"| Proxy["/api/llm-search\n(llm-search-proxy.ts)"]
    Proxy -->|"Bearer token + headers"| Jina
    Jina -->|"JSON / text"| Parse["Parse -> Source[]"]
    Parse --> Clean["Optional Cleanup Pipeline\n(code-fence aware)"]
    Clean --> Build["Output Builder\n(MD / XML / JSON + token cap)"]
    Build --> Out["Preview / Find / Copy / Export"]
```

### Request Routing Across Environments

The same Web-standard `handleLlmSearchRequest(req, env)` handler in [`netlify/lib/llm-search-proxy.ts`](netlify/lib/llm-search-proxy.ts) powers all three runtime targets:

| Environment | Adapter | Static Assets |
| --- | --- | --- |
| **Vite dev / preview** | `llmSearchProxyPlugin` in [`vite.config.ts`](vite.config.ts) | Served by Vite |
| **Netlify production** | [`netlify/functions/llm-search.mts`](netlify/functions/llm-search.mts) (bundled with `esbuild`) | `dist/` |
| **Standalone Node.js** | [`server.mjs`](server.mjs) (uses `tsx/esm/api` to load the `.ts` handler) | `dist/` |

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

## `/api/llm-search` API Reference

### `GET /api/llm-search`
Returns whether a server-side key is configured and the caller's remaining daily shared-key quota.

```json
{
  "hasServerKey": true,
  "used": 1,
  "remaining": 4,
  "totalAllowed": 5
}
```

### `POST /api/llm-search`
Proxies either a **Search** (`query`) or **Reader** (`url`) request to Jina AI.

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `query` | `string` | Either `query` or `url` | Search query forwarded to `https://s.jina.ai/{query}` |
| `url` | `string` | Either `query` or `url` | Target URL forwarded to `https://r.jina.ai/` |
| `sites` | `string[]` | No | Appends `?site=...` query parameters to Jina Search |
| `site` | `string` | No | Comma-separated fallback for `sites` |
| `noCache` | `boolean` | No | Sets `X-No-Cache: true` on upstream request |
| `quick` | `boolean` | No | Sets `X-Respond-With: no-content` on Jina Search |
| `apiKey` | `string` | No | User's personal Jina key; bypasses shared-key daily quota |

**Response Body**

```json
{
  "result": "{ ...raw Jina JSON/text payload... }",
  "remaining": 4,
  "totalAllowed": 5
}
```

When `apiKey` is supplied by the caller, `remaining` is `null` (unlimited).

**Status Codes**

| Status | Meaning |
| --- | --- |
| `200` | Success |
| `400` | Invalid JSON body or missing both `query` and `url` |
| `405` | HTTP method other than `GET` or `POST` |
| `429` | Daily shared-key limit reached for caller IP |
| `502` | Upstream fetch failure to Jina AI |
| `503` | No user `apiKey` provided and no server-side key configured |

> **Quota Implementation Note**: Visitor IPs are read from `x-nf-client-connection-ip`, `x-forwarded-for`, or `x-real-ip` and hashed with HMAC-SHA256 (`slice(0, 24)`) before being stored in an in-memory `Map` keyed by UTC date (`YYYY-MM-DD`). Counters reset at UTC midnight and are per-instance (ephemeral across serverless cold starts or server restarts).

## Getting Started

```bash
npm install
npm run dev
```

The dev server starts at `http://localhost:5173` with `/api/llm-search` middleware enabled.

### Environment Variables

Copy `.env.example` to `.env` if you want to enable shared demo searches:

| Variable | Default | Description |
| --- | --- | --- |
| `JINA_API_KEY` | — | Server-side Jina AI API key (also falls back to `VITE_JINA_API_KEY`, `JINA_AI_API_KEY`, `JINA_KEY`, `JINA_TOKEN`, or `JINA_READER_API_KEY`) |
| `LLM_SEARCH_DAILY_LIMIT` | `5` | Daily shared-key request limit per visitor IP |
| `PORT` | `8765` | Port used by standalone `server.mjs` |

Without `JINA_API_KEY`, the studio remains fully usable with a personal Jina API key entered directly in the UI.

### NPM Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with local `/api/llm-search` middleware |
| `npm run build` | Type-check (`tsc --noEmit`) and build static assets into `dist/` |
| `npm run preview` | Preview the production build with local `/api/llm-search` middleware |
| `npm start` | Run the standalone Node production server (`server.mjs`) |
| `npm run typecheck` | Run TypeScript strict type-checking |

## Deployment

### Netlify
Connect this repository to Netlify. [`netlify.toml`](netlify.toml) builds `dist/`, deploys `netlify/functions/llm-search.mts` at `/api/llm-search` using `esbuild`, and applies security response headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`).

Optionally configure `JINA_API_KEY` and `LLM_SEARCH_DAILY_LIMIT` in Netlify environment variables for shared demo access.

### Standalone Node.js
```bash
npm install
npm run build
JINA_API_KEY=your_key PORT=8765 npm start
```

## Security & Privacy

- **Sanitized Markdown rendering** — `marked` output is sanitized with `DOMPurify`, both bundled locally.
- **No third-party CDN scripts** — All runtime libraries ship inside the Vite bundle.
- **No raw IP persistence** — Proxy rate-limiting keys use a truncated HMAC-SHA256 hash of the client IP.
- **Browser storage** — Personal API keys and search history (`llm-search:*` / IndexedDB `llm-search`) stay local to the user's browser; when using direct mode, requests go straight to Jina AI.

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
├── index.html                        # Studio HTML shell and About modal
├── netlify.toml                      # Netlify build, function bundler, and security headers
├── netlify/
│   ├── functions/llm-search.mts      # Netlify Function exposing /api/llm-search
│   └── lib/llm-search-proxy.ts       # Shared proxy handler with HMAC-based daily IP quota
├── server.mjs                        # Standalone Node.js production server
├── vite.config.ts                    # Vite config + /api/llm-search dev/preview middleware
├── tsconfig.json                     # Strict TypeScript config (ES2022, bundler resolution)
└── src/
    ├── main.ts                       # Entry point and About dialog wiring
    ├── globals.ts                    # Local marked & DOMPurify bindings
    ├── types.ts                      # Global Window declarations
    ├── app.ts                        # Core studio engine, cleanup, output builder, Jina client
    ├── styles.css                    # Dark studio stylesheet
    └── vite-env.d.ts                 # Vite client type definitions
```
