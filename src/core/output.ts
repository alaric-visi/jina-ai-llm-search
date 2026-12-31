/** Builds what Copy, Export and the Output view produce: included sources, each cleaned and trimmed,
    as Markdown, XML tags or JSON, with optional instructions for the model after them. */
import { cleanContent } from './cleanup';
import { demoteHeadings, scanLines } from './fences';
import { CHARS_PER_TOKEN, estimateTokens, formatDateForOutput, formatTokensRounded, formatUtc, oneLine } from './format';
import type { Result, Source } from './types';

export const FORMATS = {
  markdown: { label: 'Markdown', extension: 'md', mime: 'text/markdown' },
  // Page text goes in unescaped so code stays readable for a model, which means the result
  // isn't strictly valid XML; .txt avoids pretending otherwise.
  xml: { label: 'XML tags', extension: 'txt', mime: 'text/plain' },
  json: { label: 'JSON', extension: 'json', mime: 'application/json' },
} as const;

export type OutputFormat = keyof typeof FORMATS;
export const isOutputFormat = (value: unknown): value is OutputFormat => typeof value === 'string' && Object.hasOwn(FORMATS, value);

export const BUDGETS = [4000, 8000, 16000, 32000, 64000, 128000, 200000, 1000000];
export const DEFAULT_BUDGET = 32000;
/** Tokens per source; 0 is no limit. */
export const CAPS = [0, 250, 500, 1000, 2000, 4000, 8000];

export interface OutputOptions {
  format: OutputFormat;
  cap: number;
  cleanup: boolean;
  /** Already filled in with the query; '' for none. */
  instructions: string;
}

const SAMPLE_NOTICE =
  'Illustrative sample. The links go to real pages, but the page text is a short summary written for this demo, '
  + 'with typical web-page clutter added so you can see the cleanup at work. This is not live search output.';

// --- One source -------------------------------------------------------------------------------------
const cleaned = new WeakMap<Source, ReturnType<typeof cleanContent>>();

function cleanedSource(source: Source): ReturnType<typeof cleanContent> {
  const known = cleaned.get(source) ?? cleanContent(source.content);
  cleaned.set(source, known);
  return known;
}

export const sourceText = (source: Source, cleanup: boolean): string => (cleanup ? cleanedSource(source).text : source.content.trim());

export const removedTokens = (source: Source): number => Math.round(cleanedSource(source).removedChars / CHARS_PER_TOKEN);

export interface Truncated { text: string; truncated: boolean; omittedTokens: number }

/** Cuts text to about `maxTokens`, at a paragraph if one ends late enough, else a line, else a word. */
export function truncateToTokens(text: string, maxTokens: number): Truncated {
  const maxChars = maxTokens * CHARS_PER_TOKEN;
  if (!maxTokens || text.length <= maxChars) return { text, truncated: false, omittedTokens: 0 };
  const cut = ['\n\n', '\n', ' '].map((separator) => text.lastIndexOf(separator, maxChars)).find((at) => at >= maxChars / 2) ?? maxChars;
  const head = text.slice(0, cut).trimEnd();
  const { openFence } = scanLines(head);
  return {
    text: openFence ? `${head}\n${openFence}` : head, // never leave a code block open
    truncated: true,
    omittedTokens: estimateTokens(text.slice(cut)),
  };
}

interface Item extends Truncated { source: Source }

const toItem = (source: Source, { cap, cleanup }: OutputOptions): Item => ({ source, ...truncateToTokens(sourceText(source, cleanup), cap) });

const trimNote = (item: Item): string => `[Trimmed: about ${formatTokensRounded(item.omittedTokens)} more tokens of this page were left out.]`;

const missingNote = (source: Source): string => (source.fetchState === 'loaded' || !source.url
  ? 'No page content was returned for this result.'
  : 'Page content not fetched; only the title and description are available.');

// --- Where a result came from -----------------------------------------------------------------------
interface Provenance { heading: string; engineLabel: string; engineId: string; retrieved: string }

function describeResult(result: Result): Provenance {
  const query = oneLine(result.query);
  const when = formatUtc(result.fetchedAt);
  switch (result.engine) {
    case 'reader':
      return { heading: `Web page: ${query}`, engineLabel: 'Jina Reader (r.jina.ai)', engineId: 'r.jina.ai', retrieved: `Retrieved ${when} with Jina Reader (r.jina.ai).` };
    case 'combined': {
      const parts = (result.combinedFrom ?? []).map((part) => `"${oneLine(part.query)}" (${formatUtc(part.fetchedAt) || 'sample'})`);
      return { heading: `Combined research: ${query}`, engineLabel: 'Combined saved results', engineId: 'combined', retrieved: `Combined from ${parts.length} saved results: ${parts.join('; ')}.` };
    }
    case 'search': {
      const sites = result.sites.length ? ` Limited to ${result.sites.join(', ')}.` : '';
      const quick = result.quick ? ' Quick search: pages were fetched separately where content appears.' : '';
      return { heading: `Web search results: ${query}`, engineLabel: 'Jina search (s.jina.ai)', engineId: 's.jina.ai', retrieved: `Retrieved ${when} with Jina search (s.jina.ai).${sites}${quick}` };
    }
  }
}

const limitNote = (cap: number): string => `Each source is limited to about ${cap.toLocaleString()} tokens.`;

const present = (lines: (string | false | null)[]): string[] => lines.filter((line): line is string => Boolean(line));

/** How one format writes a whole result, and a single source on its own. */
interface Renderer {
  document(result: Result, items: Item[], options: OutputOptions): string;
  source(item: Item, result: Result): string;
}

