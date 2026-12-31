/** Saved results: their stored shape, and combining several into one. */
import { estimateTokens, truncate } from './format';
import { makeSources, toRawSource, type RawSource } from './sources';
import type { Engine, Result } from './types';
import { dedupeKey } from './urls';

export interface HistoryEntry {
  id: string;
  savedAt: number;
  pinned: boolean;
  engine: Engine;
  quick: boolean;
  sites: string[];
  query: string;
  label: string | null;
  fetchedAt: string | null;
  billedTokens: number | null;
  combinedFrom: Result['combinedFrom'];
  /** Numbers of the sources that were ticked. */
  included: number[];
  sources: RawSource[];
  sourceCount: number;
  approxTokens: number;
}

/** Which saved entry the open result belongs to. */
export type SavedAs = Pick<HistoryEntry, 'id' | 'savedAt' | 'pinned'>;

export const newSavedAs = (): SavedAs => ({ id: crypto.randomUUID(), savedAt: Date.now(), pinned: false });

export function toEntry(result: Result, included: ReadonlySet<number>, savedAs: SavedAs): HistoryEntry {
  const { engine, quick, sites, query, label, fetchedAt, billedTokens, combinedFrom, sources } = result;
  return {
    ...savedAs, engine, quick, sites: [...sites], query, label, fetchedAt, billedTokens, combinedFrom,
    included: [...included],
    sources: sources.map(toRawSource),
    sourceCount: sources.length,
    approxTokens: estimateTokens(sources.map((source) => source.content).join('')),
  };
}

export const fromEntry = ({ engine, quick, sites, query, label, fetchedAt, billedTokens, combinedFrom, sources }: HistoryEntry): Result => (
  { engine, quick, sites, query, label, fetchedAt, billedTokens, combinedFrom, isSample: false, sources: makeSources(sources) });

export const entryTitle = (entry: HistoryEntry): string => (entry.engine === 'combined' ? entry.label || 'Combined' : entry.query);

const KINDS: Record<Engine, string> = { search: 'Search', reader: 'Page', combined: 'Combined' };
export const entryKind = (entry: HistoryEntry): string => (entry.quick ? 'Quick search' : KINDS[entry.engine]);

export function matchesFilter(entry: HistoryEntry, filter: string): boolean {
  const wanted = filter.trim().toLowerCase();
  return [entry.query, entry.label, ...entry.sources.flatMap(({ url, title }) => [url, title])].some((text) => (text ?? '').toLowerCase().includes(wanted));
}

export const UNPINNED_LIMIT = 50;

export const newestFirst = (entries: readonly HistoryEntry[]): HistoryEntry[] => entries.toSorted((a, b) => b.savedAt - a.savedAt);

/** Ids of the unpinned entries that are past the limit. */
export const expiredIds = (entries: readonly HistoryEntry[]): string[] => (
  newestFirst(entries).filter((entry) => !entry.pinned).slice(UNPINNED_LIMIT).map((entry) => entry.id));

/** Merges saved results, oldest first, keeping one copy of each page. */
export function combineEntries(entries: readonly HistoryEntry[], now: string): { result: Result; duplicates: number } {
  const ordered = newestFirst(entries).reverse();
  const all = ordered.flatMap((entry) => entry.sources);
  const pages = new Map<string, RawSource>();
  all.forEach((source, i) => {
    const key = source.url ? dedupeKey(source.url) : `no address ${i}`;
    const kept = pages.get(key);
    pages.set(key, kept ? { ...kept, content: kept.content || source.content } : source);
  });
  return {
    duplicates: all.length - pages.size,
    result: {
      query: truncate(ordered.map(entryTitle).join('; '), 160),
      label: `Combined: ${ordered.length} results`,
      engine: 'combined',
      quick: false,
      sites: [],
      isSample: false,
      fetchedAt: now,
      billedTokens: null,
      combinedFrom: ordered.map((entry) => ({ query: entryTitle(entry), fetchedAt: entry.fetchedAt })),
      sources: makeSources([...pages.values()]),
    },
  };
}
