// @ts-nocheck
/**
 * LLM Search Studio — Core Application Engine
 * Pure vanilla JavaScript, no build step. Loaded as a classic script so the app
 * still works when index.html is opened straight from disk (file://).
 *
 * Data flow:
 *   Jina JSON (or text) response -> Source[] -> cleanup (optional) ->
 *     Sources view (one item per source)
 *     Output builder: included sources -> per-source limit -> Markdown | XML tags | JSON
 *       (+ optional instructions) -> Copy / Export / Output view, measured against a token budget
 */

(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // 0. Constants
  // ---------------------------------------------------------------------------
  const JINA_SEARCH_ENDPOINT = 'https://s.jina.ai/';
  const JINA_READER_ENDPOINT = 'https://r.jina.ai/';
  const PAGE_FETCH_CONCURRENCY = 3;
  const HISTORY_LIMIT = 50; // unpinned entries kept
  const HISTORY_DB = { name: 'llm-search', store: 'history' };
  const IS_MAC = /Mac|iPhone|iPad|iPod/.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent);
  const JINA_KEY_URL = 'https://jina.ai/api-dashboard';
  const REQUEST_TIMEOUT_MS = 60000;
  const SPLIT_DEFAULT = 42;
  const SPLIT_MIN = 20;
  const SPLIT_MAX = 80;
  const NARROW_MEDIA_QUERY = '(max-width: 900px)';
  const FIND_DEBOUNCE_MS = 150;
  const FIND_MAX_MATCHES = 1000;
  const ERROR_DETAIL_MAX_CHARS = 300;
  const LINK_RUN_MIN = 4; // this many link-only lines in a row counts as navigation

  // Allowed stored values for output settings (the full option lists live in section 9).
  const BUDGET_PRESETS_STATE = [4000, 8000, 16000, 32000, 64000, 128000, 200000, 1000000];
  const CAP_PRESETS_STATE = [0, 250, 500, 1000, 2000, 4000, 8000];

  const SAMPLE_NOTICE =
    'Illustrative sample. The links go to real pages, but the page text is a short summary written for this demo, ' +
    'with typical web-page clutter added so you can see the cleanup at work. This is not live search output.';

  // ---------------------------------------------------------------------------
  // 1. Illustrative samples, in the same shape as a parsed Jina response.
  //    Capture real responses with LLMSearchDev.exportFixture() (see README).
  // ---------------------------------------------------------------------------
  const SAMPLES = [
    {
      id: 'mcp',
      label: 'Model Context Protocol basics',
      query: 'What is the Model Context Protocol and how does it work?',
      sources: [
        {
          title: 'Introducing the Model Context Protocol',
          url: 'https://www.anthropic.com/news/model-context-protocol',
          date: '2024-11-25',
          description: "Anthropic's announcement of MCP, an open standard for connecting AI assistants to the systems that hold their data.",
          content: `[Skip to main content](https://example.com/#main)

* [Home](https://example.com/)
* [Research](https://example.com/research)
* [News](https://example.com/news)
* [Company](https://example.com/company)
* [Careers](https://example.com/careers)

# Introducing the Model Context Protocol

![Abstract illustration of connected nodes](https://example.com/images/mcp-hero.png)

Anthropic announced the Model Context Protocol (MCP) in November 2024 as an open standard for linking AI assistants to the places their data lives, such as content repositories, business tools and development environments.

The problem it targets is fragmentation: each new data source has needed its own custom integration, which makes connected systems hard to scale. MCP replaces those one-off connectors with a single protocol.

## How it is organised

Developers can either expose their data through MCP servers or build AI applications, known as MCP clients, that connect to those servers.

The launch included the specification and SDKs, local MCP server support in the Claude desktop apps, and an open-source repository of pre-built servers for systems such as Google Drive, Slack, GitHub, Git, Postgres and Puppeteer.

Share this:
[Share on X](https://example.com/share/x) [Share on LinkedIn](https://example.com/share/linkedin)

Developers can either expose their data through MCP servers or build AI applications, known as MCP clients, that connect to those servers.
`,
        },
        {
          title: 'Model Context Protocol',
          url: 'https://modelcontextprotocol.io/',
          date: null,
          description: 'Official documentation and specification for the Model Context Protocol.',
          content: `* [Documentation](https://example.com/docs)
* [Specification](https://example.com/spec)
* [Community](https://example.com/community)
* [GitHub](https://example.com/github)

# What is MCP?

MCP is an open protocol that standardises how applications provide context to large language models. The documentation compares it to a USB-C port: one standard connector instead of a different cable for every device.

## Architecture

MCP uses a client-server design with three roles:

* **Host**: the AI application the user works in, such as a chat app or an IDE.
* **Client**: a connector inside the host that keeps a one-to-one connection with a single server.
* **Server**: a program that exposes specific capabilities, either locally or over the network.

## What servers can offer

* **Tools**: functions the model can call to take actions, normally with the user's approval.
* **Resources**: data such as files or database records that give the model context.
* **Prompts**: reusable templates for common tasks.

## Messages and transports

All messages use JSON-RPC 2.0. Local servers usually talk to clients over standard input and output (stdio); remote servers use Streamable HTTP.

Was this page helpful?
`,
        },
        {
          title: 'modelcontextprotocol/servers',
          url: 'https://github.com/modelcontextprotocol/servers',
          date: null,
          description: 'Reference implementations of MCP servers, with pointers to servers built by the wider community.',
          content: `[Skip to content](https://example.com/#start-of-content)

## Navigation Menu

* [Code](https://example.com/code)
* [Issues](https://example.com/issues)
* [Pull requests](https://example.com/pulls)
* [Actions](https://example.com/actions)
* [Security](https://example.com/security)

# Model Context Protocol servers

This repository collects reference implementations of MCP servers. They are meant to show how MCP features and the official SDKs work, rather than to be run unchanged in production.

Most of the reference servers are written with the TypeScript and Python SDKs. The project also points readers to servers built and maintained by companies and the wider community.

## Getting started

Each server has its own README that explains its tools and how to configure it in an MCP client.

##

![Repository banner](https://example.com/images/banner.png)
`,
        },
      ],
    },
    {
      id: 'core-web-vitals',
      label: 'Core Web Vitals thresholds',
      query: 'Core Web Vitals thresholds for LCP, INP and CLS',
      sources: [
        {
          title: 'Web Vitals',
          url: 'https://web.dev/articles/vitals',
          date: null,
          description: "Overview of Google's Web Vitals initiative and the three Core Web Vitals.",
          content: `[Skip to main content](https://example.com/#main-content)

* [Home](https://example.com/)
* [Articles](https://example.com/articles)
* [Learn](https://example.com/learn)
* [Explore](https://example.com/explore)
* [Blog](https://example.com/blog)

# Web Vitals

Web Vitals is a Google initiative that gives unified guidance on the signals that matter for a good user experience on the web. Core Web Vitals are the subset that applies to every web page, and each one covers a different part of the experience:

| Metric | What it measures | Good |
| --- | --- | --- |
| Largest Contentful Paint (LCP) | Loading | 2.5 seconds or less |
| Interaction to Next Paint (INP) | Responsiveness | 200 milliseconds or less |
| Cumulative Layout Shift (CLS) | Visual stability | 0.1 or less |

To check whether you meet these targets, measure the 75th percentile of page loads, segmented across mobile and desktop devices.

![Thresholds chart](https://example.com/images/vitals-thresholds.svg)

We use cookies to analyse traffic and improve your experience.
[Accept](https://example.com/cookies/accept) [Decline](https://example.com/cookies/decline)
`,
        },
        {
          title: 'Interaction to Next Paint (INP)',
          url: 'https://web.dev/articles/inp',
          date: null,
          description: 'How INP measures responsiveness, and the thresholds for good and poor scores.',
          content: `# Interaction to Next Paint (INP)

INP assesses a page's overall responsiveness by observing the latency of clicks, taps and key presses throughout a visit. The reported value is close to the longest interaction observed, ignoring outliers.

* **Good**: 200 milliseconds or less
* **Needs improvement**: more than 200 and up to 500 milliseconds
* **Poor**: more than 500 milliseconds

INP replaced First Input Delay (FID) as a Core Web Vital in March 2024. FID only measured the delay before the first interaction was handled; INP covers every interaction and the time until the next frame is painted.

INP replaced First Input Delay (FID) as a Core Web Vital in March 2024. FID only measured the delay before the first interaction was handled; INP covers every interaction and the time until the next frame is painted.

Back to top
`,
        },
        {
          title: 'Cumulative Layout Shift (CLS)',
          url: 'https://web.dev/articles/cls',
          date: null,
          description: 'How CLS measures unexpected layout shifts and what counts as a good score.',
          content: `# Cumulative Layout Shift (CLS)

CLS measures visual stability: how much visible content moves unexpectedly while someone uses the page. It is based on the largest burst of layout shift scores that happens during the page's lifetime.

* **Good**: 0.1 or less
* **Needs improvement**: more than 0.1 and up to 0.25
* **Poor**: more than 0.25

Common causes include images and embeds without set dimensions, content injected above existing content, and web fonts that change text size after loading.

## Related reading

* [Optimize CLS](https://example.com/optimize-cls)
* [Debug layout shifts](https://example.com/debug-layout-shifts)
* [Layout Instability API](https://example.com/layout-instability)
* [Web Vitals](https://example.com/vitals)
`,
        },
      ],
    },
    {
      id: 'rust-wasm',
      label: 'Rust to WebAssembly',
      query: 'How to compile Rust to WebAssembly for the browser',
      sources: [
        {
          title: 'Compiling from Rust to WebAssembly',
          url: 'https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Rust_to_Wasm',
          date: null,
          description: 'MDN tutorial: build a Rust library into a WebAssembly package with wasm-pack and call it from JavaScript.',
          content: `[Skip to main content](https://example.com/#content)
[Skip to search](https://example.com/#search)

# Compiling from Rust to WebAssembly

This tutorial compiles a small Rust library to WebAssembly and uses it from an existing web page.

## Tools

* **wasm-pack** builds the Rust code into a package containing only WebAssembly and JavaScript, so people using the package don't need Rust installed.
* **wasm-bindgen**, which wasm-pack uses, bridges JavaScript and Rust types. For example, it lets JavaScript call a Rust API with a string, or lets a Rust function catch a JavaScript exception.

## Build

Set the crate type to \`cdylib\` in \`Cargo.toml\`, mark the functions you want to export with \`#[wasm_bindgen]\`, then run:

\`\`\`bash
wasm-pack build --target web
\`\`\`

The \`--target web\` option produces a package that a page can load directly as an ES module, without a bundler.

\`\`\`rust
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn greet(name: &str) -> String {
    format!("Hello, {}!", name)
}
\`\`\`
`,
        },
        {
          title: 'WebAssembly',
          url: 'https://webassembly.org/',
          date: null,
          description: 'Home of the WebAssembly standard: a portable binary format and compilation target.',
          content: `* [Overview](https://example.com/)
* [Getting started](https://example.com/getting-started)
* [Specifications](https://example.com/specs)
* [Feature status](https://example.com/features)
* [Community](https://example.com/community)

# WebAssembly

WebAssembly (Wasm) is a binary instruction format that targets a stack-based virtual machine. It serves as a portable compilation target, letting code written in languages such as C, C++ and Rust run on the web, both in browsers and on servers.

The project's stated goals:

* **Efficient and fast**: a compact binary format that runs at near-native speed on common hardware.
* **Safe**: code runs in a memory-safe, sandboxed environment and, on the web, follows the browser's same-origin and permission rules.
* **Open and debuggable**: a text format exists so modules can be read and debugged by hand.
* **Part of the open web platform**: it works alongside JavaScript and can call in and out of it.

The WebAssembly Core Specification became a W3C Recommendation in December 2019.

![WebAssembly logo](https://example.com/images/wasm-logo.svg)
`,
        },
        {
          title: 'Rust and WebAssembly',
          url: 'https://rustwasm.github.io/book/',
          date: null,
          description: 'Tutorial and reference book from the Rust and WebAssembly working group.',
          content: `# Rust and WebAssembly

The book is aimed at anyone who wants to compile Rust to WebAssembly to get fast, reliable code on the web. It assumes some Rust and some familiarity with JavaScript, HTML and CSS.

## Setup

* The standard Rust toolchain (rustup, rustc and cargo), plus the \`wasm32-unknown-unknown\` compilation target, added with rustup.
* \`wasm-pack\`, for building, testing and publishing Rust-generated WebAssembly.
* \`cargo-generate\`, for starting a new project from a template.
* \`npm\`, for the JavaScript side.

## How the build works

The Rust sources are compiled into a \`.wasm\` binary with cargo, then \`wasm-bindgen\` generates the JavaScript API for using it from a web page.

WebAssembly code cannot touch the DOM directly. Calls to browser APIs go through JavaScript, and the glue code that wasm-bindgen generates handles this for you.

Back to top
`,
        },
      ],
    },
  ];

  function findSampleByQuery(query) {
    const q = query.trim().toLowerCase();
    return SAMPLES.find((s) => s.query.toLowerCase() === q || s.id === q) || null;
  }

  // ---------------------------------------------------------------------------
  // 2. Storage helpers (namespace llm-search:*)
  // ---------------------------------------------------------------------------
  const STORAGE_PREFIX = 'llm-search';

  function getStore(kind) {
    try {
      return kind === 'session' ? window.sessionStorage : window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function readStored(key, kind = 'local') {
    const store = getStore(kind);
    if (!store) return null;
    try {
      return store.getItem(`${STORAGE_PREFIX}:${key}`);
    } catch (e) {
      return null;
    }
  }

  function writeStored(key, value, kind = 'local') {
    const store = getStore(kind);
    if (!store) return;
    try {
      if (value === null || value === undefined || value === '') {
        store.removeItem(`${STORAGE_PREFIX}:${key}`);
      } else {
        store.setItem(`${STORAGE_PREFIX}:${key}`, value);
      }
    } catch (e) {
      // Quota exceeded or storage disabled: settings just won't persist.
    }
  }

  function clearAllStored() {
    ['local', 'session'].forEach((kind) => {
      const store = getStore(kind);
      if (!store) return;
      try {
        const keys = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k && k.startsWith(`${STORAGE_PREFIX}:`)) keys.push(k);
        }
        keys.forEach((k) => store.removeItem(k));
      } catch (e) {
        // ignore
      }
    });
  }

  function loadApiKey() {
    let remembered = readStored('apiKey', 'local');
    if (remembered) {
      remembered = String(remembered).trim();
      if (remembered === 'null' || remembered === 'undefined') remembered = '';
    }
    if (remembered) return { key: remembered, remember: true };
    let session = readStored('apiKey', 'session') || '';
    if (session) {
      session = String(session).trim();
      if (session === 'null' || session === 'undefined') session = '';
    }
    return { key: session, remember: false };
  }

  function persistApiKey() {
    const key = state.apiKey.trim();
    if (state.rememberKey) {
      writeStored('apiKey', key, 'local');
      writeStored('apiKey', null, 'session');
    } else {
      writeStored('apiKey', key, 'session');
      writeStored('apiKey', null, 'local');
    }
  }

  function clampSplit(value) {
    if (!Number.isFinite(value)) return SPLIT_DEFAULT;
    return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, value));
  }

  // ---------------------------------------------------------------------------
  // 3. Application state
  // ---------------------------------------------------------------------------
  const storedKey = loadApiKey();
  const narrowMql = window.matchMedia(NARROW_MEDIA_QUERY);
  const reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    query: readStored('query') || '',
    site: readStored('site') || '',
    noCache: readStored('noCache') === 'true',
    apiKey: storedKey.key,
    rememberKey: storedKey.remember,
    serverDemo: {
      checked: false,
      hasServerKey: true,
      remaining: 5,
      totalAllowed: 5,
    },
    splitPercent: clampSplit(parseFloat(readStored('splitPercent'))),
    cleanup: readStored('cleanup') !== 'false', // on unless turned off

    // Output settings (Phase 3)
    format: ['markdown', 'xml', 'json'].includes(readStored('format')) ? readStored('format') : 'markdown',
    budget: BUDGET_PRESETS_STATE.includes(Number(readStored('budget'))) ? Number(readStored('budget')) : 32000,
    cap: CAP_PRESETS_STATE.includes(Number(readStored('cap'))) ? Number(readStored('cap')) : 0,
    instructionsOn: readStored('instructionsOn') === 'true',
    instructionsText: readStored('instructions') || null, // filled with the default preset at init

    // Phase 4
    quickSearch: readStored('quickSearch') === 'true',
    saveHistory: readStored('saveHistory') !== 'false', // on unless turned off
    singleKeyShortcuts: readStored('singleKeyShortcuts') !== 'false',
    pageFetch: { controller: null, queue: [], active: 0, total: 0, done: 0 },
    history: { db: null, available: null, entries: [], selected: new Set(), filter: '' },

    isNarrow: narrowMql.matches,
    viewMode: 'split',
    mobileTab: 'input',
    outputView: 'sources', // 'sources' | 'output'

    isLoading: false,
    error: null,

    // The current result: { query, label, isSample, fetchedAt, billedTokens, sources: Source[] }
    result: null,
    included: new Set(), // source numbers included in Copy / Export
    openSources: new Set(), // source numbers whose content is expanded
    output: '', // text for Copy / Export / Output view, in the chosen format
    outputTokens: 0,
    cleanCache: new Map(), // n -> { text, removedChars }
    fragmentCache: new Map(), // `${n}:${clean}` -> DocumentFragment

    find: { term: '', marks: [], index: 0, capped: false },
    request: { id: 0, controller: null, startedAt: 0, elapsedTimer: null },
  };

  // ---------------------------------------------------------------------------
  // 4. DOM element references
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  let el = {};

  function bindElements() {
    el = {
      btnViewSplit: $('btn-view-split'),
      btnViewInput: $('btn-view-input'),
      btnViewOutput: $('btn-view-output'),
      headerStatsText: $('header-stats-text'),
      statusToast: $('status-toast'),
      statusText: $('status-text'),
      srAnnouncer: $('sr-announcer'),
      btnOpenPrivacy: $('btn-open-privacy'),
      btnOpenHistory: $('btn-open-history'),
      btnOpenShortcuts: $('btn-open-shortcuts'),
      btnCopyLink: $('btn-copy-link'),
      siteError: $('site-error'),
      checkQuickSearch: $('check-quick-search'),
      loadingTitle: $('loading-title'),
      loadingSubtitle: $('loading-subtitle'),
      btnFetchAll: $('btn-fetch-all'),
      fetchProgress: $('fetch-progress'),
      modalHistory: $('modal-history'),
      btnCloseHistory: $('btn-close-history'),
      btnDismissHistory: $('btn-dismiss-history'),
      inputHistoryFilter: $('input-history-filter'),
      checkSaveHistory: $('check-save-history'),
      historyStatus: $('history-status'),
      historyList: $('history-list'),
      btnCombineHistory: $('btn-combine-history'),
      btnClearHistory: $('btn-clear-history'),
      modalShortcuts: $('modal-shortcuts'),
      btnCloseShortcuts: $('btn-close-shortcuts'),
      btnDismissShortcuts: $('btn-dismiss-shortcuts'),
      checkSingleKey: $('check-single-key'),

      workspace: $('workspace'),
      panelInput: $('panel-input'),
      panelOutput: $('panel-output'),
      splitResizer: $('split-resizer'),

      inputQuery: $('input-query'),
      queryCharCount: $('query-char-count'),
      btnPaste: $('btn-paste'),
      selectSamples: $('select-samples'),
      btnClearQuery: $('btn-clear-query'),
      quotaBadge: $('quota-badge'),
      quotaText: $('quota-text'),
      btnExecuteSearch: $('btn-execute-search'),
      btnSearchText: $('btn-search-text'),
      searchSpinner: $('search-spinner'),
      searchIcon: $('search-icon'),

      btnToggleAdvanced: $('btn-toggle-advanced'),
      advancedContent: $('advanced-content'),
      inputApiKey: $('input-api-key'),
      checkRememberKey: $('check-remember-key'),
      btnPurgeKey: $('btn-purge-key'),
      inputSite: $('input-site'),
      checkNoCache: $('check-no-cache'),

      alertError: $('alert-error'),
      alertErrorTitle: $('alert-error-title'),
      alertErrorMessage: $('alert-error-message'),
      alertErrorDetail: $('alert-error-detail'),
      alertErrorActions: $('alert-error-actions'),

      outputContainer: $('output-container'),
      stateEmpty: $('state-empty'),
      sampleChips: $('sample-chips'),
      stateLoading: $('state-loading'),
      loadingElapsed: $('loading-elapsed'),
      btnCancelLoading: $('btn-cancel-loading'),
      stateResults: $('state-results'),

      // Results: summary, sources list, Output view
      sampleBanner: $('sample-banner'),
      renderNotice: $('render-notice'),
      summaryLine: $('summary-line'),
      summarySub: $('summary-sub'),
      checkCleanup: $('check-cleanup'),
      meterTrack: $('meter-track'),
      meterFill: $('meter-fill'),
      meterText: $('meter-text'),
      btnFormatMarkdown: $('btn-format-markdown'),
      btnFormatXml: $('btn-format-xml'),
      btnFormatJson: $('btn-format-json'),
      selectBudget: $('select-budget'),
      selectCap: $('select-cap'),
      btnFitBudget: $('btn-fit-budget'),
      checkInstructions: $('check-instructions'),
      btnEditInstructions: $('btn-edit-instructions'),
      instructionsEditor: $('instructions-editor'),
      inputInstructions: $('input-instructions'),
      selectInstructionsPreset: $('select-instructions-preset'),
      btnToggleAllSources: $('btn-toggle-all-sources'),
      sourcesList: $('sources-list'),
      rawOutput: $('raw-output'),
      btnRenderPreview: $('btn-render-preview'),
      btnRenderRaw: $('btn-render-raw'),
      btnCopyResults: $('btn-copy-results'),
      btnExportMarkdown: $('btn-export-markdown'),
      btnClearResults: $('btn-clear-results'),

      docSearchContainer: $('doc-search-container'),
      inputDocSearch: $('input-doc-search'),
      docSearchCount: $('doc-search-count'),
      btnMatchPrev: $('btn-match-prev'),
      btnMatchNext: $('btn-match-next'),

      footerActiveQuery: $('footer-active-query'),
      footerStats: $('footer-stats'),

      modalPrivacy: $('modal-privacy'),
      btnClosePrivacy: $('btn-close-privacy'),
      btnDismissPrivacy: $('btn-dismiss-privacy'),
      btnClearAllData: $('btn-clear-all-data'),
    };
  }

  function checkElements() {
    const missing = Object.keys(el).filter((name) => !el[name]);
    if (missing.length) console.error(`[LLM Search] Missing DOM elements: ${missing.join(', ')}`);
    return missing.length === 0;
  }

  // ---------------------------------------------------------------------------
  // 5. Announcements & toasts
  // ---------------------------------------------------------------------------
  let toastTimeout = null;

  function announce(message) {
    el.srAnnouncer.textContent = '';
    window.requestAnimationFrame(() => {
      el.srAnnouncer.textContent = message;
    });
  }

  function showToast(message, tone = 'ok') {
    clearTimeout(toastTimeout);
    el.statusText.textContent = message;
    el.statusToast.classList.remove('hidden', 'error-tone');
    if (tone === 'error') el.statusToast.classList.add('error-tone');
    else announce(message);
    toastTimeout = setTimeout(() => el.statusToast.classList.add('hidden'), tone === 'error' ? 5000 : 2500);
  }

  // ---------------------------------------------------------------------------
  // 6. Small text helpers
  // ---------------------------------------------------------------------------
  function estimateTokens(text) {
    return Math.round((text || '').length / 4); // rough; Jina's own counts are shown where available
  }

  function formatTokensShort(n) {
    if (n < 1000) return `${n}`;
    return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`;
  }

  function formatTokensRounded(n) {
    return (n < 1000 ? n : Math.round(n / 100) * 100).toLocaleString();
  }

  function oneLine(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function truncate(text, max) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  function isHttpUrl(value) {
    return /^https?:\/\//i.test(value || '');
  }

  function domainOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch (e) {
      return '';
    }
  }

  // A query that is a single http(s) address is read with Jina Reader instead of searched.
  function asReadableUrl(text) {
    const t = (text || '').trim();
    if (!/^https?:\/\/\S+$/i.test(t)) return null;
    try {
      const u = new URL(t);
      return u.hostname.includes('.') || u.hostname === 'localhost' ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;

  // "https://www.arxiv.org/abs/123, github.com" -> { sites: ['www.arxiv.org', 'github.com'], invalid: [] }
  function parseSites(input) {
    const sites = [];
    const invalid = [];
    (input || '').split(/[\s,;]+/).filter(Boolean).forEach((raw) => {
      let host = raw.trim().replace(/^site:/i, '');
      try {
        if (/^[a-z][a-z0-9+.-]*:\/\//i.test(host)) host = new URL(host).hostname;
      } catch (e) {
        invalid.push(raw);
        return;
      }
      host = host.split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();
      if (HOSTNAME_RE.test(host)) {
        if (!sites.includes(host)) sites.push(host);
      } else {
        invalid.push(raw);
      }
    });
    return { sites, invalid };
  }

  function parseDate(value) {
    if (!value) return null;
    const t = Date.parse(value);
    return Number.isNaN(t) ? null : new Date(t);
  }

  // For the UI, in the reader's locale
  function formatDateForDisplay(value) {
    const d = parseDate(value);
    if (!d) return truncate(oneLine(value), 40);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // For the Markdown sent to an LLM: unambiguous ISO date
  function formatDateForMarkdown(value) {
    const d = parseDate(value);
    return d ? d.toISOString().slice(0, 10) : oneLine(value);
  }

  function formatUtc(iso) {
    const d = parseDate(iso);
    return d ? `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
  }

  // ---------------------------------------------------------------------------
  // 7. Source model and response parsing
  // ---------------------------------------------------------------------------
  /**
   * @typedef {Object} Source
   * @property {number} n            citation number, 1-based, stable for the result
   * @property {string} title
   * @property {string} url          http(s) only, else ''
   * @property {string} domain
   * @property {string|null} date    as returned by Jina
   * @property {string} description
   * @property {string} content      Markdown as returned by Jina
   * @property {number|null} billedTokens  Jina's usage.tokens for this result
   */
  function makeSource(n, raw) {
    const url = isHttpUrl(raw.url) ? String(raw.url).trim() : '';
    const domain = domainOf(url);
    const title = oneLine(raw.title) || domain || `Result ${n}`;
    const billed = raw.usage && Number.isFinite(Number(raw.usage.tokens)) ? Number(raw.usage.tokens) : null;
    return {
      n,
      title,
      url,
      domain,
      date: raw.date ? String(raw.date).trim() : null,
      description: oneLine(raw.description),
      content: typeof raw.content === 'string' ? raw.content : '',
      billedTokens: billed,
      // 'loaded' | 'empty' (no content yet, e.g. after a quick search) | 'loading' | 'error'
      fetchState: typeof raw.content === 'string' && raw.content.trim() ? 'loaded' : 'empty',
      fetchError: '',
    };
  }

  // JSON mode: { code, status, data: [{ title, url, description, content, usage: { tokens } }], meta? }
  function sourcesFromJinaJson(json) {
    if (json && Number(json.code) >= 400) {
      throw errorFromResponse(Number(json.code), oneLine(json.readableMessage || json.message || ''), null);
    }
    const items = Array.isArray(json && json.data) ? json.data : json && json.data ? [json.data] : null;
    if (!items) return null;

    const sources = items
      .filter((item) => item && (item.url || item.content || item.title))
      .map((item, i) =>
        makeSource(i + 1, {
          title: item.title,
          url: item.url,
          description: item.description,
          // The date field isn't documented for search, so accept the likely names.
          date: item.date || item.publishedTime || item.published_time || item.timestamp || null,
          content: item.content || item.text || '',
          usage: item.usage,
        })
      );

    const metaTokens = json.meta && json.meta.usage && Number(json.meta.usage.tokens);
    const topTokens = json.usage && Number(json.usage.tokens);
    const summed = sources.reduce((sum, s) => sum + (s.billedTokens || 0), 0);
    const billedTokens = Number.isFinite(metaTokens) && metaTokens > 0 ? metaTokens
      : Number.isFinite(topTokens) && topTokens > 0 ? topTokens
      : summed > 0 ? summed : null;

    return { sources, billedTokens };
  }

  // Text mode: "[1] Title: …", "[1] URL Source: …", "[1] Markdown Content:" followed by the page.
  const TEXT_FIELD_RE = /^\[(\d+)\]\s+(Title|URL Source|Description|Published Time|Date|Markdown Content|Content):\s?(.*)$/;

  function sourcesFromJinaText(text) {
    const byIndex = new Map();
    let current = null;
    let inContent = false;

    text.replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
      const m = TEXT_FIELD_RE.exec(line);
      // Inside page content, only a field line for a *different* result starts a new block.
      if (m && (!inContent || Number(m[1]) !== current.idx)) {
        const idx = Number(m[1]);
        current = byIndex.get(idx) || { idx, title: '', url: '', description: '', date: null, lines: [] };
        byIndex.set(idx, current);
        inContent = false;
        const value = m[3];
        switch (m[2]) {
          case 'Title': current.title = value; break;
          case 'URL Source': current.url = value; break;
          case 'Description': current.description = value; break;
          case 'Published Time':
          case 'Date': current.date = value; break;
          default:
            inContent = true;
            if (value) current.lines.push(value);
        }
        return;
      }
      if (inContent && current) current.lines.push(line);
    });

    if (!byIndex.size) return null;
    return [...byIndex.values()]
      .sort((a, b) => a.idx - b.idx)
      .map((r, i) => makeSource(i + 1, { ...r, content: r.lines.join('\n').trim() }));
  }

  function parseSearchResponse(body, query) {
    const trimmed = body.trim();
    if (!trimmed) {
      throw new SearchError('empty', 'Jina returned an empty response. Try rephrasing the query or removing the site filter.');
    }

    let parsed = null;
    if (trimmed.startsWith('{')) {
      try {
        parsed = sourcesFromJinaJson(JSON.parse(trimmed));
      } catch (e) {
        if (e instanceof SearchError) throw e;
        parsed = null; // not valid JSON after all; fall through to text parsing
      }
    }
    if (!parsed) {
      const sources = sourcesFromJinaText(body);
      parsed = sources ? { sources, billedTokens: null } : null;
    }
    if (!parsed) {
      // Unknown format: keep everything as a single source rather than losing it.
      parsed = { sources: [makeSource(1, { title: query, content: body })], billedTokens: null };
    }
    if (!parsed.sources.length) {
      throw new SearchError('empty', 'Jina found no results for this query. Try different wording or remove the site filter.');
    }
    return parsed;
  }

  // ---------------------------------------------------------------------------
  // 8. Cleanup: remove page clutter that costs tokens and adds nothing for an LLM.
  //    Line-based and code-fence aware: nothing inside ``` or ~~~ blocks is touched.
  // ---------------------------------------------------------------------------
  const URL_PART = String.raw`\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)`;
  const LINKED_IMAGE_RE = new RegExp(String.raw`\[\s*!\[[^\]]*\]` + URL_PART + String.raw`\s*\]` + URL_PART, 'g');
  const IMAGE_RE = new RegExp(String.raw`!\[[^\]]*\]` + URL_PART, 'g');
  const LINK_RE = new RegExp(String.raw`\[([^\]]*)\]` + URL_PART, 'g');
  const HEADING_RE = /^(#{1,6})(?:\s+|$)(.*)$/;

  const BOILERPLATE_RES = [
    /^skip to (main )?(content|search|navigation)$/i,
    /^toggle (navigation|menu)$/i,
    /^(main )?menu$/i,
    /^close( menu)?$/i,
    /^back to top$/i,
    /^share( this)?:?$/i,
    /^(sign|log) ?in$/i,
    /^sign up$/i,
    /^subscribe$/i,
    /^was this (page|article) helpful\??$/i,
    /^(accept|reject|decline)( all)?( cookies)?$/i,
    /^cookie (settings|preferences)$/i,
    /^(we|this (site|website)) uses? cookies\b.{0,200}$/i,
  ];

  function visibleText(line) {
    return line
      .replace(LINKED_IMAGE_RE, '')
      .replace(IMAGE_RE, '')
      .replace(LINK_RE, '$1')
      .replace(/^\s*(?:>\s*)*/, '')
      .replace(/^\s*(?:[*+-]|\d+[.)])\s+/, '')
      .replace(/^#{1,6}\s*/, '')
      .replace(/[*_`~]/g, '')
      .trim();
  }

  function linkCount(line) {
    const withoutImages = line.replace(LINKED_IMAGE_RE, '').replace(IMAGE_RE, '');
    return (withoutImages.match(LINK_RE) || []).length;
  }

  // True when a line is nothing but links (plus list markers / separators).
  function isLinkOnly(line) {
    if (linkCount(line) === 0) return false;
    const rest = line
      .replace(LINKED_IMAGE_RE, '')
      .replace(IMAGE_RE, '')
      .replace(LINK_RE, '')
      .replace(/^\s*(?:[*+-]|\d+[.)])\s+/, '')
      .replace(/[|•·,/\\>–—*+\-\s]/g, '');
    return rest.replace(/[^\p{L}\p{N}]/gu, '').length < 3;
  }

  // "Home | About | Contact" style lines: several links, separators, almost no other text.
  function isNavLine(line) {
    if (linkCount(line) < 2) return false;
    const rest = line.replace(LINKED_IMAGE_RE, '').replace(IMAGE_RE, '').replace(LINK_RE, '');
    if (!/[|•·]/.test(rest)) return false;
    return rest.replace(/[^\p{L}\p{N}]/gu, '').length <= 15;
  }

  function isTableRow(line) {
    return line.trim().startsWith('|');
  }

  function cleanContent(raw) {
    const input = (raw || '').replace(/\r\n?/g, '\n');
    const lines = input.split('\n');

    // Pass 1: mark code lines and strip images from prose lines.
    let fence = null;
    const rows = lines.map((line) => {
      const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
        return { line, code: true };
      }
      if (fenceMatch) {
        fence = fenceMatch[1];
        return { line, code: true };
      }
      const stripped = line.replace(LINKED_IMAGE_RE, '').replace(IMAGE_RE, '').replace(/\s+$/, '');
      return { line: stripped, code: false };
    });

    // Pass 2: boilerplate, link-heavy lines, repeated lines.
    const seen = new Set();
    rows.forEach((row) => {
      if (row.code || row.remove) return;
      const text = visibleText(row.line);
      if (!row.line.trim()) return;
      if (!text && !HEADING_RE.test(row.line.trim())) {
        row.remove = true; // nothing left once images and markup are gone
        return;
      }
      if (BOILERPLATE_RES.some((re) => re.test(text))) {
        row.remove = true;
        return;
      }
      // Tables are content even when every cell is a link, so link rules skip them.
      row.linkOnly = !isTableRow(row.line) && isLinkOnly(row.line);
      if (!isTableRow(row.line) && ((row.linkOnly && linkCount(row.line) >= 2) || isNavLine(row.line))) {
        row.remove = true; // e.g. "Home | About | Contact" or share buttons on one line
        return;
      }
      if (text.length >= 20 && !isTableRow(row.line) && !HEADING_RE.test(row.line.trim())) {
        const key = text.toLowerCase();
        if (seen.has(key)) row.remove = true;
        else seen.add(key);
      }
    });

    // Pass 3: runs of link-only lines (navigation menus, "related" lists). Blank lines may sit between them.
    let run = [];
    const flushRun = () => {
      if (run.length >= LINK_RUN_MIN) run.forEach((row) => { row.remove = true; });
      run = [];
    };
    rows.forEach((row) => {
      if (row.code) return flushRun();
      if (row.remove) return;
      if (!row.line.trim()) return;
      if (row.linkOnly) run.push(row);
      else flushRun();
    });
    flushRun();

    // Pass 4: headings with no text, or with no content before the next heading of the same or higher level.
    const kept = rows.filter((row) => !row.remove);
    for (let i = 0; i < kept.length; i++) {
      const row = kept[i];
      if (row.code) continue;
      const h = HEADING_RE.exec(row.line.trim());
      if (!h) continue;
      if (!visibleText(row.line)) {
        row.remove = true;
        continue;
      }
      const level = h[1].length;
      let j = i + 1;
      while (j < kept.length && !kept[j].code && (!kept[j].line.trim() || kept[j].remove)) j++;
      if (j >= kept.length) {
        row.remove = true;
        continue;
      }
      if (!kept[j].code) {
        const next = HEADING_RE.exec(kept[j].line.trim());
        if (next && next[1].length <= level) row.remove = true;
      }
    }

    // Pass 5: rebuild, collapsing runs of blank lines outside code.
    const out = [];
    kept.forEach((row) => {
      if (row.remove) return;
      if (!row.code && !row.line.trim()) {
        if (out.length && out[out.length - 1] !== '') out.push('');
        return;
      }
      out.push(row.line);
    });
    const text = out.join('\n').trim();
    return { text, removedChars: Math.max(0, input.trim().length - text.length) };
  }

  function cleanedSource(source) {
    if (!state.cleanCache.has(source.n)) state.cleanCache.set(source.n, cleanContent(source.content));
    return state.cleanCache.get(source.n);
  }

  function sourceText(source) {
    return state.cleanup ? cleanedSource(source).text : source.content.trim();
  }

  // ---------------------------------------------------------------------------
  // 9. Output builder: Markdown, XML tags or JSON, with per-source limits and
  //    optional instructions. Copy, Export and the Output view all use this.
  // ---------------------------------------------------------------------------
  const FORMATS = {
    markdown: { label: 'Markdown', ext: 'md', mime: 'text/markdown;charset=utf-8' },
    // Page text goes in unescaped so code stays readable for a model, which means the
    // result isn't strictly valid XML; .txt avoids pretending otherwise.
    xml: { label: 'XML tags', ext: 'txt', mime: 'text/plain;charset=utf-8' },
    json: { label: 'JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
  };

  const BUDGET_PRESETS = BUDGET_PRESETS_STATE;
  const CAP_PRESETS = CAP_PRESETS_STATE.filter(Boolean); // tokens per source; 0 = no limit

  const INSTRUCTION_PRESETS = {
    answer: {
      label: 'Answer with citations',
      text: 'Using only the sources above, answer this question: {query}\n\n' +
        'Cite the sources you rely on by number in square brackets, for example [1] or [2][3]. ' +
        "If the sources don't answer the question, say so rather than guessing. If sources disagree, point out where.",
    },
    quotes: {
      label: 'Quote first, then answer',
      text: 'Question: {query}\n\n' +
        'First, find the passages in the sources above that are relevant to the question and copy them word for word into <quotes> tags, ' +
        'each followed by its source number, for example [2]. Then answer the question using only those quotes, citing source numbers. ' +
        "If no passages are relevant, say that the sources don't answer the question.",
    },
    summary: {
      label: 'Summarise the sources',
      text: 'Summarise what the sources above say about: {query}\n\n' +
        'Group the points by theme rather than by source, cite source numbers in square brackets for each point, ' +
        'and note any places where the sources disagree or where information looks out of date.',
    },
  };

  // Each page's own headings are pushed down so they nest under the source heading.
  function demoteHeadings(text, by) {
    let fence = null;
    return text
      .split('\n')
      .map((line) => {
        const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
        if (fence) {
          if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
          return line;
        }
        if (fenceMatch) {
          fence = fenceMatch[1];
          return line;
        }
        return line.replace(/^(#{1,6})(?=\s)/, (hashes) => '#'.repeat(Math.min(6, hashes.length + by)));
      })
      .join('\n');
  }

  // Returns the fence marker if `text` ends inside an unclosed code block.
  function openFenceAt(text) {
    let fence = null;
    text.split('\n').forEach((line) => {
      const m = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (!m) return;
      if (!fence) fence = m[1];
      else if (m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
    });
    return fence;
  }

  // Cut text to about maxTokens, preferring a paragraph, then a line, then a word boundary.
  function truncateToTokens(text, maxTokens) {
    if (!maxTokens) return { text, truncated: false, omittedTokens: 0 };
    const maxChars = maxTokens * 4;
    if (text.length <= maxChars) return { text, truncated: false, omittedTokens: 0 };
    const floor = maxChars * 0.5;
    let cut = text.lastIndexOf('\n\n', maxChars);
    if (cut < floor) cut = text.lastIndexOf('\n', maxChars);
    if (cut < floor) {
      const space = text.lastIndexOf(' ', maxChars);
      cut = space >= floor ? space : maxChars;
    }
    let head = text.slice(0, cut).replace(/\s+$/, '');
    const fence = openFenceAt(head);
    if (fence) head += `\n${fence}`; // never leave a code block open
    return { text: head, truncated: true, omittedTokens: estimateTokens(text.slice(cut)) };
  }

  function includedSources() {
    return state.result ? state.result.sources.filter((s) => state.included.has(s.n)) : [];
  }

  function outputItem(source, cap) {
    const full = sourceText(source);
    return { source, fullTokens: estimateTokens(full), ...truncateToTokens(full, cap) };
  }

  function instructionsFor(r) {
    if (!state.instructionsOn || !r) return '';
    return state.instructionsText.replace(/\{query\}/g, oneLine(r.query)).trim();
  }

  function missingContentNote(source) {
    return source.fetchState === 'loaded' || !source.url
      ? 'No page content was returned for this result.'
      : 'Page content not fetched; only the title and description are available.';
  }

  // Heading and provenance wording for each kind of result.
  function describeResult(r) {
    const when = formatUtc(r.fetchedAt);
    if (r.engine === 'reader') {
      return { heading: `Web page: ${oneLine(r.query)}`, engineLabel: 'Jina Reader (r.jina.ai)', engineId: 'r.jina.ai', retrieved: `Retrieved ${when} with Jina Reader (r.jina.ai).` };
    }
    if (r.engine === 'combined') {
      const parts = (r.combinedFrom || []).map((c) => `"${oneLine(c.query)}" (${formatUtc(c.fetchedAt) || 'sample'})`);
      return { heading: `Combined research: ${oneLine(r.query)}`, engineLabel: 'Combined saved results', engineId: 'combined', retrieved: `Combined from ${parts.length} saved results: ${parts.join('; ')}.` };
    }
    const sitesNote = r.sites && r.sites.length ? ` Limited to ${r.sites.join(', ')}.` : '';
    const quickNote = r.quick ? ' Quick search: pages were fetched separately where content appears.' : '';
    return { heading: `Web search results: ${oneLine(r.query)}`, engineLabel: 'Jina search (s.jina.ai)', engineId: 's.jina.ai', retrieved: `Retrieved ${when} with Jina search (s.jina.ai).${sitesNote}${quickNote}` };
  }

  function trimNote(item) {
    return `[Trimmed: about ${formatTokensRounded(item.omittedTokens)} more tokens of this page were left out.]`;
  }

  // --- Markdown ---
  function markdownSourceBlock(item) {
    const s = item.source;
    const lines = [`## [${s.n}] ${s.title}`, ''];
    const meta = [];
    if (s.url) meta.push(`- URL: ${s.url}`);
    if (s.date) meta.push(`- Published: ${formatDateForMarkdown(s.date)}`);
    if (s.description) meta.push(`- Description: ${s.description}`);
    if (meta.length) lines.push(...meta, '');
    const body = demoteHeadings(item.text, 2);
    lines.push(body || `_${missingContentNote(s)}_`);
    if (item.truncated) lines.push('', `_${trimNote(item)}_`);
    return lines.join('\n');
  }

  function limitNote(cap) {
    return cap ? ` Each source is limited to about ${cap.toLocaleString()} tokens.` : '';
  }

  function renderMarkdownOutput(r, items, cap, instructions) {
    const d = describeResult(r);
    const head = [`# ${d.heading}`, ''];
    if (r.isSample) {
      head.push(`> **${SAMPLE_NOTICE}**`, '');
    } else {
      const cleanupNote = state.cleanup ? ' Page clutter (navigation, images, repeated lines) was removed.' : '';
      head.push(`${d.retrieved} Includes ${items.length} of ${r.sources.length} sources.${cleanupNote}${limitNote(cap)}`, '');
    }
    // The blank line before "---" matters: without it, Markdown turns the line above into a heading.
    const header = `${head.join('\n')}\n`;
    const body = items.length ? `---\n\n${items.map(markdownSourceBlock).join('\n\n---\n\n')}\n` : '_No sources selected._\n';
    const tail = instructions ? `\n---\n\n## Instructions\n\n${instructions}\n` : '';
    return `${header}${body}${tail}`;
  }

  // --- XML tags (Anthropic's documented <documents> structure, for prompts) ---
  function escapeXml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Page text stays as-is; only text that would close our own tags is neutralised.
  function guardXmlContent(text) {
    return text.replace(/<\/(document_content|document|documents)\b/gi, '&lt;/$1');
  }

  function xmlDocument(item) {
    const s = item.source;
    const lines = [`<document index="${s.n}">`, `<source>${escapeXml(s.url || 'No URL returned')}</source>`, `<title>${escapeXml(s.title)}</title>`];
    if (s.date) lines.push(`<published>${escapeXml(formatDateForMarkdown(s.date))}</published>`);
    if (s.description) lines.push(`<description>${escapeXml(s.description)}</description>`);
    lines.push('<document_content>');
    lines.push(guardXmlContent(item.text) || missingContentNote(s));
    if (item.truncated) lines.push(trimNote(item));
    lines.push('</document_content>', '</document>');
    return lines.join('\n');
  }

  function renderXmlOutput(r, items, cap, instructions) {
    const meta = ['<search_metadata>', `<query>${escapeXml(oneLine(r.query))}</query>`];
    const d = describeResult(r);
    if (r.isSample) meta.push(`<note>${escapeXml(SAMPLE_NOTICE)}</note>`);
    else meta.push(`<retrieved>${escapeXml(formatUtc(r.fetchedAt))}</retrieved>`, `<engine>${escapeXml(d.engineLabel)}</engine>`, `<provenance>${escapeXml(d.retrieved)}</provenance>`);
    meta.push(`<sources_included>${items.length} of ${r.sources.length}</sources_included>`);
    if (state.cleanup) meta.push('<cleanup>Navigation, images and repeated lines were removed from page text.</cleanup>');
    if (cap) meta.push(`<limit>Each source is limited to about ${cap.toLocaleString()} tokens.</limit>`);
    meta.push('</search_metadata>');
    const docs = ['<documents>', ...items.map(xmlDocument), '</documents>'].join('\n');
    return `${meta.join('\n')}\n\n${docs}\n${instructions ? `\n${instructions}\n` : ''}`;
  }

  // --- JSON (for programs) ---
  function jsonSource(item) {
    const s = item.source;
    return {
      id: s.n,
      title: s.title,
      url: s.url || null,
      domain: s.domain || null,
      published: s.date ? formatDateForMarkdown(s.date) : null,
      description: s.description || null,
      content: item.text,
      content_fetched: s.fetchState === 'loaded',
      truncated: item.truncated,
      omitted_tokens_estimate: item.truncated ? item.omittedTokens : 0,
      jina_tokens: s.billedTokens,
    };
  }

  function renderJsonOutput(r, items, cap, instructions) {
    const doc = {
      query: r.query,
      retrieved: r.isSample ? null : r.fetchedAt,
      engine: r.isSample ? 's.jina.ai' : describeResult(r).engineId,
      sample: r.isSample,
    };
    if (r.sites && r.sites.length) doc.sites = r.sites;
    if (r.quick) doc.quick_search = true;
    if (r.combinedFrom) doc.combined_from = r.combinedFrom.map((c) => ({ query: c.query, retrieved: c.fetchedAt }));
    if (r.isSample) doc.note = SAMPLE_NOTICE;
    Object.assign(doc, {
      cleanup: state.cleanup,
      max_tokens_per_source: cap || null,
      sources_included: items.length,
      sources_total: r.sources.length,
      jina_tokens: r.billedTokens,
    });
    if (instructions) doc.instructions = instructions;
    doc.sources = items.map(jsonSource);
    return `${JSON.stringify(doc, null, 2)}\n`;
  }

  const RENDERERS = { markdown: renderMarkdownOutput, xml: renderXmlOutput, json: renderJsonOutput };

  function buildOutput({ format = state.format, cap = state.cap } = {}) {
    const r = state.result;
    if (!r) return '';
    const items = includedSources().map((s) => outputItem(s, cap));
    return RENDERERS[format](r, items, cap, instructionsFor(r));
  }

  // One source on its own, in the chosen format (for "Copy this source").
  function buildSingleSource(source) {
    const item = outputItem(source, state.cap);
    if (state.format === 'xml') return `${xmlDocument(item)}\n`;
    if (state.format === 'json') return `${JSON.stringify(jsonSource(item), null, 2)}\n`;
    const prefix = state.result.isSample ? `> **${SAMPLE_NOTICE}**\n\n` : '';
    return `${prefix}${markdownSourceBlock(item)}\n`;
  }

  // ---------------------------------------------------------------------------
  // 10. Rendering
  // ---------------------------------------------------------------------------
  function libsAvailable() {
    return typeof window.marked !== 'undefined' && typeof window.DOMPurify !== 'undefined';
  }

  const PURIFY_CONFIG = {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'video', 'audio', 'source', 'picture', 'track'],
    FORBID_ATTR: ['style', 'srcset'],
  };

  function replaceImages(root) {
    root.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      const alt = (img.getAttribute('alt') || '').trim();
      const insideLink = Boolean(img.closest('a'));
      let placeholder;
      if (isHttpUrl(src) && !insideLink) {
        placeholder = document.createElement('a');
        placeholder.href = src;
        placeholder.target = '_blank';
        placeholder.rel = 'noopener noreferrer';
        placeholder.title = 'Opens the image in a new tab. It is not loaded on this page.';
      } else {
        placeholder = document.createElement('span');
      }
      placeholder.className = 'img-placeholder';
      placeholder.textContent = alt ? `Image: ${alt}` : 'Image';
      img.replaceWith(placeholder);
    });
  }

  function hardenLinks(root) {
    root.querySelectorAll('a[href]').forEach((a) => {
      if (isHttpUrl(a.getAttribute('href'))) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });
  }

  function buildMarkdownFragment(md) {
    if (!libsAvailable()) {
      const frag = document.createDocumentFragment();
      const pre = document.createElement('pre');
      pre.className = 'raw-pre raw-pre-inline';
      pre.textContent = md;
      frag.appendChild(pre);
      return frag;
    }
    const frag = window.DOMPurify.sanitize(window.marked.parse(md), PURIFY_CONFIG);
    replaceImages(frag);
    hardenLinks(frag);
    return frag;
  }

  function sourceFragment(source) {
    const key = `${source.n}:${state.cleanup ? 1 : 0}`;
    if (!state.fragmentCache.has(key)) {
      const text = sourceText(source);
      // Page headings start at <h4> so they nest under the source's <h3> (keeps the outline valid for screen readers).
      const frag = text ? buildMarkdownFragment(demoteHeadings(text, 3)) : document.createDocumentFragment();
      if (!text) {
        const p = document.createElement('p');
        p.className = 'source-empty';
        p.textContent = 'No page content was returned for this result.';
        frag.appendChild(p);
      }
      state.fragmentCache.set(key, frag);
    }
    return state.fragmentCache.get(key).cloneNode(true);
  }

  function makeEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildSourceItem(source) {
    const included = state.included.has(source.n);
    const article = makeEl('article', 'source');
    article.id = `source-${source.n}`;
    article.dataset.n = String(source.n);
    article.classList.toggle('is-excluded', !included);

    // Header: [n]  title / meta  include
    const head = makeEl('div', 'source-head');
    head.appendChild(makeEl('span', 'source-num no-find', `[${source.n}]`)).setAttribute('aria-hidden', 'true');

    const main = makeEl('div', 'source-main');
    const h3 = makeEl('h3', 'source-title');
    h3.appendChild(makeEl('span', 'visually-hidden no-find', `Source ${source.n}: `));
    if (source.url) {
      const a = makeEl('a', '', source.title);
      a.href = source.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      h3.appendChild(a);
    } else {
      h3.appendChild(document.createTextNode(source.title));
    }
    main.appendChild(h3);

    const meta = makeEl('div', 'source-meta no-find');
    if (source.domain) meta.appendChild(makeEl('span', 'source-domain', source.domain));
    meta.appendChild(makeEl('span', 'source-date', source.date ? formatDateForDisplay(source.date) : 'No date'));
    meta.appendChild(makeEl('span', 'source-tokens', sourceTokenLabel(source)));
    meta.appendChild(makeEl('span', 'source-excluded-badge', 'Excluded'));
    main.appendChild(meta);
    head.appendChild(main);

    const include = makeEl('label', 'source-include no-find');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = included;
    box.dataset.action = 'include';
    box.dataset.n = String(source.n);
    box.setAttribute('aria-label', `Include source ${source.n} in Copy and Export`);
    include.append(box, makeEl('span', '', 'Include'));
    head.appendChild(include);
    article.appendChild(head);

    if (source.description) article.appendChild(makeEl('p', 'source-desc', source.description));

    // Expandable page content
    if (source.fetchState !== 'loaded') {
      article.appendChild(buildFetchRow(source));
      return article;
    }

    const details = makeEl('details', 'source-details');
    details.dataset.n = String(source.n);
    details.open = state.openSources.has(source.n);
    details.appendChild(makeEl('summary', 'no-find', 'Page content'));
    const body = makeEl('div', 'markdown-prose source-content');
    body.appendChild(sourceFragment(source));
    details.appendChild(body);

    const actions = makeEl('div', 'source-actions no-find');
    const copyBtn = makeEl('button', 'btn-tool', 'Copy this source');
    copyBtn.type = 'button';
    copyBtn.dataset.action = 'copy-source';
    copyBtn.dataset.n = String(source.n);
    actions.appendChild(copyBtn);
    if (source.url) {
      const open = makeEl('a', 'btn-tool', 'Open page ↗');
      open.href = source.url;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      actions.appendChild(open);
    }
    details.appendChild(actions);
    details.addEventListener('toggle', () => {
      if (details.open) state.openSources.add(source.n);
      else state.openSources.delete(source.n);
      updateToggleAllLabel();
    });
    article.appendChild(details);
    return article;
  }

  // Shown instead of page content until a page has been fetched (after a quick search).
  function buildFetchRow(source) {
    const row = makeEl('div', 'source-fetch no-find');
    const status = makeEl('span', 'source-fetch-status');
    status.setAttribute('role', 'status');
    const btn = makeEl('button', 'btn-tool');
    btn.type = 'button';
    btn.dataset.action = 'fetch-source';
    btn.dataset.n = String(source.n);

    if (source.fetchState === 'loading') {
      status.textContent = 'Fetching page…';
      btn.textContent = 'Fetching…';
      btn.disabled = true;
    } else if (source.fetchState === 'error') {
      status.textContent = `Couldn't fetch this page: ${source.fetchError}`;
      status.classList.add('is-error');
      btn.textContent = 'Try again';
    } else {
      status.textContent = source.url ? 'Page not fetched yet. Only the title and description are available.' : 'No page content was returned, and there is no address to fetch.';
      btn.textContent = 'Fetch page';
    }
    row.appendChild(status);
    if (source.url) row.appendChild(btn);
    return row;
  }

  function sourceTokenLabel(source) {
    if (source.fetchState !== 'loaded') return source.fetchState === 'loading' ? 'fetching…' : 'not fetched';
    const full = estimateTokens(sourceText(source));
    if (state.cap && full > state.cap) return `~${formatTokensShort(full)} tokens, trimmed to ~${formatTokensShort(state.cap)}`;
    return `~${formatTokensShort(full)} tokens`;
  }

  function updateSourceTokenLabels() {
    if (!state.result) return;
    state.result.sources.forEach((source) => {
      const span = el.sourcesList.querySelector(`#source-${source.n} .source-tokens`);
      if (span) span.textContent = sourceTokenLabel(source);
    });
  }

  function renderSourcesList() {
    if (!state.result) {
      el.sourcesList.replaceChildren();
      return;
    }
    el.sourcesList.replaceChildren(...state.result.sources.map(buildSourceItem));
    updateToggleAllLabel();
  }

  function renderOutputView() {
    el.rawOutput.textContent = state.output;
  }

  function renderBothViews() {
    renderSourcesList();
    renderOutputView();
  }

  function totalRemovedTokens() {
    if (!state.result || !state.cleanup) return 0;
    return state.result.sources
      .filter((s) => state.included.has(s.n))
      .reduce((sum, s) => sum + Math.round(cleanedSource(s).removedChars / 4), 0);
  }

  function renderSummary() {
    const r = state.result;
    if (!r) return;
    const included = includedSources();
    const total = r.sources.length;

    el.sampleBanner.classList.toggle('hidden', !r.isSample);
    el.renderNotice.classList.toggle('hidden', libsAvailable());

    if (included.length) {
      let line = `${included.length} of ${total} ${total === 1 ? 'source' : 'sources'} included in Copy and Export.`;
      if (state.cap) {
        const trimmed = included.filter((src) => estimateTokens(sourceText(src)) > state.cap).length;
        line += trimmed
          ? ` ${trimmed} ${trimmed === 1 ? 'is' : 'are'} trimmed to the ${state.cap.toLocaleString()}-token limit.`
          : ` None need trimming at the ${state.cap.toLocaleString()}-token limit.`;
      }
      el.summaryLine.textContent = line;
    } else {
      el.summaryLine.textContent = 'No sources included. Tick at least one source to copy or export.';
    }

    const sub = [];
    if (state.cleanup) {
      const removed = totalRemovedTokens();
      sub.push(removed > 0 ? `Cleanup removed about ${formatTokensRounded(removed)} tokens of page clutter.` : 'Cleanup found no clutter to remove.');
    } else {
      sub.push('Showing page content exactly as Jina returned it.');
    }
    if (r.isSample) sub.push('Samples use no Jina tokens.');
    else if (r.billedTokens) sub.push(`Jina charged ${r.billedTokens.toLocaleString()} tokens for this search.`);
    el.summarySub.textContent = sub.join(' ');

    el.checkCleanup.checked = state.cleanup;
    el.btnCopyResults.disabled = included.length === 0;
    el.btnExportMarkdown.disabled = included.length === 0;
    el.btnFitBudget.disabled = included.length === 0;
    renderMeter();
    updateFetchUi();
  }

  function formatBudget(n) {
    return n >= 1000000 ? `${n / 1000000}M` : `${n / 1000}k`;
  }

  function renderMeter() {
    const used = state.outputTokens;
    const budget = state.budget;
    const ratio = budget ? used / budget : 0;
    const level = ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok';

    el.meterFill.style.width = `${Math.min(100, ratio * 100).toFixed(1)}%`;
    el.meterTrack.dataset.level = level;
    el.meterTrack.setAttribute('aria-valuemax', String(budget));
    el.meterTrack.setAttribute('aria-valuenow', String(Math.min(used, budget)));

    let text = `About ${used.toLocaleString()} of ${budget.toLocaleString()} tokens (estimate), ${Math.round(ratio * 100)}% of the budget.`;
    if (level === 'over') {
      text = `About ${used.toLocaleString()} of ${budget.toLocaleString()} tokens (estimate): over budget by about ${formatTokensRounded(used - budget)}. ` +
        'Try Fit to budget, or exclude some sources.';
    } else if (level === 'near') {
      text += ' Close to the limit.';
    }
    el.meterText.textContent = text;
    el.meterTrack.setAttribute('aria-valuetext', text);
  }

  function updateToggleAllLabel() {
    const total = state.result ? state.result.sources.length : 0;
    const allOpen = total > 0 && state.openSources.size >= total;
    el.btnToggleAllSources.textContent = allOpen ? 'Collapse all' : 'Expand all';
    el.btnToggleAllSources.setAttribute('aria-expanded', String(allOpen));
  }

  function updateStatsDisplay() {
    if (!state.result) {
      el.headerStatsText.textContent = 'Live Web Search Formatted for LLMs & AI Agents';
      el.footerActiveQuery.textContent = 'Waiting for query';
      el.footerStats.textContent = '';
      return;
    }
    const chars = state.output.length;
    const tokens = state.outputTokens;
    const pct = state.budget ? Math.round((tokens / state.budget) * 100) : 0;
    el.headerStatsText.textContent = `~${tokens.toLocaleString()} tokens · ${pct}% of ${formatBudget(state.budget)} budget`;

    const label = makeEl('span', '', state.result.isSample ? 'Sample: ' : 'Query: ');
    const strong = makeEl('strong', 'text-white', state.result.label || state.result.query);
    el.footerActiveQuery.replaceChildren(label, strong);
    el.footerStats.textContent = `${chars.toLocaleString()} chars · ~${tokens.toLocaleString()} tokens as ${FORMATS[state.format].label} (estimate)`;
  }

  // Recompute everything derived from the result + include/cleanup choices.
  function refreshDerived() {
    state.output = buildOutput();
    state.outputTokens = estimateTokens(state.output);
    renderSummary();
    updateSourceTokenLabels();
    updateStatsDisplay();
  }

  // ---------------------------------------------------------------------------
  // 11. Find in results (Sources and Output views)
  // ---------------------------------------------------------------------------
  let findTimer = null;

  function activeFindRoot() {
    return state.outputView === 'output' ? el.rawOutput : el.sourcesList;
  }

  function findFilter(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest('.no-find')) return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }

  function highlightTextInContainer(container, term) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, { acceptNode: findFilter });
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) textNodes.push(node);

    const lowerTerm = term.toLowerCase();
    const marks = [];
    let capped = false;

    for (const tNode of textNodes) {
      if (capped) break;
      const text = tNode.nodeValue;
      const lowerText = text.toLowerCase();
      let index = lowerText.indexOf(lowerTerm);
      if (index === -1) continue;

      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      while (index !== -1) {
        if (marks.length >= FIND_MAX_MATCHES) {
          capped = true;
          break;
        }
        if (index > lastIndex) fragment.appendChild(document.createTextNode(text.substring(lastIndex, index)));
        const mark = makeEl('mark', 'search-highlight', text.substring(index, index + term.length));
        fragment.appendChild(mark);
        marks.push(mark);
        lastIndex = index + term.length;
        index = lowerText.indexOf(lowerTerm, lastIndex);
      }
      if (lastIndex < text.length) fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
      tNode.parentNode.replaceChild(fragment, tNode);
    }
    return { marks, capped };
  }

  function updateFindUi() {
    const { term, marks, index, capped } = state.find;
    const total = marks.length;
    if (!term) el.docSearchCount.textContent = '0/0';
    else if (total === 0) el.docSearchCount.textContent = 'No matches';
    else el.docSearchCount.textContent = `${index + 1}/${total}${capped ? '+' : ''}`;
    el.btnMatchPrev.disabled = total <= 1;
    el.btnMatchNext.disabled = total <= 1;
  }

  function focusMatch(i, { scroll = true } = {}) {
    const { marks } = state.find;
    if (!marks.length) return;
    const previous = marks[state.find.index];
    if (previous) previous.classList.remove('active');
    state.find.index = (i + marks.length) % marks.length;
    const current = marks[state.find.index];
    current.classList.add('active');

    // Matches inside collapsed page content: open that source.
    const details = current.closest('details');
    if (details && !details.open) details.open = true;

    if (scroll) current.scrollIntoView({ block: 'center', behavior: reducedMotionMql.matches ? 'auto' : 'smooth' });
    updateFindUi();
  }

  function runFind(rawTerm, { scroll = true } = {}) {
    const term = (rawTerm || '').trim();
    state.find = { term, marks: [], index: 0, capped: false };
    if (!state.result) {
      updateFindUi();
      return;
    }
    renderBothViews(); // clears old highlights in both views
    if (term) {
      const { marks, capped } = highlightTextInContainer(activeFindRoot(), term);
      state.find.marks = marks;
      state.find.capped = capped;
    }
    updateFindUi();
    if (state.find.marks.length) focusMatch(0, { scroll });
  }

  function scheduleFind(term) {
    clearTimeout(findTimer);
    findTimer = setTimeout(() => runFind(term), FIND_DEBOUNCE_MS);
  }

  function resetFind() {
    clearTimeout(findTimer);
    el.inputDocSearch.value = '';
    state.find = { term: '', marks: [], index: 0, capped: false };
    updateFindUi();
  }

  // Re-render after something that changes source content, keeping any active find.
  function rerenderKeepingFind() {
    if (state.find.term) runFind(state.find.term, { scroll: false });
    else renderBothViews();
  }

  // ---------------------------------------------------------------------------
  // 12. Errors
  // ---------------------------------------------------------------------------
  class SearchError extends Error {
    constructor(kind, message, { status = null, detail = '', retryAfter = null } = {}) {
      super(message);
      this.name = 'SearchError';
      this.kind = kind;
      this.status = status;
      this.detail = detail;
      this.retryAfter = retryAfter;
    }
  }

  const ERROR_TITLES = {
    no_key: 'API key needed',
    auth: 'API key not accepted',
    credits: 'Out of Jina tokens',
    rate_limit: 'Too many searches',
    bad_request: 'Jina rejected the search',
    server: 'Jina returned an error',
    network: "Couldn't reach Jina",
    timeout: 'Request timed out',
    blocked: "Couldn't read this page",
    bad_site: 'Check the site filter',
    empty: 'No results returned',
    unknown: 'Search failed',
  };

  async function readErrorDetail(response) {
    let text = '';
    try {
      text = await response.text();
    } catch (e) {
      return '';
    }
    if (!text) return '';
    try {
      const json = JSON.parse(text);
      const msg = json.readableMessage || json.message || (json.error && (json.error.message || json.error));
      if (typeof msg === 'string' && msg.trim()) return truncate(msg.trim(), ERROR_DETAIL_MAX_CHARS);
    } catch (e) {
      // not JSON
    }
    return truncate(text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), ERROR_DETAIL_MAX_CHARS);
  }

  function parseRetryAfter(value) {
    if (!value) return null;
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds));
    const date = Date.parse(value);
    if (!Number.isNaN(date)) return Math.max(0, Math.round((date - Date.now()) / 1000));
    return null;
  }

  // context: { engine: 'search' | 'reader', hasKey: boolean }
  function errorFromResponse(status, detail, retryAfter, context = { engine: 'search', hasKey: true }) {
    const opts = { status, detail, retryAfter };
    const reading = context.engine === 'reader';
    if (status === 401 || status === 403) {
      if (reading && !context.hasKey) {
        return new SearchError('blocked', "Jina couldn't read this page without a key, or the site blocks automated reading. Try adding a free key, or open the page yourself.", opts);
      }
      return new SearchError('auth', "Jina didn't accept the API key. Check it was copied in full, or create a new one in the Jina dashboard.", opts);
    }
    if (status === 402) {
      return new SearchError('credits', 'This key has run out of tokens. Top up or create a new key in the Jina dashboard.', opts);
    }
    if (status === 429) {
      const wait = retryAfter ? `Wait ${retryAfter} seconds` : 'Wait a minute';
      if (reading && !context.hasKey) {
        return new SearchError('rate_limit', `Jina limits how often pages can be read without a key. ${wait} and try again, or add a free key for a higher limit.`, opts);
      }
      return new SearchError('rate_limit', `Jina is limiting how often this key can make requests. ${wait}, then try again.`, opts);
    }
    if (status === 400 || status === 422 || status === 451) {
      if (reading) {
        return new SearchError('bad_request', "Jina couldn't read this page. Check the address; some sites also block automated reading.", opts);
      }
      return new SearchError('bad_request', "Jina couldn't run this search. If you set a site filter, check the sites are valid.", opts);
    }
    if (status >= 500) {
      return new SearchError('server', `Jina's service returned an error (HTTP ${status}). Try again in a moment.`, opts);
    }
    return new SearchError('unknown', `The request failed with HTTP ${status}.`, opts);
  }

  // ---------------------------------------------------------------------------
  // 13. Jina client: search (s.jina.ai) and Reader (r.jina.ai), JSON mode
  // ---------------------------------------------------------------------------
  async function jinaRequest(url, init, signal, context) {
    let response;
    try {
      response = await fetch(url, { ...init, signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const host = context.engine === 'reader' ? 'r.jina.ai' : 's.jina.ai';
      throw new SearchError(
        'network',
        offline
          ? 'Your device appears to be offline. Reconnect and try again.'
          : `The request to Jina didn\u2019t complete. Check your connection; if this keeps happening, an extension or network filter may be blocking ${host}.`
      );
    }
    if (!response.ok) {
      const detail = await readErrorDetail(response);
      throw errorFromResponse(response.status, detail, parseRetryAfter(response.headers.get('Retry-After')), context);
    }
    return response.text();
  }

  function authHeaders(apiKey) {
    return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  }

  // Sites go in repeated `site=` query parameters, which is how Jina documents in-site search.
  async function executeLiveSearch(query, options, signal) {
    const params = new URLSearchParams();
    (options.sites || []).forEach((site) => params.append('site', site));
    const qs = params.toString();
    const url = `${JINA_SEARCH_ENDPOINT}${encodeURIComponent(query)}${qs ? `?${qs}` : ''}`;
    const headers = { Accept: 'application/json', ...authHeaders(options.apiKey) };
    if (options.noCache) headers['X-No-Cache'] = 'true';
    if (options.quick) headers['X-Respond-With'] = 'no-content';
    const body = await jinaRequest(url, { method: 'GET', headers }, signal, { engine: 'search', hasKey: Boolean(options.apiKey) });
    return parseSearchResponse(body, query);
  }

  // Query through the site proxy (/api/llm-search) using the server's shared key (5 free searches / day)
  async function executeDemoSearch(query, options = {}, signal) {
    const payload = {
      query: options.url ? undefined : query,
      url: options.url || undefined,
      sites: options.sites || [],
      site: (options.sites || []).join(','),
      noCache: Boolean(options.noCache),
      quick: Boolean(options.quick),
    };
    let response;
    try {
      response = await fetch('/api/llm-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      throw new SearchError(
        'network',
        offline
          ? 'Your device appears to be offline. Reconnect and try again.'
          : "The search request didn't complete. Check your connection or try again in a moment."
      );
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 429) {
        state.serverDemo.remaining = 0;
        updateKeyStatus();
        throw new SearchError(
          'rate_limit',
          data?.error || 'Daily free search limit reached (5/5). Add your personal Jina API key below for unlimited searches.',
          { status: 429 }
        );
      }
      throw new SearchError('server', data?.error || `Search failed with status ${response.status}.`, { status: response.status });
    }
    if (typeof data?.remaining === 'number') {
      state.serverDemo.remaining = data.remaining;
      updateKeyStatus();
    }
    return parseSearchResponse(data?.result || '', options.url || query);
  }

  // Fetch remaining free demo quota from the server
  async function fetchServerDemoQuota() {
    try {
      const res = await fetch('/api/llm-search');
      if (res.ok) {
        const data = await res.json();
        state.serverDemo = {
          checked: true,
          hasServerKey: Boolean(data.hasServerKey),
          remaining: typeof data.remaining === 'number' ? data.remaining : 0,
          totalAllowed: typeof data.totalAllowed === 'number' ? data.totalAllowed : 5,
        };
        updateKeyStatus();
      }
    } catch (e) {
      // non-blocking fallback
    }
  }

  // The page address goes in a POST body, so addresses containing # or & arrive intact.
  async function executeRead(pageUrl, options, signal) {
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json', ...authHeaders(options.apiKey) };
    if (options.noCache) headers['X-No-Cache'] = 'true';
    const body = await jinaRequest(
      JINA_READER_ENDPOINT,
      { method: 'POST', headers, body: JSON.stringify({ url: pageUrl }) },
      signal,
      { engine: 'reader', hasKey: Boolean(options.apiKey) }
    );
    return parseSearchResponse(body, pageUrl);
  }

  // ---------------------------------------------------------------------------
  // 14. Search controller
  // ---------------------------------------------------------------------------
  // Decide what the main action does for the current query.
  function currentAction() {
    const query = state.query.trim();
    const pageUrl = asReadableUrl(query);
    const hasPersonalKey = Boolean(state.apiKey.trim());
    const canUseDemo = !state.serverDemo.checked || (state.serverDemo.hasServerKey && state.serverDemo.remaining > 0);

    if (pageUrl) {
      return { kind: 'read', query, pageUrl, useDemo: !hasPersonalKey && canUseDemo };
    }

    if (hasPersonalKey) {
      return { kind: state.quickSearch ? 'quick' : 'search', query, useDemo: false };
    }

    // Try server demo searches if remaining > 0 (or if not checked yet and no personal key)
    if (canUseDemo) {
      return { kind: state.quickSearch ? 'quick' : 'search', query, useDemo: true };
    }

    if (findSampleByQuery(query)) {
      return { kind: 'sample', query };
    }

    return { kind: 'needs_key', query };
  }

  const LOADING_COPY = {
    search: ['Searching the web', 'Jina is running the search and converting the top results to Markdown. Large pages take longer.'],
    quick: ['Quick search', 'Getting titles and snippets only. You can fetch the pages you want afterwards.'],
    read: ['Reading the page', 'Jina Reader is fetching the page and converting it to Markdown.'],
  };

  async function handleSearch() {
    if (state.isLoading) return;

    const action = currentAction();
    if (!action.query) {
      showToast('Type a query or paste a web address first', 'error');
      el.inputQuery.focus();
      return;
    }
    if (action.kind === 'sample') {
      loadSample(findSampleByQuery(action.query).id);
      return;
    }
    if (action.kind === 'needs_key') {
      const msg = (state.serverDemo.hasServerKey && state.serverDemo.remaining === 0)
        ? "Daily free limit reached (5/5). Add your personal Jina API key below for unlimited searches, or paste a web address to read single pages."
        : 'Searching needs a Jina API key. Add one below, paste a web address to read a single page without one, or open an illustrative sample.';
      showError(new SearchError('no_key', msg));
      toggleAdvanced(true);
      el.inputApiKey.focus();
      return;
    }

    let sites = [];
    if (action.kind !== 'read') {
      const parsedSites = parseSites(state.site);
      if (parsedSites.invalid.length) {
        showError(new SearchError('bad_site', `These aren't website addresses: ${parsedSites.invalid.join(', ')}. Use something like arxiv.org, separated by commas.`));
        return;
      }
      sites = parsedSites.sites;
    }

    clearError();
    const apiKey = state.apiKey.trim();
    const requestId = ++state.request.id;
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    state.request.controller = controller;
    const [title, subtitle] = LOADING_COPY[action.kind];
    el.loadingTitle.textContent = title;
    el.loadingSubtitle.textContent = subtitle;
    setLoading(true);

    try {
      let parsed;
      if (action.kind === 'read') {
        if (action.useDemo) {
          parsed = await executeDemoSearch(action.pageUrl, { url: action.pageUrl, noCache: state.noCache }, controller.signal);
        } else {
          try {
            parsed = await executeRead(action.pageUrl, { apiKey, noCache: state.noCache }, controller.signal);
          } catch (readErr) {
            const canDemo = !state.serverDemo.checked || (state.serverDemo.hasServerKey && state.serverDemo.remaining > 0);
            if (readErr && (readErr.kind === 'auth' || readErr.kind === 'blocked') && canDemo) {
              console.warn('[LLM Search] Personal key not accepted for reader; falling back to free demo quota.', readErr);
              purgeApiKey({ silent: true });
              showToast('Personal key not accepted; continuing with free daily reader', 'info');
              parsed = await executeDemoSearch(action.pageUrl, { url: action.pageUrl, noCache: state.noCache }, controller.signal);
            } else {
              throw readErr;
            }
          }
        }
      } else if (action.useDemo) {
        parsed = await executeDemoSearch(action.query, { sites, noCache: state.noCache, quick: action.kind === 'quick' }, controller.signal);
      } else {
        try {
          parsed = await executeLiveSearch(action.query, { apiKey, sites, noCache: state.noCache, quick: action.kind === 'quick' }, controller.signal);
        } catch (searchErr) {
          const canDemo = !state.serverDemo.checked || (state.serverDemo.hasServerKey && state.serverDemo.remaining > 0);
          if (searchErr && searchErr.kind === 'auth' && canDemo) {
            console.warn('[LLM Search] Personal key not accepted; falling back to 5 free searches.', searchErr);
            purgeApiKey({ silent: true });
            showToast('Personal key not accepted; continuing with 5 free daily searches', 'info');
            parsed = await executeDemoSearch(action.query, { sites, noCache: state.noCache, quick: action.kind === 'quick' }, controller.signal);
          } else {
            throw searchErr;
          }
        }
      }
      if (requestId !== state.request.id) return;
      displayResult({
        query: action.kind === 'read' ? action.pageUrl : action.query,
        label: null,
        engine: action.kind === 'read' ? 'reader' : 'search',
        quick: action.kind === 'quick',
        sites,
        isSample: false,
        fetchedAt: new Date().toISOString(),
        billedTokens: parsed.billedTokens,
        sources: parsed.sources,
      });
      const n = parsed.sources.length;
      if (action.kind === 'read') showToast('Page read');
      else if (action.kind === 'quick') showToast(`Quick search: ${n} ${n === 1 ? 'result' : 'results'}. Fetch the pages you want.`);
      else showToast(`Search complete: ${n} ${n === 1 ? 'source' : 'sources'}`);
    } catch (err) {
      if (requestId !== state.request.id) return;
      if (err && err.name === 'AbortError') {
        if (timedOut) {
          const hint = state.noCache ? ' Turning off "Bypass cache" can make requests faster.' : '';
          showError(new SearchError('timeout', `Jina didn't respond within ${REQUEST_TIMEOUT_MS / 1000} seconds. Try again.${hint}`));
        } else {
          showToast(action.kind === 'read' ? 'Reading cancelled' : 'Search cancelled');
        }
      } else if (err instanceof SearchError) {
        showError(err);
      } else {
        showError(new SearchError('unknown', (err && err.message) || 'Something went wrong.'));
      }
    } finally {
      clearTimeout(timeoutId);
      if (requestId === state.request.id) {
        state.request.controller = null;
        setLoading(false);
      }
    }
  }

  function cancelSearch({ silent = false } = {}) {
    const controller = state.request.controller;
    if (!controller) return;
    if (silent) {
      state.request.id++;
      state.request.controller = null;
      controller.abort();
      setLoading(false);
    } else {
      controller.abort();
    }
  }

  // options.fromHistory: reopening a saved result, so don't save it again
  function displayResult(result, { fromHistory = false, included = null } = {}) {
    stopPageFetches();
    state.result = result;
    const all = result.sources.map((s) => s.n);
    state.included = new Set(Array.isArray(included) ? included.filter((n) => all.includes(n)) : all);
    state.openSources = new Set(result.sources.length === 1 && result.sources[0].fetchState === 'loaded' ? [1] : []);
    state.cleanCache = new Map();
    state.fragmentCache = new Map();

    clearError();
    resetFind();
    refreshDerived();
    renderBothViews();

    el.stateEmpty.classList.add('hidden');
    el.stateLoading.classList.add('hidden');
    el.stateResults.classList.remove('hidden');
    el.stateResults.scrollTop = 0;
    el.btnClearResults.disabled = false;
    el.docSearchContainer.classList.remove('hidden');

    if (state.isNarrow) setViewMode('output');
    if (!result.isSample && !fromHistory) saveResultToHistory(result);
  }

  function setLoading(loading) {
    state.isLoading = loading;
    el.outputContainer.setAttribute('aria-busy', String(loading));
    clearInterval(state.request.elapsedTimer);
    state.request.elapsedTimer = null;

    if (loading) {
      state.request.startedAt = Date.now();
      el.loadingElapsed.textContent = '0 s elapsed';
      state.request.elapsedTimer = setInterval(() => {
        el.loadingElapsed.textContent = `${Math.round((Date.now() - state.request.startedAt) / 1000)} s elapsed`;
      }, 1000);
      el.stateEmpty.classList.add('hidden');
      el.stateResults.classList.add('hidden');
      el.stateLoading.classList.remove('hidden');
      announce(el.loadingTitle.textContent);
    } else {
      el.stateLoading.classList.add('hidden');
      if (state.result) el.stateResults.classList.remove('hidden');
      else el.stateEmpty.classList.remove('hidden');
    }
    updateSearchButton();
  }

  function updateSearchButton() {
    if (state.isLoading) {
      el.searchSpinner.classList.remove('hidden');
      el.searchIcon.classList.add('hidden');
      el.btnSearchText.textContent = 'Cancel';
      el.btnExecuteSearch.disabled = false;
      el.btnCancelLoading.textContent = 'Cancel';
      return;
    }
    el.searchSpinner.classList.add('hidden');
    el.searchIcon.classList.remove('hidden');
    const action = currentAction();
    const needsKeyLabel = (state.serverDemo.hasServerKey && state.serverDemo.remaining === 0)
      ? 'Daily limit reached (add key)'
      : 'Add a Jina key to search';
    const labels = {
      read: 'Read this page',
      sample: 'Show sample results',
      needs_key: needsKeyLabel,
      quick: 'Quick search',
      search: 'Search the web',
    };
    el.btnSearchText.textContent = labels[action.kind];
    el.btnExecuteSearch.disabled = !action.query && action.kind !== 'needs_key';
  }

  // ---------------------------------------------------------------------------
  // 14b. Fetching pages after a quick search (Jina Reader, a few at a time)
  // ---------------------------------------------------------------------------
  function fetchableSources({ includedOnly = true } = {}) {
    if (!state.result) return [];
    return state.result.sources.filter(
      (src) => src.url && (src.fetchState === 'empty' || src.fetchState === 'error') && (!includedOnly || state.included.has(src.n))
    );
  }

  function isFetching() {
    return state.pageFetch.active > 0 || state.pageFetch.queue.length > 0;
  }

  // Swap one source's DOM for a fresh copy, keeping keyboard focus inside it.
  function replaceSourceItem(n) {
    if (state.find.term) {
      runFind(state.find.term, { scroll: false });
      return;
    }
    const old = el.sourcesList.querySelector(`#source-${n}`);
    const src = state.result && state.result.sources.find((x) => x.n === n);
    if (!old || !src) return;
    const hadFocus = old.contains(document.activeElement);
    const fresh = buildSourceItem(src);
    old.replaceWith(fresh);
    if (hadFocus) {
      const target = [...fresh.querySelectorAll('summary, button[data-action="fetch-source"], .source-title a, input[data-action="include"]')]
        .find((node) => !node.disabled);
      if (target) target.focus();
    }
  }

  function invalidateSourceCaches(n) {
    state.cleanCache.delete(n);
    state.fragmentCache.delete(`${n}:0`);
    state.fragmentCache.delete(`${n}:1`);
  }

  function stopPageFetches({ rerender = false } = {}) {
    const pf = state.pageFetch;
    if (pf.controller) pf.controller.abort();
    const stopped = [...pf.queue];
    pf.controller = null;
    pf.queue = [];
    pf.active = 0;
    pf.total = 0;
    pf.done = 0;
    if (state.result) {
      state.result.sources.forEach((src) => {
        if (src.fetchState === 'loading') {
          src.fetchState = 'empty';
          stopped.push(src);
        }
      });
    }
    if (rerender) {
      new Set(stopped).forEach((src) => replaceSourceItem(src.n));
      refreshDerived();
    }
    updateFetchUi();
  }

  function queuePageFetches(sources) {
    const pf = state.pageFetch;
    const fresh = sources.filter((src) => src.fetchState !== 'loading');
    if (!fresh.length) return;
    if (!pf.controller) pf.controller = new AbortController();
    fresh.forEach((src) => {
      src.fetchState = 'loading';
      src.fetchError = '';
      pf.queue.push(src);
      pf.total++;
      replaceSourceItem(src.n);
    });
    updateSourceTokenLabels();
    updateFetchUi();
    pumpFetchQueue();
  }

  function pumpFetchQueue() {
    const pf = state.pageFetch;
    const controller = pf.controller;
    const result = state.result;
    while (pf.active < PAGE_FETCH_CONCURRENCY && pf.queue.length) {
      const src = pf.queue.shift();
      pf.active++;
      fetchOnePage(src, controller, result).then(() => onPageFetched(src, controller, result));
    }
  }

  async function fetchOnePage(source, controller, result) {
    try {
      let parsed;
      if (state.apiKey.trim()) {
        try {
          parsed = await executeRead(source.url, { apiKey: state.apiKey.trim(), noCache: state.noCache }, controller.signal);
        } catch (readErr) {
          if (readErr && (readErr.kind === 'auth' || readErr.kind === 'blocked')) {
            parsed = await executeDemoSearch(source.url, { url: source.url, noCache: state.noCache }, controller.signal);
          } else {
            throw readErr;
          }
        }
      } else {
        parsed = await executeDemoSearch(source.url, { url: source.url, noCache: state.noCache }, controller.signal);
      }
      if (state.result !== result) return;
      const page = parsed.sources[0] || { content: '' };
      source.content = page.content || '';
      // Fill gaps from the page itself, but never overwrite what the search returned.
      if (!source.description && page.description) source.description = page.description;
      if (!source.date && page.date) source.date = page.date;
      if (source.title === (source.domain || `Result ${source.n}`) && page.title && page.title !== page.domain) source.title = page.title;
      if (parsed.billedTokens) {
        source.billedTokens = (source.billedTokens || 0) + parsed.billedTokens;
        result.billedTokens = (result.billedTokens || 0) + parsed.billedTokens;
      }
      const ok = Boolean(source.content.trim());
      source.fetchState = ok ? 'loaded' : 'error';
      source.fetchError = ok ? '' : 'Jina returned no text for this page.';
    } catch (err) {
      if (state.result !== result) return;
      if (err && err.name === 'AbortError') {
        source.fetchState = 'empty';
        return;
      }
      source.fetchState = 'error';
      source.fetchError = err instanceof SearchError ? err.message : 'Something went wrong.';
    }
  }

  function onPageFetched(source, controller, result) {
    const pf = state.pageFetch;
    if (state.result !== result || pf.controller !== controller) return; // stopped or replaced
    pf.active--;
    pf.done++;
    invalidateSourceCaches(source.n);
    replaceSourceItem(source.n);
    refreshDerived();
    if (state.outputView === 'output' && state.find.term) runFind(state.find.term, { scroll: false });
    else renderOutputView();
    scheduleHistoryUpdate();

    if (!isFetching()) {
      const failed = result.sources.filter((x) => x.fetchState === 'error').length;
      const total = pf.total;
      pf.controller = null;
      pf.total = 0;
      pf.done = 0;
      let message;
      if (total === 1) message = failed ? "Couldn't fetch that page" : 'Fetched the page';
      else message = failed ? `Fetched ${total - failed} of ${total} pages; ${failed} failed` : `Fetched ${total} pages`;
      showToast(message, failed ? 'error' : 'ok');
    }
    updateFetchUi();
    pumpFetchQueue();
  }

  function updateFetchUi() {
    const pf = state.pageFetch;
    if (isFetching()) {
      el.btnFetchAll.classList.remove('hidden');
      el.btnFetchAll.textContent = 'Stop fetching';
      el.fetchProgress.classList.remove('hidden');
      el.fetchProgress.textContent = `Fetching pages: ${pf.done} of ${pf.total} done.`;
      return;
    }
    el.fetchProgress.classList.add('hidden');
    el.fetchProgress.textContent = '';
    const pending = fetchableSources().length;
    el.btnFetchAll.classList.toggle('hidden', pending === 0);
    el.btnFetchAll.textContent = `Fetch included pages (${pending})`;
  }

  // ---------------------------------------------------------------------------
  // 14c. History (IndexedDB). Saved locally only; samples are never saved.
  // ---------------------------------------------------------------------------
  let historyDbPromise = null;

  function openHistoryDb() {
    if (historyDbPromise) return historyDbPromise;
    historyDbPromise = new Promise((resolve) => {
      const fail = () => {
        state.history.available = false;
        resolve(null);
      };
      let req;
      try {
        if (!window.indexedDB) return fail();
        req = window.indexedDB.open(HISTORY_DB.name);
      } catch (e) {
        return fail();
      }
      const upgrade = (r) => () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(HISTORY_DB.store)) db.createObjectStore(HISTORY_DB.store, { keyPath: 'id' });
      };
      const succeed = (db) => {
        state.history.db = db;
        state.history.available = true;
        resolve(db);
      };
      req.onupgradeneeded = upgrade(req);
      req.onsuccess = () => {
        const db = req.result;
        if (db.objectStoreNames.contains(HISTORY_DB.store)) return succeed(db);
        // A database with this name exists but without our store (e.g. an interrupted first run):
        // reopen one version higher so the upgrade creates it.
        const nextVersion = db.version + 1;
        db.close();
        const retry = window.indexedDB.open(HISTORY_DB.name, nextVersion);
        retry.onupgradeneeded = upgrade(retry);
        retry.onsuccess = () => succeed(retry.result);
        retry.onerror = fail;
        retry.onblocked = fail;
      };
      req.onerror = fail;
      req.onblocked = fail;
    });
    return historyDbPromise;
  }

  // Run fn(store) in a transaction; resolves when the transaction completes.
  async function withStore(mode, fn) {
    const db = await openHistoryDb();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      let result;
      try {
        const tx = db.transaction(HISTORY_DB.store, mode);
        const req = fn(tx.objectStore(HISTORY_DB.store));
        if (req) req.onsuccess = () => { result = req.result; };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  const historyGetAll = () => withStore('readonly', (store) => store.getAll()).then((all) => all || []);
  const historyPut = (entry) => withStore('readwrite', (store) => { store.put(entry); });
  const historyDelete = (ids) => withStore('readwrite', (store) => { ids.forEach((id) => store.delete(id)); });
  const historyClear = () => withStore('readwrite', (store) => { store.clear(); });

  function newHistoryId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function entryFromResult(r) {
    const sources = r.sources.map((src) => ({
      title: src.title,
      url: src.url,
      date: src.date,
      description: src.description,
      content: src.fetchState === 'loaded' ? src.content : '',
      usage: src.billedTokens ? { tokens: src.billedTokens } : undefined,
    }));
    return {
      id: r.historyId,
      savedAt: r.savedAt,
      pinned: Boolean(r.pinned),
      engine: r.engine || 'search',
      quick: Boolean(r.quick),
      sites: r.sites || [],
      query: r.query,
      label: r.label || null,
      fetchedAt: r.fetchedAt,
      billedTokens: r.billedTokens || null,
      combinedFrom: r.combinedFrom || null,
      included: [...state.included],
      sources,
      sourceCount: sources.length,
      approxTokens: estimateTokens(sources.map((x) => x.content).join('')),
    };
  }

  async function pruneHistory() {
    const all = await historyGetAll();
    const unpinned = all.filter((e) => !e.pinned).sort((a, b) => b.savedAt - a.savedAt);
    const extra = unpinned.slice(HISTORY_LIMIT).map((e) => e.id);
    if (extra.length) await historyDelete(extra);
  }

  async function saveResultToHistory(r) {
    if (!state.saveHistory || r.isSample) return;
    r.historyId = newHistoryId();
    r.savedAt = Date.now();
    try {
      await historyPut(entryFromResult(r));
      await pruneHistory();
      if (el.modalHistory.open) refreshHistoryList();
    } catch (e) {
      console.warn('[LLM Search] Could not save to history:', e);
    }
  }

  // Keep the saved copy in step with fetched pages and include choices.
  let historyUpdateTimer = null;
  function scheduleHistoryUpdate() {
    const r = state.result;
    if (!r || !r.historyId || !state.saveHistory) return;
    clearTimeout(historyUpdateTimer);
    historyUpdateTimer = setTimeout(() => {
      if (state.result === r) historyPut(entryFromResult(r)).catch(() => {});
    }, 600);
  }

  const KIND_LABELS = { search: 'Search', quick: 'Quick search', reader: 'Page', combined: 'Combined' };

  function entryKind(e) {
    return e.engine === 'search' && e.quick ? 'quick' : e.engine;
  }

  function formatSavedDate(ms) {
    const d = new Date(ms);
    return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function historyMatches(e, filter) {
    if (!filter) return true;
    const f = filter.toLowerCase();
    return [e.query, e.label, ...(e.sources || []).map((x) => `${x.url} ${x.title}`)].some((t) => (t || '').toLowerCase().includes(f));
  }

  async function refreshHistoryList() {
    const h = state.history;
    await openHistoryDb();
    const controls = [el.inputHistoryFilter, el.checkSaveHistory, el.btnClearHistory, el.btnCombineHistory];
    if (!h.available) {
      el.historyStatus.textContent = "History isn't available in this browser, for example in some private-browsing modes.";
      el.historyList.replaceChildren();
      controls.forEach((c) => { c.disabled = true; });
      return;
    }
    el.inputHistoryFilter.disabled = false;
    el.checkSaveHistory.disabled = false;
    el.btnClearHistory.disabled = false;

    h.entries = (await historyGetAll()).sort((a, b) => b.savedAt - a.savedAt);
    const ids = new Set(h.entries.map((e) => e.id));
    h.selected = new Set([...h.selected].filter((id) => ids.has(id)));
    const shown = h.entries.filter((e) => historyMatches(e, h.filter));

    const items = shown.map((e) => {
      const li = makeEl('li', 'history-item');
      li.dataset.id = e.id;
      const title = e.engine === 'combined' ? (e.label || 'Combined') : e.query;

      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'history-select';
      box.dataset.id = e.id;
      box.checked = h.selected.has(e.id);
      box.setAttribute('aria-label', `Select "${truncate(title, 60)}" to combine`);

      const main = makeEl('div', 'history-main');
      const open = makeEl('button', 'history-open', title);
      open.type = 'button';
      open.dataset.action = 'open';
      open.dataset.id = e.id;
      const meta = makeEl('div', 'history-meta');
      meta.append(
        makeEl('span', '', KIND_LABELS[entryKind(e)] || 'Search'),
        makeEl('span', '', `${e.sourceCount} ${e.sourceCount === 1 ? 'source' : 'sources'}`),
        makeEl('span', '', `~${formatTokensShort(e.approxTokens)} tokens`),
        makeEl('span', '', formatSavedDate(e.savedAt))
      );
      if (e.pinned) meta.appendChild(makeEl('span', 'history-pinned', 'Pinned'));
      main.append(open, meta);

      const actions = makeEl('div', 'history-actions');
      const pin = makeEl('button', 'btn-tool', e.pinned ? 'Unpin' : 'Pin');
      pin.type = 'button';
      pin.dataset.action = 'pin';
      pin.dataset.id = e.id;
      pin.setAttribute('aria-pressed', String(e.pinned));
      pin.setAttribute('aria-label', `${e.pinned ? 'Unpin' : 'Pin'} "${truncate(title, 60)}"`);
      const del = makeEl('button', 'btn-tool', 'Delete');
      del.type = 'button';
      del.dataset.action = 'delete';
      del.dataset.id = e.id;
      del.setAttribute('aria-label', `Delete "${truncate(title, 60)}"`);
      actions.append(pin, del);

      li.append(box, main, actions);
      return li;
    });
    el.historyList.replaceChildren(...items);

    const total = h.entries.length;
    let status;
    if (!total) status = 'Nothing saved yet. Completed searches and pages appear here.';
    else if (h.filter) status = `Showing ${shown.length} of ${total} saved results.`;
    else status = `${total} saved ${total === 1 ? 'result' : 'results'}. Pinned results are kept; others are removed once there are more than ${HISTORY_LIMIT}.`;
    if (!state.saveHistory) status = `Saving is off. ${status}`;
    el.historyStatus.textContent = status;
    updateCombineButton();
  }

  function updateCombineButton() {
    const n = state.history.selected.size;
    el.btnCombineHistory.disabled = n < 2;
    el.btnCombineHistory.textContent = n >= 2 ? `Combine selected (${n})` : 'Combine selected';
  }

  function resultFromEntry(e) {
    return {
      query: e.query,
      label: e.label,
      engine: e.engine,
      quick: e.quick,
      sites: e.sites,
      isSample: false,
      fetchedAt: e.fetchedAt,
      billedTokens: e.billedTokens,
      combinedFrom: e.combinedFrom,
      historyId: e.id,
      savedAt: e.savedAt,
      pinned: e.pinned,
      sources: e.sources.map((src, i) => makeSource(i + 1, src)),
    };
  }

  function openHistoryEntry(id) {
    const e = state.history.entries.find((x) => x.id === id);
    if (!e) return;
    const r = resultFromEntry(e);
    if (e.engine !== 'combined') setQuery(e.query);
    displayResult(r, { fromHistory: true, included: e.included });
    closeDialog(el.modalHistory);
    showToast(`Opened from history: ${truncate(e.label || e.query, 50)}`);
  }

  async function togglePin(id) {
    const e = state.history.entries.find((x) => x.id === id);
    if (!e) return;
    e.pinned = !e.pinned;
    await historyPut(e);
    if (state.result && state.result.historyId === id) state.result.pinned = e.pinned;
    await refreshHistoryList();
    const btn = el.historyList.querySelector(`button[data-action="pin"][data-id="${id}"]`);
    if (btn) btn.focus();
    announce(e.pinned ? 'Pinned' : 'Unpinned');
  }

  async function deleteHistoryEntry(id) {
    const order = [...el.historyList.querySelectorAll('.history-item')].map((li) => li.dataset.id);
    const next = order[order.indexOf(id) + 1] || order[order.indexOf(id) - 1];
    await historyDelete([id]);
    state.history.selected.delete(id);
    if (state.result && state.result.historyId === id) state.result.historyId = null;
    await refreshHistoryList();
    const target = next && el.historyList.querySelector(`button[data-action="open"][data-id="${next}"]`);
    (target || el.inputHistoryFilter).focus();
    announce('Deleted from history');
  }

  let clearArmTimer = null;
  async function clearHistoryClicked() {
    const btn = el.btnClearHistory;
    if (!btn.dataset.armed) {
      btn.dataset.armed = 'true';
      btn.textContent = 'Click again to clear all history';
      announce('Click again to clear all history');
      clearTimeout(clearArmTimer);
      clearArmTimer = setTimeout(() => {
        delete btn.dataset.armed;
        btn.textContent = 'Clear history';
      }, 4000);
      return;
    }
    clearTimeout(clearArmTimer);
    delete btn.dataset.armed;
    btn.textContent = 'Clear history';
    await historyClear();
    state.history.selected.clear();
    if (state.result) state.result.historyId = null;
    await refreshHistoryList();
    showToast('History cleared');
  }

  function normaliseUrlForDedupe(url) {
    try {
      const u = new URL(url);
      u.hash = '';
      return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`;
    } catch (e) {
      return url;
    }
  }

  // Merge several saved results into one, oldest first, de-duplicated by URL.
  function combineSelected() {
    const chosen = state.history.entries
      .filter((e) => state.history.selected.has(e.id))
      .sort((a, b) => a.savedAt - b.savedAt);
    if (chosen.length < 2) return;

    const merged = [];
    const byUrl = new Map();
    let duplicates = 0;
    chosen.forEach((e) => {
      e.sources.forEach((src) => {
        const key = src.url ? normaliseUrlForDedupe(src.url) : null;
        if (key && byUrl.has(key)) {
          duplicates++;
          const kept = byUrl.get(key);
          if (!kept.content && src.content) Object.assign(kept, { content: src.content });
          return;
        }
        const copy = { ...src };
        merged.push(copy);
        if (key) byUrl.set(key, copy);
      });
    });

    const queries = chosen.map((e) => (e.engine === 'combined' ? e.label || 'Combined' : e.query));
    const r = {
      query: truncate(queries.join('; '), 160),
      label: `Combined: ${chosen.length} results`,
      engine: 'combined',
      quick: false,
      sites: [],
      isSample: false,
      fetchedAt: new Date().toISOString(),
      billedTokens: null,
      combinedFrom: chosen.map((e) => ({ query: e.engine === 'combined' ? e.label : e.query, fetchedAt: e.fetchedAt })),
      sources: merged.map((src, i) => makeSource(i + 1, src)),
    };
    state.history.selected.clear();
    displayResult(r);
    closeDialog(el.modalHistory);
    showToast(`Combined ${chosen.length} results: ${merged.length} sources${duplicates ? `, ${duplicates} duplicates removed` : ''}`);
  }

  // ---------------------------------------------------------------------------
  // 15. Error alert
  // ---------------------------------------------------------------------------
  function makeActionButton(label, onClick) {
    const btn = makeEl('button', 'btn-tool', label);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  function makeActionLink(label, href) {
    const link = makeEl('a', 'link-external alert-link', `${label} ↗`);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function focusKeyField() {
    toggleAdvanced(true);
    el.inputApiKey.focus();
    el.inputApiKey.select();
  }

  function showError(err) {
    state.error = err;
    const isNotice = err.kind === 'no_key';
    el.alertError.classList.toggle('alert-info', isNotice);
    el.alertErrorTitle.textContent = ERROR_TITLES[err.kind] || ERROR_TITLES.unknown;
    el.alertErrorMessage.textContent = err.message;

    const detailParts = [];
    if (err.status) detailParts.push(`HTTP ${err.status}`);
    if (err.detail) detailParts.push(`Jina said: ${err.detail}`);
    el.alertErrorDetail.textContent = detailParts.join(' — ');
    el.alertErrorDetail.classList.toggle('hidden', detailParts.length === 0);

    const actions = [];
    const retry = () => handleSearch();
    switch (err.kind) {
      case 'no_key':
        actions.push(makeActionButton('Enter API key', focusKeyField));
        actions.push(makeActionButton('Open a sample', () => loadSample(SAMPLES[0].id)));
        actions.push(makeActionLink('Get a free key', JINA_KEY_URL));
        break;
      case 'auth':
        if (!state.serverDemo.checked || (state.serverDemo.hasServerKey && state.serverDemo.remaining > 0)) {
          actions.push(makeActionButton('Use 5 free searches', () => {
            purgeApiKey({ silent: true });
            clearError();
            handleSearch();
          }));
        }
        actions.push(makeActionButton('Check API key', focusKeyField));
        actions.push(makeActionButton('Remove key', () => {
          purgeApiKey();
          clearError();
        }));
        actions.push(makeActionLink('Jina dashboard', JINA_KEY_URL));
        break;
      case 'credits':
        actions.push(makeActionLink('Jina dashboard', JINA_KEY_URL));
        break;
      case 'blocked':
        actions.push(makeActionButton('Enter API key', focusKeyField));
        actions.push(makeActionButton('Try again', retry));
        break;
      case 'bad_site':
        actions.push(makeActionButton('Edit site filter', () => {
          toggleAdvanced(true);
          el.inputSite.focus();
        }));
        break;
      case 'bad_request':
        actions.push(makeActionButton('Edit search options', () => {
          toggleAdvanced(true);
          el.inputSite.focus();
        }));
        actions.push(makeActionButton('Try again', retry));
        break;
      default:
        actions.push(makeActionButton('Try again', retry));
    }
    el.alertErrorActions.replaceChildren(...actions);
    el.alertError.classList.remove('hidden');
    if (!isNotice) showToast(ERROR_TITLES[err.kind] || ERROR_TITLES.unknown, 'error');
  }

  function clearError() {
    state.error = null;
    el.alertError.classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // 16. Samples
  // ---------------------------------------------------------------------------
  function buildSampleControls() {
    SAMPLES.forEach((sample) => {
      const option = makeEl('option', '', sample.label);
      option.value = sample.id;
      el.selectSamples.appendChild(option);

      const chip = makeEl('button', 'sample-chip', sample.label);
      chip.type = 'button';
      chip.addEventListener('click', () => loadSample(sample.id));
      el.sampleChips.appendChild(chip);
    });
  }

  function loadSample(sampleId) {
    const sample = SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    if (state.isLoading) cancelSearch({ silent: true });
    clearError();
    setQuery(sample.query);
    displayResult({
      query: sample.query,
      label: sample.label,
      isSample: true,
      fetchedAt: null,
      billedTokens: null,
      sources: sample.sources.map((s, i) => makeSource(i + 1, s)),
    });
    showToast(`Opened sample: ${sample.label}. No tokens used.`);
  }

  // ---------------------------------------------------------------------------
  // 17. Layout
  // ---------------------------------------------------------------------------
  function effectiveView() {
    return state.isNarrow ? state.mobileTab : state.viewMode;
  }

  function applyLayout() {
    const mode = effectiveView();
    document.body.classList.remove('view-split', 'view-input', 'view-output');
    document.body.classList.add(`view-${mode}`);
    const buttons = { split: el.btnViewSplit, input: el.btnViewInput, output: el.btnViewOutput };
    Object.keys(buttons).forEach((m) => {
      const on = m === mode;
      buttons[m].classList.toggle('active', on);
      buttons[m].setAttribute('aria-pressed', String(on));
    });
    applySplitPercent(state.splitPercent);
  }

  function setViewMode(mode) {
    if (state.isNarrow) state.mobileTab = mode === 'output' ? 'output' : 'input';
    else state.viewMode = mode;
    applyLayout();
  }

  function applySplitPercent(percent, { persist = false } = {}) {
    state.splitPercent = clampSplit(percent);
    el.workspace.style.setProperty('--split', `${state.splitPercent}%`);
    const rounded = Math.round(state.splitPercent);
    el.splitResizer.setAttribute('aria-valuenow', String(rounded));
    el.splitResizer.setAttribute('aria-valuetext', `Query panel ${rounded}% of the width`);
    if (persist) writeStored('splitPercent', state.splitPercent.toFixed(1));
  }

  function canResize() {
    return !state.isNarrow && state.viewMode === 'split';
  }

  function initResizer() {
    const resizer = el.splitResizer;
    const container = el.workspace;

    resizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !canResize()) return;
      e.preventDefault();
      resizer.classList.add('is-resizing');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      try {
        resizer.setPointerCapture(e.pointerId);
      } catch (err) {
        // window listeners below still work
      }
      const onPointerMove = (moveEvt) => {
        const rect = container.getBoundingClientRect();
        applySplitPercent(((moveEvt.clientX - rect.left) / rect.width) * 100);
      };
      const onPointerUp = (upEvt) => {
        resizer.classList.remove('is-resizing');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        try {
          resizer.releasePointerCapture(upEvt.pointerId);
        } catch (err) {
          // ignore
        }
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        applySplitPercent(state.splitPercent, { persist: true });
      };
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    });

    resizer.addEventListener('dblclick', () => {
      if (!canResize()) return;
      applySplitPercent(SPLIT_DEFAULT, { persist: true });
      showToast('Panel widths reset');
    });

    resizer.addEventListener('keydown', (e) => {
      if (!canResize()) return;
      const step = e.shiftKey ? 10 : 2;
      let next = null;
      if (e.key === 'ArrowLeft') next = state.splitPercent - step;
      else if (e.key === 'ArrowRight') next = state.splitPercent + step;
      else if (e.key === 'Home') next = SPLIT_MIN;
      else if (e.key === 'End') next = SPLIT_MAX;
      if (next === null) return;
      e.preventDefault();
      applySplitPercent(next, { persist: true });
    });
  }

  function onNarrowChange(e) {
    if (!document.getElementById('workspace')) return;
    state.isNarrow = e.matches;
    applyLayout();
  }

  function setRenderOutputMode(mode) {
    state.outputView = mode;
    const sources = mode === 'sources';
    el.btnRenderPreview.classList.toggle('active', sources);
    el.btnRenderPreview.setAttribute('aria-pressed', String(sources));
    el.btnRenderRaw.classList.toggle('active', !sources);
    el.btnRenderRaw.setAttribute('aria-pressed', String(!sources));
    el.sourcesList.classList.toggle('hidden', !sources);
    el.rawOutput.classList.toggle('hidden', sources);
    el.btnToggleAllSources.classList.toggle('hidden', !sources);
    if (state.find.term) runFind(state.find.term);
  }

  // ---------------------------------------------------------------------------
  // 18. Include, cleanup, expand
  // ---------------------------------------------------------------------------
  function setIncluded(n, on) {
    if (on) state.included.add(n);
    else state.included.delete(n);
    scheduleHistoryUpdate();
    const article = el.sourcesList.querySelector(`#source-${n}`);
    if (article) article.classList.toggle('is-excluded', !on);
    refreshDerived();
    // The Sources view keeps its DOM (and keyboard focus); only the Output view changes.
    if (state.outputView === 'output' && state.find.term) runFind(state.find.term, { scroll: false });
    else renderOutputView();
  }

  function setCleanup(on) {
    state.cleanup = on;
    writeStored('cleanup', on ? null : 'false');
    refreshDerived();
    rerenderKeepingFind();
    showToast(on ? 'Cleanup on: page clutter removed' : 'Cleanup off: showing pages as returned');
  }

  function toggleAllSources() {
    if (!state.result) return;
    const total = state.result.sources.length;
    const openAll = state.openSources.size < total;
    state.openSources = new Set(openAll ? state.result.sources.map((s) => s.n) : []);
    el.sourcesList.querySelectorAll('details.source-details').forEach((d) => {
      d.open = openAll;
    });
    updateToggleAllLabel();
  }

  // Output settings: format, budget, per-source limit, instructions
  function afterOutputChange() {
    refreshDerived();
    if (state.outputView === 'output' && state.find.term) runFind(state.find.term, { scroll: false });
    else renderOutputView();
  }

  function setFormat(format) {
    if (!FORMATS[format]) return;
    state.format = format;
    writeStored('format', format === 'markdown' ? null : format);
    syncFormatButtons();
    afterOutputChange();
  }

  function syncFormatButtons() {
    [['markdown', el.btnFormatMarkdown], ['xml', el.btnFormatXml], ['json', el.btnFormatJson]].forEach(([f, btn]) => {
      const on = f === state.format;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function setBudget(value) {
    state.budget = BUDGET_PRESETS.includes(value) ? value : 32000;
    writeStored('budget', String(state.budget));
    el.selectBudget.value = String(state.budget);
    renderMeter();
    updateStatsDisplay();
  }

  function setCap(value) {
    state.cap = CAP_PRESETS.includes(value) ? value : 0;
    writeStored('cap', state.cap ? String(state.cap) : null);
    el.selectCap.value = String(state.cap);
    afterOutputChange();
  }

  // Pick the largest per-source limit (starting with "no limit") that fits the budget.
  function fitToBudget() {
    if (!state.result || !includedSources().length) return;
    const candidates = [0, ...CAP_PRESETS.slice().reverse()];
    const fits = candidates.find((cap) => estimateTokens(buildOutput({ cap })) <= state.budget);
    if (fits === undefined) {
      showToast(`Still over budget at ${CAP_PRESETS[0]} tokens per source. Exclude some sources or raise the budget.`, 'error');
      return;
    }
    if (fits === state.cap) {
      showToast(fits ? 'This is already the largest limit that fits' : 'Already within budget with no limit');
      return;
    }
    setCap(fits);
    showToast(fits ? `Limit set to ${fits.toLocaleString()} tokens per source; now within budget` : 'Limit removed: everything fits within the budget');
  }

  function setInstructionsOn(on) {
    state.instructionsOn = on;
    writeStored('instructionsOn', on ? 'true' : null);
    el.checkInstructions.checked = on;
    afterOutputChange();
  }

  function toggleInstructionsEditor(force) {
    const open = typeof force === 'boolean' ? force : el.instructionsEditor.classList.contains('hidden');
    el.instructionsEditor.classList.toggle('hidden', !open);
    el.btnEditInstructions.setAttribute('aria-expanded', String(open));
    el.btnEditInstructions.textContent = open ? 'Close editor' : 'Edit instructions';
  }

  function presetMatching(text) {
    const id = Object.keys(INSTRUCTION_PRESETS).find((k) => INSTRUCTION_PRESETS[k].text === text);
    return id || 'custom';
  }

  let instructionsSaveTimer = null;
  function setInstructionsText(text, { fromPreset = false } = {}) {
    state.instructionsText = text;
    if (fromPreset) el.inputInstructions.value = text;
    el.selectInstructionsPreset.value = presetMatching(text);
    clearTimeout(instructionsSaveTimer);
    instructionsSaveTimer = setTimeout(() => {
      writeStored('instructions', text === INSTRUCTION_PRESETS.answer.text ? null : text);
    }, 300);
    if (state.instructionsOn) afterOutputChange();
  }

  function buildOutputControls() {
    BUDGET_PRESETS.forEach((n) => {
      const opt = makeEl('option', '', `${formatBudget(n)} tokens`);
      opt.value = String(n);
      el.selectBudget.appendChild(opt);
    });
    [0, ...CAP_PRESETS].forEach((n) => {
      const opt = makeEl('option', '', n ? `${n.toLocaleString()} tokens` : 'No limit');
      opt.value = String(n);
      el.selectCap.appendChild(opt);
    });
    Object.keys(INSTRUCTION_PRESETS).forEach((id) => {
      const opt = makeEl('option', '', INSTRUCTION_PRESETS[id].label);
      opt.value = id;
      el.selectInstructionsPreset.appendChild(opt);
    });
    const custom = makeEl('option', '', 'Custom (edited)');
    custom.value = 'custom';
    custom.disabled = true;
    el.selectInstructionsPreset.appendChild(custom);

    if (!state.instructionsText) state.instructionsText = INSTRUCTION_PRESETS.answer.text;
    el.selectBudget.value = String(state.budget);
    el.selectCap.value = String(state.cap);
    el.checkInstructions.checked = state.instructionsOn;
    el.inputInstructions.value = state.instructionsText;
    el.selectInstructionsPreset.value = presetMatching(state.instructionsText);
    syncFormatButtons();
  }

  // ---------------------------------------------------------------------------
  // 19. Copy, export, clear
  // ---------------------------------------------------------------------------
  async function writeClipboard(text, successMessage) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      showToast("Copy isn't available here. Switch to the Output view and select the text.", 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMessage);
    } catch (e) {
      showToast('The browser blocked clipboard access. Switch to the Output view and select the text.', 'error');
    }
  }

  function copyResults() {
    const n = includedSources().length;
    if (!state.result || !n) return;
    writeClipboard(state.output, `Copied ${n} ${n === 1 ? 'source' : 'sources'} as ${FORMATS[state.format].label}`);
  }

  function copySource(n) {
    const source = state.result && state.result.sources.find((s) => s.n === n);
    if (!source) return;
    writeClipboard(buildSingleSource(source), `Copied source [${n}] as ${FORMATS[state.format].label}`);
  }

  function exportOutput() {
    if (!state.result || !includedSources().length) return;
    const slug = (state.result.label || state.result.query || 'llm-search')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'llm-search';
    const fmt = FORMATS[state.format];
    const fileName = `${state.result.isSample ? 'sample-' : ''}${slug}.${fmt.ext}`;
    downloadFile(fileName, state.output, fmt.mime);
    showToast(`Downloaded ${fileName}`);
  }

  function downloadFile(fileName, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function clearResults() {
    stopPageFetches();
    state.result = null;
    state.included = new Set();
    state.openSources = new Set();
    state.cleanCache = new Map();
    state.fragmentCache = new Map();
    state.output = '';
    state.outputTokens = 0;
    clearError();
    resetFind();
    renderBothViews();

    el.stateResults.classList.add('hidden');
    el.stateEmpty.classList.remove('hidden');
    el.docSearchContainer.classList.add('hidden');
    el.btnCopyResults.disabled = true;
    el.btnExportMarkdown.disabled = true;
    el.btnClearResults.disabled = true;
    updateStatsDisplay();
    showToast('Results cleared');
  }

  // ---------------------------------------------------------------------------
  // 20. Options, key management, query
  // ---------------------------------------------------------------------------
  function toggleAdvanced(forceState) {
    const expand = typeof forceState === 'boolean' ? forceState : el.advancedContent.classList.contains('hidden');
    el.advancedContent.classList.toggle('hidden', !expand);
    el.btnToggleAdvanced.setAttribute('aria-expanded', String(expand));
    const arrow = el.btnToggleAdvanced.querySelector('.accordion-arrow');
    if (arrow) arrow.classList.toggle('rotated', expand);
  }

  function updateKeyStatus() {
    const hasKey = state.apiKey.trim().length > 0;
    el.btnPurgeKey.classList.toggle('hidden', !hasKey);
    el.checkRememberKey.checked = state.rememberKey;

    if (hasKey) {
      el.quotaBadge.className = 'quota-pill pill-blue';
      el.quotaBadge.title = 'Using personal key. Click to switch back to 5 free daily searches.';
      el.quotaText.textContent = state.rememberKey ? 'Personal key (saved)' : 'Personal key (session)';
    } else if (state.serverDemo.hasServerKey || !state.serverDemo.checked) {
      if (state.serverDemo.remaining > 0) {
        el.quotaBadge.className = 'quota-pill';
        el.quotaBadge.title = '5 free daily searches provided. Enter a personal key for unlimited.';
        el.quotaText.textContent = `${state.serverDemo.remaining} free ${state.serverDemo.remaining === 1 ? 'search' : 'searches'} today`;
      } else {
        el.quotaBadge.className = 'quota-pill pill-amber';
        el.quotaBadge.title = 'Daily free limit reached (0/5). Enter a personal key below for unlimited searches.';
        el.quotaText.textContent = 'Daily free limit reached (0/5)';
      }
    } else {
      el.quotaBadge.className = 'quota-pill pill-dim';
      el.quotaBadge.title = 'Add an API key to search';
      el.quotaText.textContent = 'Samples only (no key)';
    }

    updateSearchButton();
  }

  function purgeApiKey(options = {}) {
    state.apiKey = '';
    if (el.inputApiKey) el.inputApiKey.value = '';
    writeStored('apiKey', null, 'local');
    writeStored('apiKey', null, 'session');
    updateKeyStatus();
    if (!options || !options.silent) {
      showToast('API key removed from this browser');
    }
  }

  function clearAllData() {
    clearAllStored();
    historyClear().catch(() => {});
    if (state.result) state.result.historyId = null;
    state.quickSearch = false;
    state.saveHistory = true;
    state.singleKeyShortcuts = true;
    el.checkQuickSearch.checked = false;
    el.checkSaveHistory.checked = true;
    el.checkSingleKey.checked = true;
    state.apiKey = '';
    state.rememberKey = false;
    state.site = '';
    state.noCache = false;
    el.inputApiKey.value = '';
    el.inputSite.value = '';
    el.checkNoCache.checked = false;
    applySplitPercent(SPLIT_DEFAULT);
    validateSiteInput();
    updateKeyStatus();
    showToast('Cleared all data this page saved in your browser, including history');
  }

  function updateQueryCharCount() {
    el.queryCharCount.textContent = `${state.query.length} chars`;
  }

  function setQuery(text, { persist = true } = {}) {
    state.query = text;
    el.inputQuery.value = text;
    updateQueryCharCount();
    updateSearchButton();
    if (persist) writeStored('query', text);
  }

  // ---------------------------------------------------------------------------
  // 21. Privacy dialog
  // ---------------------------------------------------------------------------
  function openDialog(dialog) {
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeDialog(dialog) {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function anyDialogOpen() {
    return [el.modalPrivacy, el.modalHistory, el.modalShortcuts].some((d) => d.open);
  }

  function openHistory() {
    openDialog(el.modalHistory);
    refreshHistoryList();
  }

  // ---------------------------------------------------------------------------
  // 21b. Keyboard shortcuts, shareable links, site filter feedback
  // ---------------------------------------------------------------------------
  function isTypingTarget(t) {
    return Boolean(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
  }

  function focusQuery() {
    if (state.isNarrow) setViewMode('input');
    el.inputQuery.focus();
    el.inputQuery.select();
  }

  function onGlobalKeydown(e) {
    if (!document.getElementById('workspace')) return;
    if (e.defaultPrevented) return; // e.g. Enter already handled by the query box
    const mod = IS_MAC ? e.metaKey : e.ctrlKey;

    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      if (anyDialogOpen()) return;
      e.preventDefault();
      focusQuery();
      return;
    }
    if (mod && e.key === 'Enter') {
      if (anyDialogOpen()) return;
      e.preventDefault();
      handleSearch();
      return;
    }
    if (e.key === 'Escape' && state.isLoading && !anyDialogOpen() && e.target !== el.inputDocSearch) {
      cancelSearch();
      return;
    }

    // Single-key shortcuts: never while typing, and they can be switched off (WCAG 2.1.4).
    if (!state.singleKeyShortcuts || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target) || anyDialogOpen()) return;
    if (e.key === '/' && state.result) {
      e.preventDefault();
      if (state.isNarrow) setViewMode('output');
      el.inputDocSearch.focus();
      el.inputDocSearch.select();
    } else if (e.key === '?') {
      e.preventDefault();
      openDialog(el.modalShortcuts);
    }
  }

  // Links carry the query and site filter in the #fragment (never sent to any server, never the key).
  function buildShareLink() {
    const params = new URLSearchParams();
    const q = state.query.trim();
    if (q) params.set('q', q);
    const { sites } = parseSites(state.site);
    if (sites.length) params.set('site', sites.join(','));
    const base = window.location.href.split('#')[0];
    return params.toString() ? `${base}#${params}` : base;
  }

  function copyShareLink() {
    if (!state.query.trim()) {
      showToast('Type a query first, then copy its link', 'error');
      return;
    }
    writeClipboard(buildShareLink(), 'Link copied. It fills in the query and site filter, never your API key.');
  }

  // Opening a link fills things in but never runs a search, so nobody spends tokens by accident.
  function applyLinkFromHash() {
    const hash = window.location.hash.slice(1);
    if (!hash) return false;
    const params = new URLSearchParams(hash);
    const q = params.get('q');
    if (!q) return false;
    setQuery(q);
    if (params.has('site')) {
      state.site = params.get('site') || '';
      el.inputSite.value = state.site;
      writeStored('site', state.site);
      validateSiteInput();
    }
    showToast('Query filled in from the link. Press Enter to run it.');
    return true;
  }

  function validateSiteInput() {
    const { sites, invalid } = parseSites(state.site);
    const bad = invalid.length > 0;
    el.inputSite.setAttribute('aria-invalid', String(bad));
    el.siteError.classList.toggle('hidden', !bad && !sites.length);
    el.siteError.classList.toggle('is-ok', !bad && sites.length > 0);
    el.siteError.textContent = bad
      ? `Not a website address: ${invalid.join(', ')}`
      : sites.length ? `Searching only: ${sites.join(', ')}` : '';
  }

  // ---------------------------------------------------------------------------
  // 22. Event listeners
  // ---------------------------------------------------------------------------
  function setupEventListeners() {
    el.inputQuery.addEventListener('input', (e) => {
      state.query = e.target.value;
      updateQueryCharCount();
      updateSearchButton();
      writeStored('query', state.query);
    });

    el.inputQuery.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        handleSearch();
      }
    });

    el.btnExecuteSearch.addEventListener('click', () => (state.isLoading ? cancelSearch() : handleSearch()));
    el.btnCancelLoading.addEventListener('click', () => cancelSearch());

    el.btnPaste.addEventListener('click', async () => {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        showToast('Paste with Ctrl+V or Cmd+V instead', 'error');
        return;
      }
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          setQuery(text.trim());
          showToast('Pasted query from clipboard');
        }
      } catch (err) {
        showToast('The browser blocked clipboard access. Paste with Ctrl+V or Cmd+V.', 'error');
      }
    });

    el.btnClearQuery.addEventListener('click', () => {
      setQuery('', { persist: false });
      writeStored('query', null);
      el.inputQuery.focus();
    });

    el.selectSamples.addEventListener('change', (e) => {
      if (e.target.value) {
        loadSample(e.target.value);
        e.target.value = '';
      }
    });

    el.btnToggleAdvanced.addEventListener('click', () => toggleAdvanced());

    el.inputApiKey.addEventListener('input', (e) => {
      state.apiKey = e.target.value;
      persistApiKey();
      updateKeyStatus();
      if (state.error && (state.error.kind === 'no_key' || state.error.kind === 'auth') && state.apiKey.trim()) clearError();
    });

    el.quotaBadge.addEventListener('click', () => {
      if (state.apiKey.trim()) {
        purgeApiKey();
        clearError();
        showToast('Switched to 5 free daily searches');
      }
    });

    el.checkRememberKey.addEventListener('change', (e) => {
      state.rememberKey = e.target.checked;
      persistApiKey();
      updateKeyStatus();
      if (state.apiKey.trim()) {
        showToast(state.rememberKey ? 'Key will be remembered on this device' : 'Key will be forgotten when this tab closes');
      }
    });

    el.btnPurgeKey.addEventListener('click', () => {
      purgeApiKey();
      clearError();
    });

    el.inputSite.addEventListener('input', (e) => {
      state.site = e.target.value;
      writeStored('site', state.site);
      validateSiteInput();
      if (state.error && state.error.kind === 'bad_site' && !parseSites(state.site).invalid.length) clearError();
    });

    el.checkNoCache.addEventListener('change', (e) => {
      state.noCache = e.target.checked;
      writeStored('noCache', state.noCache ? 'true' : null);
    });

    el.btnViewSplit.addEventListener('click', () => setViewMode('split'));
    el.btnViewInput.addEventListener('click', () => setViewMode('input'));
    el.btnViewOutput.addEventListener('click', () => setViewMode('output'));
    if (typeof narrowMql.addEventListener === 'function') narrowMql.addEventListener('change', onNarrowChange);
    else if (typeof narrowMql.addListener === 'function') narrowMql.addListener(onNarrowChange);

    el.btnRenderPreview.addEventListener('click', () => setRenderOutputMode('sources'));
    el.btnRenderRaw.addEventListener('click', () => setRenderOutputMode('output'));
    el.btnCopyResults.addEventListener('click', copyResults);
    el.btnExportMarkdown.addEventListener('click', exportOutput);
    el.btnClearResults.addEventListener('click', clearResults);

    el.checkCleanup.addEventListener('change', (e) => setCleanup(e.target.checked));
    el.btnFormatMarkdown.addEventListener('click', () => setFormat('markdown'));
    el.btnFormatXml.addEventListener('click', () => setFormat('xml'));
    el.btnFormatJson.addEventListener('click', () => setFormat('json'));
    el.selectBudget.addEventListener('change', (e) => setBudget(Number(e.target.value)));
    el.selectCap.addEventListener('change', (e) => setCap(Number(e.target.value)));
    el.btnFitBudget.addEventListener('click', fitToBudget);
    el.checkInstructions.addEventListener('change', (e) => setInstructionsOn(e.target.checked));
    el.btnEditInstructions.addEventListener('click', () => toggleInstructionsEditor());
    el.inputInstructions.addEventListener('input', (e) => setInstructionsText(e.target.value));
    el.selectInstructionsPreset.addEventListener('change', (e) => {
      const preset = INSTRUCTION_PRESETS[e.target.value];
      if (preset) setInstructionsText(preset.text, { fromPreset: true });
    });
    el.btnToggleAllSources.addEventListener('click', toggleAllSources);

    // Source list: one delegated listener each for include boxes and copy buttons
    el.sourcesList.addEventListener('change', (e) => {
      const box = e.target.closest('input[data-action="include"]');
      if (box) setIncluded(Number(box.dataset.n), box.checked);
    });
    el.sourcesList.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('button[data-action="copy-source"]');
      if (copyBtn) copySource(Number(copyBtn.dataset.n));
      const fetchBtn = e.target.closest('button[data-action="fetch-source"]');
      if (fetchBtn) {
        const src = state.result && state.result.sources.find((x) => x.n === Number(fetchBtn.dataset.n));
        if (src) queuePageFetches([src]);
      }
    });
    el.btnFetchAll.addEventListener('click', () => {
      if (isFetching()) stopPageFetches({ rerender: true });
      else queuePageFetches(fetchableSources());
    });

    el.inputDocSearch.addEventListener('input', (e) => scheduleFind(e.target.value));
    el.inputDocSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (el.inputDocSearch.value.trim() !== state.find.term) {
          clearTimeout(findTimer);
          runFind(el.inputDocSearch.value);
          return;
        }
        focusMatch(state.find.index + (e.shiftKey ? -1 : 1));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        resetFind();
        runFind('');
      }
    });
    el.btnMatchPrev.addEventListener('click', () => focusMatch(state.find.index - 1));
    el.btnMatchNext.addEventListener('click', () => focusMatch(state.find.index + 1));

    el.btnOpenPrivacy.addEventListener('click', () => openDialog(el.modalPrivacy));
    el.btnClosePrivacy.addEventListener('click', () => closeDialog(el.modalPrivacy));
    el.btnDismissPrivacy.addEventListener('click', () => closeDialog(el.modalPrivacy));
    el.btnClearAllData.addEventListener('click', clearAllData);

    el.btnOpenHistory.addEventListener('click', openHistory);
    el.btnCloseHistory.addEventListener('click', () => closeDialog(el.modalHistory));
    el.btnDismissHistory.addEventListener('click', () => closeDialog(el.modalHistory));
    el.inputHistoryFilter.addEventListener('input', (e) => {
      state.history.filter = e.target.value.trim();
      refreshHistoryList();
    });
    el.checkSaveHistory.addEventListener('change', (e) => {
      state.saveHistory = e.target.checked;
      writeStored('saveHistory', state.saveHistory ? null : 'false');
      refreshHistoryList();
      showToast(state.saveHistory ? 'New results will be saved to history' : 'New results won\u2019t be saved');
    });
    el.historyList.addEventListener('change', (e) => {
      const box = e.target.closest('input.history-select');
      if (!box) return;
      if (box.checked) state.history.selected.add(box.dataset.id);
      else state.history.selected.delete(box.dataset.id);
      updateCombineButton();
    });
    el.historyList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'open') openHistoryEntry(btn.dataset.id);
      else if (btn.dataset.action === 'pin') togglePin(btn.dataset.id);
      else if (btn.dataset.action === 'delete') deleteHistoryEntry(btn.dataset.id);
    });
    el.btnCombineHistory.addEventListener('click', combineSelected);
    el.btnClearHistory.addEventListener('click', clearHistoryClicked);

    el.btnOpenShortcuts.addEventListener('click', () => openDialog(el.modalShortcuts));
    el.btnCloseShortcuts.addEventListener('click', () => closeDialog(el.modalShortcuts));
    el.btnDismissShortcuts.addEventListener('click', () => closeDialog(el.modalShortcuts));
    el.checkSingleKey.addEventListener('change', (e) => {
      state.singleKeyShortcuts = e.target.checked;
      writeStored('singleKeyShortcuts', state.singleKeyShortcuts ? null : 'false');
    });

    // Backdrop clicks close any dialog (clicks inside hit its children, not the <dialog> itself).
    [el.modalPrivacy, el.modalHistory, el.modalShortcuts].forEach((dialog) => {
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) closeDialog(dialog);
      });
    });

    el.btnCopyLink.addEventListener('click', copyShareLink);
    window.addEventListener('hashchange', applyLinkFromHash);
    document.addEventListener('keydown', onGlobalKeydown);

    el.checkQuickSearch.addEventListener('change', (e) => {
      state.quickSearch = e.target.checked;
      writeStored('quickSearch', state.quickSearch ? 'true' : null);
      updateSearchButton();
    });
  }

  // ---------------------------------------------------------------------------
  // 23. Developer helpers (DevTools console only; nothing in the UI)
  // ---------------------------------------------------------------------------
  // LLMSearchDev.exportFixture('my-id', 'My label') downloads the current live
  // result in the SAMPLES format, ready to paste into app.js.
  window.LLMSearchDev = Object.freeze({
    exportFixture(id, label) {
      const r = state.result;
      if (!r || r.isSample) {
        console.warn('[LLM Search] Run a live search first; samples can\u2019t be exported as fixtures.');
        return null;
      }
      const fixture = {
        id: id || 'captured',
        label: label || truncate(r.query, 40),
        query: r.query,
        capturedAt: r.fetchedAt,
        sources: r.sources.map(({ title, url, date, description, content }) => ({ title, url, date, description, content })),
      };
      downloadFile(`fixture-${fixture.id}.json`, JSON.stringify(fixture, null, 2), 'application/json');
      return fixture;
    },
    // Exposed for testing the parsers and cleanup without a network call.
    parseSearchResponse: (body, query = '') => parseSearchResponse(body, query),
    cleanContent: (text) => cleanContent(text),
    truncateToTokens: (text, maxTokens) => truncateToTokens(text, maxTokens),
    parseSites: (input) => parseSites(input),
    asReadableUrl: (text) => asReadableUrl(text),
  });

  // ---------------------------------------------------------------------------
  // 24. Bootstrap
  // ---------------------------------------------------------------------------
  function init() {
    bindElements();
    if (!checkElements()) return;
    if (libsAvailable()) window.marked.setOptions({ gfm: true, breaks: true });
    else console.warn('[LLM Search] marked/DOMPurify did not load; results will show as plain text.');

    buildSampleControls();
    buildOutputControls();
    el.inputApiKey.value = state.apiKey;
    el.inputSite.value = state.site;
    el.checkNoCache.checked = state.noCache;
    el.checkCleanup.checked = state.cleanup;

    el.checkQuickSearch.checked = state.quickSearch;
    el.checkSaveHistory.checked = state.saveHistory;
    el.checkSingleKey.checked = state.singleKeyShortcuts;
    document.querySelectorAll('.kbd-mod').forEach((k) => { k.textContent = IS_MAC ? '⌘' : 'Ctrl'; });
    validateSiteInput();

    if (!applyLinkFromHash()) {
      if (state.query) setQuery(state.query, { persist: false });
      else setQuery(SAMPLES[0].query, { persist: false });
    }

    initResizer();
    setupEventListeners();
    applyLayout();
    updateKeyStatus();
    fetchServerDemoQuota();
    updateStatsDisplay();
    updateFindUi();
  }

  function setup() {
    const ws = document.getElementById('workspace');
    if (!ws) return;
    if (ws.dataset.initialized === 'true') return;
    ws.dataset.initialized = 'true';
    init();
  }

  document.addEventListener('astro:page-load', setup);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
