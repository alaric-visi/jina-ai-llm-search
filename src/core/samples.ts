/** Illustrative samples, in the same shape as a parsed Jina response. Loaded only when one is opened. */
import type { RawSource } from './sources';

interface Sample { id: string; label: string; query: string; sources: RawSource[] }

export const SAMPLES: readonly Sample[] = [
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
