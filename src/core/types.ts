/** 'empty' means there is an address but no page text yet, as after a quick search. */
export type FetchState = 'loaded' | 'empty' | 'loading' | 'error';

/** One search result or page. Replaced, never mutated, so work derived from it can be cached against it. */
export interface Source {
  /** Citation number: 1-based and fixed for the life of the result. */
  readonly n: number;
  readonly title: string;
  /** http(s) only, else ''. */
  readonly url: string;
  readonly domain: string;
  /** As Jina returned it. */
  readonly date: string | null;
  readonly description: string;
  /** Markdown, as Jina returned it. */
  readonly content: string;
  readonly billedTokens: number | null;
  readonly fetchState: FetchState;
  readonly fetchError: string;
}

export type Engine = 'search' | 'reader' | 'combined';

export interface CombinedPart { query: string; fetchedAt: string | null }

export interface Result {
  readonly query: string;
  readonly label: string | null;
  readonly engine: Engine;
  /** Titles and snippets only; pages are fetched separately. */
  readonly quick: boolean;
  readonly sites: readonly string[];
  readonly isSample: boolean;
  readonly fetchedAt: string | null;
  readonly billedTokens: number | null;
  readonly combinedFrom: readonly CombinedPart[] | null;
  readonly sources: readonly Source[];
}