// --- Markdown ---------------------------------------------------------------------------------------
function markdownSource(item: Item): string {
  const { source } = item;
  const facts = present([
    source.url && `- URL: ${source.url}`,
    source.date && `- Published: ${formatDateForOutput(source.date)}`,
    source.description && `- Description: ${source.description}`,
  ]);
  return present([
    `## [${source.n}] ${source.title}`,
    facts.join('\n'),
    demoteHeadings(item.text, 2) || `_${missingNote(source)}_`,
    item.truncated && `_${trimNote(item)}_`,
  ]).join('\n\n');
}

const markdown: Renderer = {
  document(result, items, { cap, cleanup, instructions }) {
    const { heading, retrieved } = describeResult(result);
    const about = result.isSample ? `> **${SAMPLE_NOTICE}**` : present([
      `${retrieved} Includes ${items.length} of ${result.sources.length} sources.`,
      cleanup && 'Page clutter (navigation, images, repeated lines) was removed.',
      cap > 0 && limitNote(cap),
    ]).join(' ');
    const sections = items.length ? items.map(markdownSource) : ['_No sources selected._'];
    const separator = '\n\n---\n\n'; // without the blank line, Markdown reads the line above "---" as a heading
    return `${[
      `# ${heading}\n\n${about}${items.length ? separator : '\n\n'}${sections.join(separator)}`,
      ...present([instructions && `## Instructions\n\n${instructions}`]),
    ].join(separator)}\n`;
  },
  source: (item, result) => `${result.isSample ? `> **${SAMPLE_NOTICE}**\n\n` : ''}${markdownSource(item)}\n`,
};

// --- XML tags: Anthropic's documented <documents> structure, for prompts ----------------------------
const XML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeXml = (text: string): string => text.replace(/[&<>"]/g, (character) => XML_ENTITIES[character]!);
const tag = (name: string, text: string): string => `<${name}>${escapeXml(text)}</${name}>`;

/** Page text stays as it is, except for anything that would close our own tags. */
const guardXmlContent = (text: string): string => text.replace(/<\/(document_content|document|documents)\b/gi, '&lt;/$1');

function xmlSource(item: Item): string {
  const { source } = item;
  return present([
    `<document index="${source.n}">`,
    tag('source', source.url || 'No URL returned'),
    tag('title', source.title),
    source.date && tag('published', formatDateForOutput(source.date)),
    source.description && tag('description', source.description),
    '<document_content>',
    guardXmlContent(item.text) || missingNote(source),
    item.truncated && trimNote(item),
    '</document_content>',
    '</document>',
  ]).join('\n');
}

const xml: Renderer = {
  document(result, items, { cap, cleanup, instructions }) {
    const { engineLabel, retrieved } = describeResult(result);
    const origin = result.isSample
      ? [tag('note', SAMPLE_NOTICE)]
      : [tag('retrieved', formatUtc(result.fetchedAt)), tag('engine', engineLabel), tag('provenance', retrieved)];
    const metadata = present([
      '<search_metadata>',
      tag('query', oneLine(result.query)),
      ...origin,
      tag('sources_included', `${items.length} of ${result.sources.length}`),
      cleanup && tag('cleanup', 'Navigation, images and repeated lines were removed from page text.'),
      cap > 0 && tag('limit', limitNote(cap)),
      '</search_metadata>',
    ]).join('\n');
    const documents = ['<documents>', ...items.map(xmlSource), '</documents>'].join('\n');
    return `${present([metadata, documents, instructions]).join('\n\n')}\n`;
  },
  source: (item) => `${xmlSource(item)}\n`,
};

// --- JSON: for programs -----------------------------------------------------------------------------
const toJson = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const jsonSource = ({ source, text, truncated, omittedTokens }: Item) => ({
  id: source.n,
  title: source.title,
  url: source.url || null,
  domain: source.domain || null,
  published: source.date ? formatDateForOutput(source.date) : null,
  description: source.description || null,
  content: text,
  content_fetched: source.fetchState === 'loaded',
  truncated,
  omitted_tokens_estimate: omittedTokens,
  jina_tokens: source.billedTokens,
});

const json: Renderer = {
  document: (result, items, { cap, cleanup, instructions }) => toJson({
    query: result.query,
    retrieved: result.fetchedAt,
    engine: describeResult(result).engineId,
    sample: result.isSample,
    // JSON.stringify leaves out anything undefined
    sites: result.sites.length ? result.sites : undefined,
    quick_search: result.quick || undefined,
    combined_from: result.combinedFrom?.map((part) => ({ query: part.query, retrieved: part.fetchedAt })),
    note: result.isSample ? SAMPLE_NOTICE : undefined,
    cleanup,
    max_tokens_per_source: cap || null,
    sources_included: items.length,
    sources_total: result.sources.length,
    jina_tokens: result.billedTokens,
    instructions: instructions || undefined,
    sources: items.map(jsonSource),
  }),
  source: (item) => toJson(jsonSource(item)),
};

// --- Public ------------------------------------------------------------------------------------------
const RENDERERS: Record<OutputFormat, Renderer> = { markdown, xml, json };

export const buildOutput = (result: Result, included: readonly Source[], options: OutputOptions): string => (
  RENDERERS[options.format].document(result, included.map((source) => toItem(source, options)), options));

export const buildSingleSource = (result: Result, source: Source, options: OutputOptions): string => (
  RENDERERS[options.format].source(toItem(source, options), result));

/** The most generous per-source limit that fits the budget (0 is no limit), or null if none does. */
export function capThatFits(result: Result, included: readonly Source[], options: OutputOptions, budget: number): number | null {
  const mostGenerousFirst = [0, ...CAPS.filter(Boolean).reverse()];
  return mostGenerousFirst.find((cap) => estimateTokens(buildOutput(result, included, { ...options, cap })) <= budget) ?? null;
}
