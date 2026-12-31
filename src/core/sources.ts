/** The source model, and turning Jina's responses into it. */
import { errorFromStatus, JinaError, type JinaService } from './errors';
import { oneLine } from './format';
import type { Result, Source } from './types';
import { domainOf, isHttpUrl } from './urls';

/** A source as it arrives from Jina, a sample or History. */
export interface RawSource {
  title?: string;
  url?: string;
  date?: string | null;
  description?: string;
  content?: string;
  usage?: { tokens?: number };
}

export interface ParsedResponse { sources: Source[]; billedTokens: number | null }

export function makeSource(n: number, raw: RawSource): Source {
  const url = isHttpUrl(raw.url) ? raw.url.trim() : '';
  const domain = domainOf(url);
  const content = typeof raw.content === 'string' ? raw.content : '';
  const billed = Number(raw.usage?.tokens ?? NaN);
  return {
    n,
    title: oneLine(raw.title) || domain || `Result ${n}`,
    url,
    domain,
    date: raw.date ? String(raw.date).trim() : null,
    description: oneLine(raw.description),
    content,
    billedTokens: Number.isFinite(billed) ? billed : null,
    fetchState: content.trim() ? 'loaded' : 'empty',
    fetchError: '',
  };
}

export const makeSources = (raw: readonly RawSource[]): Source[] => raw.map((item, i) => makeSource(i + 1, item));

/** The reverse of makeSource, for History. */
export const toRawSource = ({ title, url, date, description, content, billedTokens }: Source): RawSource => (
  { title, url, date, description, content, usage: billedTokens ? { tokens: billedTokens } : undefined });

// --- JSON: { code, data: [{ title, url, description, content, usage: { tokens } }], meta? } --------
interface JinaItem extends RawSource { text?: string; publishedTime?: string; published_time?: string; timestamp?: string }
interface JinaJson {
  code?: number;
  message?: string;
  readableMessage?: string;
  data?: JinaItem | (JinaItem | null)[] | null;
  usage?: { tokens?: number };
  meta?: { usage?: { tokens?: number } };
}

function parseJson(json: JinaJson, service: JinaService): ParsedResponse | null {
  const code = Number(json.code);
  if (code >= 400) throw errorFromStatus(code, oneLine(json.readableMessage || json.message), service);
  if (!json.data) return null;

  const items = [json.data].flat().filter((item): item is JinaItem => Boolean(item && (item.url || item.content || item.title)));
  const sources = makeSources(items.map((item) => ({
    ...item,
    // The date field isn't documented for search, so accept the likely names.
    date: item.date || item.publishedTime || item.published_time || item.timestamp,
    content: item.content || item.text,
  })));
  const summed = sources.reduce((sum, source) => sum + (source.billedTokens ?? 0), 0);
  const billedTokens = [json.meta?.usage?.tokens, json.usage?.tokens, summed].map(Number).find((tokens) => tokens > 0);
  return { sources, billedTokens: billedTokens ?? null };
}

// --- Text: "[1] Title: …", "[1] URL Source: …", then "[1] Markdown Content:" and the page ----------
const TEXT_FIELD = /^\[(\d+)\]\s+(Title|URL Source|Description|Published Time|Date|Markdown Content|Content):\s?(.*)$/;
const TEXT_FIELD_NAMES: Record<string, 'title' | 'url' | 'description' | 'date'> = {
  Title: 'title', 'URL Source': 'url', Description: 'description', 'Published Time': 'date', Date: 'date',
};

function parseText(text: string): ParsedResponse | null {
  const blocks = new Map<number, RawSource & { lines: string[] }>();
  let current = 0;
  let inContent = false;

  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const field = TEXT_FIELD.exec(line);
    const index = Number(field?.[1]);
    // Inside page content, only a field for a different result starts a new block.
    if (!field || (inContent && index === current)) {
      if (inContent) blocks.get(current)!.lines.push(line);
      continue;
    }
    current = index;
    const block = blocks.get(index) ?? { lines: [] };
    blocks.set(index, block);
    const name = TEXT_FIELD_NAMES[field[2]!];
    const value = field[3]!;
    inContent = !name;
    if (name) block[name] = value;
    else if (value) block.lines.push(value);
  }

  if (!blocks.size) return null;
  const ordered = [...blocks].sort(([a], [b]) => a - b).map(([, block]) => ({ ...block, content: block.lines.join('\n').trim() }));
  return { sources: makeSources(ordered), billedTokens: null };
}

function tryJson(body: string): JinaJson | null {
  try {
    return JSON.parse(body) as JinaJson | null;
  } catch {
    return null;
  }
}

export function parseResponse(body: string, query: string, service: JinaService = 'search'): ParsedResponse {
  const trimmed = body.trim();
  if (!trimmed) throw new JinaError('empty', 'Jina sent back an empty response. Try rephrasing the query or removing the site filter.');
  const json = trimmed.startsWith('{') ? tryJson(trimmed) : null;
  const parsed = (json && parseJson(json, service))
    ?? parseText(body)
    // Unknown format: keep everything as one source rather than losing it.
    ?? { sources: makeSources([{ title: query, content: body }]), billedTokens: null };
  if (!parsed.sources.length) throw new JinaError('empty', 'Jina found nothing for this query. Try different wording or remove the site filter.');
  return parsed;
}

// --- Fetching pages after a quick search ------------------------------------------------------------
export const canFetch = (source: Source): boolean => Boolean(source.url) && (source.fetchState === 'empty' || source.fetchState === 'error');

/** Adds a fetched page. It fills gaps, but never overwrites what the search returned. */
export function withPage(source: Source, { sources: [page], billedTokens }: ParsedResponse): Source {
  const isPlaceholderTitle = source.title === (source.domain || `Result ${source.n}`);
  const content = page?.content ?? '';
  const loaded = Boolean(content.trim());
  return {
    ...source,
    title: isPlaceholderTitle && page && page.title !== page.domain ? page.title : source.title,
    description: source.description || (page?.description ?? ''),
    date: source.date || (page?.date ?? null),
    content,
    billedTokens: billedTokens ? (source.billedTokens ?? 0) + billedTokens : source.billedTokens,
    fetchState: loaded ? 'loaded' : 'error',
    fetchError: loaded ? '' : 'Jina returned no text for this page.',
  };
}

export const mapSource = (result: Result, n: number, change: (source: Source) => Source): Result => (
  { ...result, sources: result.sources.map((source) => (source.n === n ? change(source) : source)) });

/** Puts pages that were still loading back to "not fetched". */
export function withoutLoading(result: Result): Result {
  if (!result.sources.some((source) => source.fetchState === 'loading')) return result;
  return { ...result, sources: result.sources.map((source) => (source.fetchState === 'loading' ? { ...source, fetchState: 'empty' } : source)) };
}
